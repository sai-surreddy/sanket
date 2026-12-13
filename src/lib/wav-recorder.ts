/**
 * Records microphone audio and encodes it directly to 16kHz mono PCM WAV
 * in the browser so Sarvam AI STT works reliably across all desktop/mobile browsers.
 * Silence auto-stop is opt-in (disabled when silenceTimeoutMs is 0 or omitted).
 */
export interface WavRecorderOptions {
  onLevel?: (level: number) => void;
  onSilenceCountdown?: (secondsLeft: number | null) => void;
  onSilenceTimeout?: (hadSpeech: boolean) => void;
  silenceTimeoutMs?: number;
}

export class WavMicRecorder {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private chunks: Float32Array[] = [];
  private sampleRate = 44100;
  private lastSpeechAt = 0;
  private hadSpeech = false;
  private silenceTriggered = false;
  private stopped = false;

  async start(options: WavRecorderOptions = {}): Promise<void> {
    const {
      onLevel,
      onSilenceCountdown,
      onSilenceTimeout,
      silenceTimeoutMs = 0,
    } = options;

    this.chunks = [];
    this.hadSpeech = false;
    this.silenceTriggered = false;
    this.stopped = false;

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        channelCount: 1,
      },
    });

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    this.audioCtx = new AudioCtx();
    this.sampleRate = this.audioCtx.sampleRate;
    this.source = this.audioCtx.createMediaStreamSource(this.stream);
    this.processor = this.audioCtx.createScriptProcessor(4096, 1, 1);
    this.lastSpeechAt = performance.now();

    this.processor.onaudioprocess = (e) => {
      if (this.stopped) return;
      const input = e.inputBuffer.getChannelData(0);
      this.chunks.push(new Float32Array(input));

      let sum = 0;
      for (let i = 0; i < input.length; i++) {
        sum += input[i] * input[i];
      }
      const rms = Math.sqrt(sum / input.length);
      onLevel?.(Math.min(1, rms * 6));

      const now = performance.now();
      if (rms > 0.015) {
        this.lastSpeechAt = now;
        this.hadSpeech = true;
        onSilenceCountdown?.(null);
      } else if (silenceTimeoutMs > 0) {
        const silentMs = now - this.lastSpeechAt;
        if (silentMs >= 1500) {
          const remaining = Math.max(
            0,
            Math.ceil((silenceTimeoutMs - silentMs) / 1000)
          );
          onSilenceCountdown?.(remaining > 0 ? remaining : 0);
        }
        if (silentMs >= silenceTimeoutMs && !this.silenceTriggered) {
          this.silenceTriggered = true;
          onSilenceTimeout?.(this.hadSpeech);
        }
      }
    };

    this.source.connect(this.processor);
    this.processor.connect(this.audioCtx.destination);
  }

  async stop(): Promise<Blob> {
    this.stopped = true;
    if (this.processor) {
      this.processor.disconnect();
      this.processor.onaudioprocess = null;
    }
    if (this.source) {
      this.source.disconnect();
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
    }
    if (this.audioCtx && this.audioCtx.state !== "closed") {
      await this.audioCtx.close();
    }

    const totalLength = this.chunks.reduce((acc, c) => acc + c.length, 0);
    const merged = new Float32Array(totalLength);
    let offset = 0;
    for (const chunk of this.chunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }

    const downsampled = downsampleBuffer(merged, this.sampleRate, 16000);
    const wavBuffer = encodeWav(downsampled, 16000);
    return new Blob([wavBuffer], { type: "audio/wav" });
  }
}

function downsampleBuffer(
  buffer: Float32Array,
  inputRate: number,
  targetRate: number
): Float32Array {
  if (targetRate >= inputRate) {
    return buffer;
  }
  const ratio = inputRate / targetRate;
  const newLength = Math.round(buffer.length / ratio);
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
      accum += buffer[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  writeString(view, 0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(view, 8, "WAVE");
  writeString(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, "data");
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return buffer;
}

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}
