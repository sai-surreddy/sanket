import type { LanguageCode } from "./types";

function getSarvamKey(): string {
  const key = process.env.SARVAM_API_KEY;
  if (!key) {
    throw new Error("SARVAM_API_KEY is not configured in environment.");
  }
  return key;
}

export interface SarvamSttResult {
  transcript: string;
  language_code: string;
  language_probability?: number;
}

export async function sarvamSpeechToText(
  audioBuffer: ArrayBuffer,
  mimeType: string,
  filename: string,
  languageCode: LanguageCode
): Promise<SarvamSttResult> {
  const form = new FormData();
  const blob = new Blob([audioBuffer], { type: mimeType || "audio/wav" });
  form.append("file", blob, filename || "recording.wav");
  form.append("model", "saaras:v4");
  form.append("mode", "codemix");
  form.append("language_code", languageCode || "unknown");

  const res = await fetch("https://api.sarvam.ai/speech-to-text", {
    method: "POST",
    headers: {
      "api-subscription-key": getSarvamKey(),
    },
    body: form,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Sarvam STT error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    transcript?: string;
    language_code?: string;
    language_probability?: number;
  };

  return {
    transcript: data.transcript?.trim() || "",
    language_code: data.language_code || (languageCode === "unknown" ? "hi-IN" : languageCode),
    language_probability: data.language_probability,
  };
}

export async function sarvamTextToSpeech(
  text: string,
  languageCode: Exclude<LanguageCode, "unknown">
): Promise<string> {
  const cleanText = text.trim().slice(0, 1200);
  if (!cleanText) {
    throw new Error("TTS text cannot be empty.");
  }

  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-subscription-key": getSarvamKey(),
    },
    body: JSON.stringify({
      text: cleanText,
      target_language_code: languageCode,
      model: "bulbul:v3",
      speaker: "shubh",
      pace: 0.96,
      speech_sample_rate: 22050,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Sarvam TTS error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as { audios?: string[] };
  const audioBase64 = data.audios?.[0];
  if (!audioBase64) {
    throw new Error("Sarvam TTS returned no audio data.");
  }

  return audioBase64;
}

export async function sarvamTranslateText(
  text: string,
  sourceLanguageCode: Exclude<LanguageCode, "unknown">,
  targetLanguageCode: Exclude<LanguageCode, "unknown">
): Promise<string> {
  const cleanText = text.trim();
  if (!cleanText || sourceLanguageCode === targetLanguageCode) {
    return cleanText;
  }

  const res = await fetch("https://api.sarvam.ai/translate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-subscription-key": getSarvamKey(),
    },
    body: JSON.stringify({
      input: cleanText,
      source_language_code: sourceLanguageCode,
      target_language_code: targetLanguageCode,
      mode: "formal",
      model: "sarvam-translate:v1",
      enable_preprocessing: true,
    }),
  });

  if (!res.ok) {
    return cleanText;
  }

  const data = (await res.json()) as { translated_text?: string };
  return data.translated_text?.trim() || cleanText;
}

export async function sarvamTranslateToEnglish(
  text: string,
  sourceLanguageCode: Exclude<LanguageCode, "unknown">
): Promise<string> {
  return sarvamTranslateText(text, sourceLanguageCode, "en-IN");
}

export async function sarvamTranslate(
  text: string,
  targetLanguageCode: Exclude<LanguageCode, "unknown">
): Promise<string> {
  return sarvamTranslateText(text, "en-IN", targetLanguageCode);
}
