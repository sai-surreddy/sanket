"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ClipboardList,
  Loader2,
  MapPin,
  Mic,
  Navigation,
  PhoneCall,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
  ThumbsDown,
  ThumbsUp,
  Video,
  Volume2,
  X,
} from "lucide-react";
import { BodyMapSvg } from "./BodyMapSvg";
import { getLanguageOption, LANGUAGE_OPTIONS } from "@/lib/languages";
import { WavMicRecorder } from "@/lib/wav-recorder";
import { parseSpokenYesNo } from "@/lib/yes-no-parser";
import type { SavedTriagePass } from "@/lib/saved-passes";
import type {
  AnalyzeResponse,
  BodyZone,
  FinalizeResponse,
  HospitalResult,
  LanguageCode,
  RedFlagQuestion,
  SoapNote,
} from "@/lib/types";

interface PatientPaneProps {
  selectedLanguage: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  selectedZone: BodyZone;
  onZoneChange: (zone: BodyZone) => void;
  onTranscriptUpdate: (transcript: string) => void;
  soapNote: SoapNote | null;
  onSoapUpdate: (soap: SoapNote | null) => void;
  stage: "intake" | "analyzing" | "questions" | "finalizing" | "result";
  onStageChange: (
    stage: "intake" | "analyzing" | "questions" | "finalizing" | "result"
  ) => void;
  restoredPass?: SavedTriagePass | null;
  onPassCompleted?: (pass: SavedTriagePass) => void;
}

const SAMPLE_VOICE_INPUTS: {
  label: string;
  lang: Exclude<LanguageCode, "unknown">;
  zone: BodyZone;
  transcript: string;
}[] = [
  {
    label: "Telugu · Chest + BP",
    lang: "te-IN",
    zone: "chest",
    transcript:
      "నిన్న రాత్రి నుండి చాతిలో బరువుగా ఉంది, కళ్ళు తిరుగుతున్నాయి. నాకు BP ఉంది.",
  },
  {
    label: "Hindi · Stomach + Fever",
    lang: "hi-IN",
    zone: "stomach",
    transcript:
      "कल से पेट में तेज मरोड़ है और हल्का बुखार भी आ रहा है, दो बार उल्टी हुई।",
  },
  {
    label: "Tamil · Mild Knee Ache",
    lang: "ta-IN",
    zone: "joints",
    transcript:
      "இரண்டு நாளாக முழங்கால் வலி கொஞ்சம் இருக்கிறது, காய்ச்சல் இல்லை.",
  },
];

export function PatientPane({
  selectedLanguage,
  onLanguageChange,
  selectedZone,
  onZoneChange,
  onTranscriptUpdate,
  soapNote,
  onSoapUpdate,
  stage,
  onStageChange,
  restoredPass,
  onPassCompleted,
}: PatientPaneProps) {
  const langConfig = getLanguageOption(selectedLanguage);

  const [isRecording, setIsRecording] = useState(false);
  const [dictationMode, setDictationMode] = useState<"tap" | "hold">("tap");
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [isVoiceAnswering, setIsVoiceAnswering] = useState(false);
  const [voiceAnswerStatus, setVoiceAnswerStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scopeNotice, setScopeNotice] = useState<{
    vernacular: string;
    english: string;
  } | null>(null);
  const [statusLabel, setStatusLabel] = useState<string>("");

  const [questions, setQuestions] = useState<RedFlagQuestion[]>([]);
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [resolvedLanguage, setResolvedLanguage] =
    useState<Exclude<LanguageCode, "unknown">>("te-IN");

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [facilities, setFacilities] = useState<HospitalResult[]>([]);
  const [facilitySource, setFacilitySource] = useState<string>("");
  const [loadingFacilities, setLoadingFacilities] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lon: number }>({
    lat: 15.8281,
    lon: 78.0373,
  });
  const [hasLiveGps, setHasLiveGps] = useState(false);
  const [locationLabel, setLocationLabel] = useState<string>(
    "Detecting GPS..."
  );

  const recorderRef = useRef<WavMicRecorder | null>(null);
  const yesNoRecorderRef = useRef<WavMicRecorder | null>(null);
  const isVoiceAnsweringRef = useRef(false);
  const isRecordingRef = useRef(false);
  const holdingRef = useRef(false);
  const recordStartedAtRef = useRef<number>(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const coordsRef = useRef<{ lat: number; lon: number }>({
    lat: 15.8281,
    lon: 78.0373,
  });
  const hasLiveGpsRef = useRef(false);

  const requestBrowserGps = (timeoutMs = 20000): Promise<{ lat: number; lon: number } | null> => {
    return new Promise((resolve) => {
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        setLocationLabel("Kurnool (Default)");
        resolve(null);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const next = {
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
          };
          coordsRef.current = next;
          hasLiveGpsRef.current = true;
          setCoords(next);
          setHasLiveGps(true);
          setLocationLabel(
            `Live GPS (${next.lat.toFixed(3)}, ${next.lon.toFixed(3)})`
          );
          resolve(next);
        },
        () => {
          if (!hasLiveGpsRef.current) {
            setLocationLabel("Kurnool (Default)");
          }
          resolve(null);
        },
        {
          enableHighAccuracy: false,
          timeout: timeoutMs,
          maximumAge: 120000,
        }
      );
    });
  };

  const loadHospitals = async (
    lat: number,
    lon: number,
    tier: "RED" | "YELLOW"
  ): Promise<{ facilities: HospitalResult[]; areaLabel: string }> => {
    setLoadingFacilities(true);
    try {
      const r = await fetch(`/api/hospitals?lat=${lat}&lon=${lon}&tier=${tier}`);
      const hData = (await r.json()) as {
        facilities?: HospitalResult[];
        source?: string;
        area_name?: string;
      };
      const loaded = hData.facilities || [];
      setFacilities(loaded);
      setFacilitySource(hData.source || "");
      let nextLabel = locationLabel;
      if (hData.area_name) {
        nextLabel = hasLiveGpsRef.current
          ? `Live GPS · ${hData.area_name}`
          : `${hData.area_name} (Default)`;
        setLocationLabel(nextLabel);
      }
      return { facilities: loaded, areaLabel: nextLabel };
    } catch {
      setFacilities([]);
      return { facilities: [], areaLabel: locationLabel };
    } finally {
      setLoadingFacilities(false);
    }
  };

  useEffect(() => {
    if (restoredPass) {
      setResolvedLanguage(restoredPass.language);
      setFacilities(restoredPass.facilities);
      setLocationLabel(restoredPass.areaLabel);
      setFacilitySource("saved");
      setErrorMsg(null);
      setScopeNotice(null);
    }
  }, [restoredPass]);

  useEffect(() => {
    void requestBrowserGps(20000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (audioRef.current) audioRef.current.pause();
    };
  }, []);

  const speakWithSarvam = async (
    text: string,
    lang: Exclude<LanguageCode, "unknown">
  ) => {
    if (!text.trim()) return;
    try {
      setIsSpeaking(true);
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, languageCode: lang }),
      });
      if (!res.ok) throw new Error("TTS failed");
      const data = (await res.json()) as {
        audioBase64: string;
        mimeType: string;
      };
      const audio = new Audio(
        `data:${data.mimeType};base64,${data.audioBase64}`
      );
      audioRef.current = audio;
      audio.onended = () => setIsSpeaking(false);
      audio.onerror = () => setIsSpeaking(false);
      await audio.play();
    } catch {
      setIsSpeaking(false);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = lang;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utter);
      }
    }
  };

  const runAnalyzeTranscript = async (
    transcript: string,
    langForAnalysis: LanguageCode,
    zoneForAnalysis: BodyZone
  ) => {
    setErrorMsg(null);
    setScopeNotice(null);
    onTranscriptUpdate(transcript);
    onStageChange("analyzing");
    setStatusLabel(getLanguageOption(langForAnalysis).processingPrompt);

    try {
      const res = await fetch("/api/triage/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript,
          languageCode: langForAnalysis,
          bodyZone: zoneForAnalysis,
        }),
      });
      const data = (await res.json()) as AnalyzeResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to analyze symptoms.");
      }

      if (data.rejected_non_medical) {
        onSoapUpdate(null);
        onTranscriptUpdate("");
        setResolvedLanguage(data.resolved_language);
        onStageChange("intake");
        const vMsg =
          data.rejection_message_vernacular ||
          "I check medical symptoms only. Please tap where it hurts and tell me your health symptoms.";
        const eMsg =
          data.rejection_message_english ||
          "I check medical symptoms only. Please tap where it hurts and tell me your health symptoms.";
        setScopeNotice({ vernacular: vMsg, english: eMsg });
        void speakWithSarvam(vMsg, data.resolved_language);
        return;
      }

      if (!data.soap_draft || !data.questions) {
        throw new Error("Incomplete analysis returned.");
      }

      onZoneChange(data.soap_draft.subjective.anatomical_site);
      onSoapUpdate(data.soap_draft);
      setQuestions(data.questions);
      setActiveQuestionIdx(0);
      setResolvedLanguage(data.resolved_language);
      onStageChange("questions");

      if (data.questions[0]) {
        void speakWithSarvam(
          data.questions[0].question_vernacular,
          data.resolved_language
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Analysis failed.");
      onStageChange("intake");
    }
  };

  const cancelRecording = async () => {
    holdingRef.current = false;
    if (!recorderRef.current || !isRecordingRef.current) return;
    isRecordingRef.current = false;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    setMicLevel(0);
    try {
      await recorderRef.current.stop();
    } catch {
      // ignore cleanup error
    }
    recorderRef.current = null;
  };

  const stopRecordingAndProcess = async (hadSpeech = true) => {
    holdingRef.current = false;
    if (!recorderRef.current || !isRecordingRef.current) return;
    isRecordingRef.current = false;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    setMicLevel(0);

    const heldTooShort =
      dictationMode === "hold" &&
      performance.now() - recordStartedAtRef.current < 450;

    if (!hadSpeech || heldTooShort) {
      try {
        await recorderRef.current.stop();
      } catch {
        // ignore cleanup error
      }
      setErrorMsg(
        heldTooShort
          ? "Press and keep holding the button while speaking, or switch to Tap & Finish."
          : "No speech recorded. Press the dictate button and speak your symptoms."
      );
      onStageChange("intake");
      return;
    }

    onStageChange("analyzing");
    setStatusLabel("Transcribing regional voice via Sarvam Saaras v4...");

    try {
      const wavBlob = await recorderRef.current.stop();
      const form = new FormData();
      form.append("audio", wavBlob, "patient.wav");
      form.append("languageCode", selectedLanguage);

      const sttRes = await fetch("/api/stt", { method: "POST", body: form });
      const sttData = (await sttRes.json()) as {
        transcript?: string;
        detected_language?: Exclude<LanguageCode, "unknown">;
        error?: string;
      };

      if (!sttRes.ok || !sttData.transcript) {
        throw new Error(sttData.error || "Voice could not be transcribed.");
      }

      const detectedLang = sttData.detected_language || "te-IN";
      if (selectedLanguage === "unknown") {
        onLanguageChange(detectedLang);
      }

      await runAnalyzeTranscript(sttData.transcript, detectedLang, selectedZone);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Voice capture error.");
      onStageChange("intake");
    }
  };

  const startRecording = async (fromHold = false) => {
    if (isRecordingRef.current) return;
    setErrorMsg(null);
    setScopeNotice(null);
    holdingRef.current = fromHold;
    try {
      const rec = new WavMicRecorder();
      recorderRef.current = rec;
      isRecordingRef.current = true;
      recordStartedAtRef.current = performance.now();
      await rec.start({
        onLevel: (level) => setMicLevel(level),
      });

      if (fromHold && !holdingRef.current) {
        isRecordingRef.current = false;
        try {
          await rec.stop();
        } catch {
          // ignore cleanup error
        }
        setErrorMsg(
          "Keep holding the button while you speak, or switch to Tap & Finish."
        );
        return;
      }

      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev >= 59) {
            void stopRecordingAndProcess(true);
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      isRecordingRef.current = false;
      holdingRef.current = false;
      setErrorMsg(
        "Microphone access denied or unavailable. Allow mic permission or try a no-mic sample below."
      );
    }
  };

  const handleAnswerRedFlag = async (answer: boolean) => {
    if (!soapNote) return;
    const updatedQuestions = questions.map((q, idx) =>
      idx === activeQuestionIdx ? { ...q, answer } : q
    );
    setQuestions(updatedQuestions);

    const updatedSoap: SoapNote = {
      ...soapNote,
      objective_red_flags: updatedQuestions.map((q) => ({
        id: q.id,
        question: q.question_english,
        status: q.answer === true ? "YES" : q.answer === false ? "NO" : "PENDING",
        rationale: q.clinical_rationale,
      })),
    };
    onSoapUpdate(updatedSoap);

    if (activeQuestionIdx === 0 && updatedQuestions[1]) {
      setActiveQuestionIdx(1);
      void speakWithSarvam(
        updatedQuestions[1].question_vernacular,
        resolvedLanguage
      );
      return;
    }

    // Both red-flag questions answered -> Finalize Triage + Fetch Hospitals
    onStageChange("finalizing");
    setStatusLabel("Computing clinical route via NVIDIA Nemotron...");
    try {
      const res = await fetch("/api/triage/finalize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          soapDraft: updatedSoap,
          questions: updatedQuestions,
          languageCode: resolvedLanguage,
        }),
      });
      const data = (await res.json()) as FinalizeResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Triage finalization failed.");
      }

      onSoapUpdate(data.soap_final);
      onStageChange("result");

      void speakWithSarvam(
        data.soap_final.plan.patient_verdict_vernacular,
        resolvedLanguage
      );

      const finalTier = data.soap_final.assessment.triage_tier;
      let loadedFacilities: HospitalResult[] = [];
      let finalAreaLabel = locationLabel;

      if (finalTier === "RED" || finalTier === "YELLOW") {
        let activeCoords = coordsRef.current;
        if (!hasLiveGpsRef.current) {
          const fresh = await requestBrowserGps(5000);
          if (fresh) activeCoords = fresh;
        }
        const hRes = await loadHospitals(
          activeCoords.lat,
          activeCoords.lon,
          finalTier
        );
        loadedFacilities = hRes.facilities;
        finalAreaLabel = hRes.areaLabel;
      } else {
        setFacilities([]);
      }

      onPassCompleted?.({
        id: data.soap_final.case_id,
        savedAt: new Date().toISOString(),
        language: resolvedLanguage,
        areaLabel: finalAreaLabel,
        facilities: loadedFacilities,
        soap: data.soap_final,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Finalization failed.");
      onStageChange("questions");
    }
  };

  const stopVoiceYesNo = async (hadSpeech = true) => {
    if (!yesNoRecorderRef.current || !isVoiceAnsweringRef.current) return;
    isVoiceAnsweringRef.current = false;
    setIsVoiceAnswering(false);

    if (!hadSpeech) {
      try {
        await yesNoRecorderRef.current.stop();
      } catch {
        // ignore
      }
      setVoiceAnswerStatus("No voice heard — tap Yes/No or try again.");
      return;
    }

    setVoiceAnswerStatus("Checking your spoken Yes / No...");
    try {
      const wavBlob = await yesNoRecorderRef.current.stop();
      const form = new FormData();
      form.append("audio", wavBlob, "yesno.wav");
      form.append("languageCode", resolvedLanguage);
      const sttRes = await fetch("/api/stt", { method: "POST", body: form });
      const sttData = (await sttRes.json()) as { transcript?: string };

      if (!sttRes.ok || !sttData.transcript) {
        setVoiceAnswerStatus("Could not hear clearly — please tap Yes or No.");
        return;
      }

      const parsed = parseSpokenYesNo(sttData.transcript);
      if (parsed === null) {
        setVoiceAnswerStatus(
          `Heard "${sttData.transcript}" — please say Yes / No or tap above.`
        );
        return;
      }

      setVoiceAnswerStatus(
        `Heard "${sttData.transcript}" → ${parsed ? "YES" : "NO"}`
      );
      await handleAnswerRedFlag(parsed);
      setVoiceAnswerStatus(null);
    } catch {
      setVoiceAnswerStatus("Voice check failed — please tap Yes or No.");
    }
  };

  const startVoiceYesNo = async () => {
    if (audioRef.current) audioRef.current.pause();
    setVoiceAnswerStatus(
      "Listening... speak Yes / అవును / हाँ / ஆம் or No, then tap Stop"
    );
    try {
      const rec = new WavMicRecorder();
      yesNoRecorderRef.current = rec;
      isVoiceAnsweringRef.current = true;
      setIsVoiceAnswering(true);
      await rec.start();
    } catch {
      isVoiceAnsweringRef.current = false;
      setIsVoiceAnswering(false);
      setVoiceAnswerStatus("Mic unavailable — please tap Yes or No above.");
    }
  };

  const handleReset = () => {
    if (audioRef.current) audioRef.current.pause();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setQuestions([]);
    setActiveQuestionIdx(0);
    setFacilities([]);
    setErrorMsg(null);
    setScopeNotice(null);
    setVoiceAnswerStatus(null);
    onTranscriptUpdate("");
    onSoapUpdate(null);
    onStageChange("intake");
  };

  const finalTier = soapNote?.assessment.triage_tier;
  const isRedResult = stage === "result" && finalTier === "RED";

  return (
    <section
      className={`flex h-full flex-col justify-between rounded-3xl border border-[#DFD6C7] bg-[#FFFFFF] p-5 shadow-sm sm:p-6 ${
        isRedResult ? "pb-24 sm:pb-24" : ""
      }`}
    >
      <div>
        {/* Patient Header + Segmented Language Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE9DE] pb-4">
          <div>
            <span className="font-clinical-mono text-[10px] font-bold tracking-widest text-[#D95D39] uppercase">
              Patient Voice Front Door
            </span>
            <h2 className="font-editorial text-xl font-semibold tracking-tight text-[#14241F]">
              Zero-Typing Symptom Check
            </h2>
          </div>

          <div className="flex flex-wrap gap-1 rounded-2xl border border-[#E6DDD0] bg-[#F5EFE5] p-1">
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = selectedLanguage === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  disabled={stage !== "intake"}
                  onClick={() => onLanguageChange(opt.code)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all disabled:opacity-60 ${
                    active
                      ? "bg-[#14241F] text-[#FAF7F2] shadow-xs"
                      : "text-[#4D5853] hover:bg-white/70 hover:text-[#14241F]"
                  }`}
                >
                  {opt.nativeLabel}
                </button>
              );
            })}
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#FECDCA] bg-[#FEF3F2] px-4 py-3 text-xs font-medium text-[#B42318]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {scopeNotice && (
          <div className="animate-enter mt-4 rounded-2xl border border-[#FEDF89] bg-[#FFFAEB] px-4 py-3 text-xs text-[#7A2E0E]">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B54708]" />
              <div>
                <p className="text-sm font-bold text-[#7A2E0E]">
                  {scopeNotice.vernacular}
                </p>
                <p className="mt-0.5 text-xs font-medium text-[#93370D]">
                  {scopeNotice.english}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* STAGE 1: TAP BODY MAP & SPEAK */}
        {stage === "intake" && (
          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-[#14241F]">
                1. {langConfig.tapBodyPrompt}
              </p>
              <span className="rounded-full bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-medium text-[#5A6560]">
                {langConfig.zones[selectedZone]}
              </span>
            </div>

            <BodyMapSvg
              selectedZone={selectedZone}
              onSelectZone={onZoneChange}
              zoneLabels={langConfig.zones}
            />

            {/* Studio Voice Console */}
            <div className="rounded-2xl border border-[#E4DCCF] bg-gradient-to-b from-[#FAF7F2] to-[#F3ECE1] p-5 text-center">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-left text-sm font-semibold text-[#14241F]">
                  2. {isRecording ? langConfig.listeningPrompt : langConfig.speakPrompt}
                </p>

                {!isRecording && (
                  <div className="inline-flex rounded-xl border border-[#DFD6C7] bg-white p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setDictationMode("tap")}
                      className={`rounded-lg px-2.5 py-1 transition-colors ${
                        dictationMode === "tap"
                          ? "bg-[#14241F] text-white"
                          : "text-[#5A6560] hover:text-[#14241F]"
                      }`}
                    >
                      Tap & Finish
                    </button>
                    <button
                      type="button"
                      onClick={() => setDictationMode("hold")}
                      className={`rounded-lg px-2.5 py-1 transition-colors ${
                        dictationMode === "hold"
                          ? "bg-[#14241F] text-white"
                          : "text-[#5A6560] hover:text-[#14241F]"
                      }`}
                    >
                      Hold to Dictate
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-col items-center justify-center gap-3">
                {dictationMode === "hold" ? (
                  <>
                    <div className="relative flex items-center justify-center">
                      {isRecording && (
                        <span
                          className="animate-mic-ring absolute h-24 w-24 rounded-full bg-[#D95D39]"
                          style={{
                            transform: `scale(${1 + micLevel * 0.55})`,
                          }}
                        />
                      )}
                      <button
                        type="button"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          try {
                            e.currentTarget.setPointerCapture(e.pointerId);
                          } catch {
                            // ignore capture errors on synthetic events
                          }
                          void startRecording(true);
                        }}
                        onPointerUp={() => {
                          holdingRef.current = false;
                          if (isRecordingRef.current) {
                            void stopRecordingAndProcess(true);
                          }
                        }}
                        onPointerCancel={() => {
                          holdingRef.current = false;
                          void cancelRecording();
                        }}
                        className={`relative z-10 flex h-24 w-24 touch-none select-none flex-col items-center justify-center gap-1 rounded-full text-white shadow-lg transition-all ${
                          isRecording
                            ? "scale-105 bg-gradient-to-br from-[#B42318] to-[#8A1B12] ring-4 ring-[#FECDCA]"
                            : "bg-gradient-to-br from-[#D95D39] to-[#BC4421] ring-4 ring-[#D95D39]/15 hover:brightness-105"
                        }`}
                        aria-label="Hold to Dictate Symptoms"
                      >
                        <Mic className="h-7 w-7" />
                        <span className="text-[10px] font-bold tracking-wide uppercase">
                          {isRecording ? "Release" : "Hold"}
                        </span>
                      </button>
                    </div>

                    {isRecording ? (
                      <div className="flex flex-col items-center gap-2">
                        <div className="flex h-5 items-end gap-1">
                          {[0, 0.15, 0.3, 0.1, 0.25, 0.05, 0.2].map(
                            (delay, i) => (
                              <span
                                key={i}
                                className="animate-eq-bar w-1 rounded-full bg-[#D95D39]"
                                style={{
                                  height: `${Math.max(6, Math.min(20, 8 + micLevel * 18))}px`,
                                  animationDelay: `${delay}s`,
                                }}
                              />
                            )
                          )}
                        </div>
                        <div className="flex items-center gap-2 rounded-full bg-white px-3 py-1 font-clinical-mono text-xs font-semibold text-[#B42318] shadow-2xs">
                          <span className="h-2 w-2 animate-pulse rounded-full bg-[#B42318]" />
                          00:{String(recordSeconds).padStart(2, "0")} · Dictating
                          (release to analyze)
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[#5A6560]">
                        Press and hold while speaking — release when done (no
                        auto-stop timer)
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <div className="relative flex items-center justify-center">
                      {isRecording && (
                        <span
                          className="animate-mic-ring absolute h-24 w-24 rounded-full bg-[#D95D39]"
                          style={{
                            transform: `scale(${1 + micLevel * 0.55})`,
                          }}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          isRecording
                            ? void stopRecordingAndProcess(true)
                            : void startRecording(false)
                        }
                        className={`relative z-10 flex h-20 w-20 items-center justify-center rounded-full text-white shadow-lg transition-all active:scale-95 ${
                          isRecording
                            ? "bg-gradient-to-br from-[#B42318] to-[#8A1B12] ring-4 ring-[#FECDCA]"
                            : "bg-gradient-to-br from-[#D95D39] to-[#BC4421] ring-4 ring-[#D95D39]/15 hover:brightness-105"
                        }`}
                        aria-label={
                          isRecording ? "Done Dictating" : "Start Dictating"
                        }
                      >
                        {isRecording ? (
                          <Square className="h-7 w-7 fill-current" />
                        ) : (
                          <Mic className="h-8 w-8" />
                        )}
                      </button>
                    </div>

                    {isRecording ? (
                      <div className="flex w-full flex-col items-center gap-3">
                        <div className="flex h-5 items-end gap-1">
                          {[0, 0.15, 0.3, 0.1, 0.25, 0.05, 0.2].map(
                            (delay, i) => (
                              <span
                                key={i}
                                className="animate-eq-bar w-1 rounded-full bg-[#D95D39]"
                                style={{
                                  height: `${Math.max(6, Math.min(20, 8 + micLevel * 18))}px`,
                                  animationDelay: `${delay}s`,
                                }}
                              />
                            )
                          )}
                        </div>
                        <div className="flex items-center gap-2 rounded-full bg-white px-3 py-1 font-clinical-mono text-xs font-semibold text-[#B42318] shadow-2xs">
                          <span className="h-2 w-2 animate-pulse rounded-full bg-[#B42318]" />
                          00:{String(recordSeconds).padStart(2, "0")} · Take your
                          time, no silence cutoff
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => void stopRecordingAndProcess(true)}
                            className="inline-flex items-center gap-2 rounded-xl bg-[#1E6B5C] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#165347]"
                          >
                            <Send className="h-3.5 w-3.5" />
                            Done Speaking · Analyze
                          </button>
                          <button
                            type="button"
                            onClick={() => void cancelRecording()}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4C9B8] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#5A6560] hover:border-[#14241F] hover:text-[#14241F]"
                          >
                            <X className="h-3.5 w-3.5" />
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void startRecording(false)}
                          className="inline-flex items-center gap-2 rounded-full border border-[#D95D39]/40 bg-white px-4 py-1.5 text-xs font-bold text-[#D95D39] shadow-2xs transition-colors hover:bg-[#D95D39] hover:text-white"
                        >
                          <Mic className="h-3.5 w-3.5" />
                          Press to Dictate
                        </button>
                        <p className="text-xs text-[#5A6560]">
                          No auto-stop timer — pause freely & press Done when
                          finished
                        </p>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Subtle No-Mic Test Helper */}
              {!isRecording && (
                <div className="mt-4 border-t border-[#E2D9CB] pt-3">
                  <p className="text-[11px] font-medium text-[#5A6560]">
                    No mic handy? Run the real AI pipeline with a sample voice
                    note:
                  </p>
                  <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                    {SAMPLE_VOICE_INPUTS.map((sample, idx) => (
                      <button
                        key={sample.label}
                        type="button"
                        onClick={() => {
                          onLanguageChange(sample.lang);
                          onZoneChange(sample.zone);
                          void runAnalyzeTranscript(
                            sample.transcript,
                            sample.lang,
                            sample.zone
                          );
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCD3C4] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#14241F] shadow-2xs transition-colors hover:border-[#D95D39] hover:text-[#D95D39]"
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            idx === 0
                              ? "bg-[#B42318]"
                              : idx === 1
                                ? "bg-[#B54708]"
                                : "bg-[#067647]"
                          }`}
                        />
                        {sample.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* LOADING STATES */}
        {(stage === "analyzing" || stage === "finalizing") && (
          <div className="my-10 flex flex-col items-center justify-center rounded-3xl border border-[#E4DCCF] bg-[#FAF7F2] px-6 py-12 text-center">
            <Loader2 className="h-10 w-10 animate-spin text-[#D95D39]" />
            <p className="mt-4 font-editorial text-lg font-semibold text-[#14241F]">
              {statusLabel}
            </p>
            <p className="mt-1 text-xs text-[#5A6560]">
              Updating Doctor SOAP dashboard in real time
            </p>
          </div>
        )}

        {/* STAGE 2: 2-TAP RED-FLAG CHECK */}
        {stage === "questions" && questions[activeQuestionIdx] && (
          <div className="animate-enter mt-5 space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-[#1E6B5C]/10 px-3 py-1 font-clinical-mono text-xs font-semibold text-[#1E6B5C]">
                  RED-FLAG CHECK {activeQuestionIdx + 1} OF 2
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void speakWithSarvam(
                      questions[activeQuestionIdx].question_vernacular,
                      resolvedLanguage
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E4DCCF] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#14241F] hover:bg-[#EFE8DB]"
                >
                  <Volume2
                    className={`h-3.5 w-3.5 text-[#D95D39] ${
                      isSpeaking ? "animate-pulse" : ""
                    }`}
                  />
                  {isSpeaking ? "Speaking Aloud..." : "Listen Again"}
                </button>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFE9DE]">
                <div
                  className="h-full rounded-full bg-[#1E6B5C] transition-all duration-300"
                  style={{ width: activeQuestionIdx === 0 ? "50%" : "100%" }}
                />
              </div>
            </div>

            <div className="rounded-3xl border border-[#DFD6C7] bg-gradient-to-br from-[#FAF7F2] to-[#F4EDE1] p-6 shadow-2xs">
              <p className="text-xl leading-relaxed font-bold text-[#14241F] sm:text-2xl">
                {questions[activeQuestionIdx].question_vernacular}
              </p>
              <p className="mt-2.5 text-sm font-medium text-[#5A6560]">
                {questions[activeQuestionIdx].question_english}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <button
                type="button"
                disabled={isVoiceAnswering}
                onClick={() => void handleAnswerRedFlag(true)}
                className="flex flex-col items-center justify-center gap-2 rounded-3xl border-2 border-[#1E6B5C] bg-gradient-to-b from-[#1E6B5C] to-[#175549] px-4 py-7 text-white shadow-md transition-all hover:brightness-105 active:scale-97 disabled:opacity-60"
              >
                <ThumbsUp className="h-9 w-9" />
                <span className="text-base font-bold">
                  {getLanguageOption(resolvedLanguage).yesLabel}
                </span>
              </button>

              <button
                type="button"
                disabled={isVoiceAnswering}
                onClick={() => void handleAnswerRedFlag(false)}
                className="flex flex-col items-center justify-center gap-2 rounded-3xl border-2 border-[#D4C9B8] bg-[#FAF7F2] px-4 py-7 text-[#14241F] shadow-xs transition-all hover:border-[#14241F] hover:bg-white active:scale-97 disabled:opacity-60"
              >
                <ThumbsDown className="h-9 w-9 text-[#5A6560]" />
                <span className="text-base font-bold">
                  {getLanguageOption(resolvedLanguage).noLabel}
                </span>
              </button>
            </div>

            {/* Hands-free Voice Yes/No Alternative */}
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-[#E4DCCF] bg-[#FAF7F2] px-4 py-3 text-center">
              <button
                type="button"
                onClick={() =>
                  isVoiceAnswering
                    ? void stopVoiceYesNo(true)
                    : void startVoiceYesNo()
                }
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold shadow-xs transition-all ${
                  isVoiceAnswering
                    ? "bg-[#B42318] text-white"
                    : "border border-[#D95D39]/40 bg-white text-[#D95D39] hover:bg-[#D95D39] hover:text-white"
                }`}
              >
                {isVoiceAnswering ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" />
                    Stop Listening
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5" />
                    Or Answer by Voice (Yes / No)
                  </>
                )}
              </button>
              {voiceAnswerStatus && (
                <p className="text-xs font-medium text-[#5A6560]">
                  {voiceAnswerStatus}
                </p>
              )}
            </div>
          </div>
        )}

        {/* STAGE 3: VERNACULAR CARE ACTION CARD */}
        {stage === "result" && soapNote && finalTier !== "PENDING" && (
          <div className="animate-enter mt-5 space-y-4">
            <div
              className={`rounded-3xl border-2 p-5 ${
                finalTier === "RED"
                  ? "border-[#F04438] bg-[#FEF3F2]"
                  : finalTier === "YELLOW"
                    ? "border-[#F79009] bg-[#FFFAEB]"
                    : "border-[#12B76A] bg-[#ECFDF3]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold uppercase ${
                    finalTier === "RED"
                      ? "bg-[#B42318] text-white"
                      : finalTier === "YELLOW"
                        ? "bg-[#B54708] text-white"
                        : "bg-[#067647] text-white"
                  }`}
                >
                  {finalTier === "RED" ? (
                    <AlertTriangle className="h-3.5 w-3.5" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  {soapNote.plan.care_route_title}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    void speakWithSarvam(
                      soapNote.plan.patient_verdict_vernacular,
                      resolvedLanguage
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-[#14241F] shadow-2xs hover:bg-white"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[#D95D39]" />
                  Speak Verdict
                </button>
              </div>

              <p className="mt-3 text-lg leading-relaxed font-bold text-[#14241F]">
                {soapNote.plan.patient_verdict_vernacular}
              </p>
              <p className="mt-1.5 text-xs font-medium text-[#31423B]">
                {soapNote.plan.patient_verdict_english}
              </p>

              {finalTier === "RED" && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <a
                    href="tel:108"
                    className="inline-flex items-center gap-2 rounded-2xl bg-[#B42318] px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#912018]"
                  >
                    <PhoneCall className="h-4 w-4" />
                    Call 108 Ambulance
                  </a>
                </div>
              )}

              {finalTier === "GREEN" && (
                <div className="mt-4">
                  <div className="inline-flex items-center gap-2 rounded-2xl bg-[#067647] px-4 py-2.5 text-xs font-bold text-white">
                    <Video className="h-4 w-4" />
                    Safe for Immediate Video Tele-Consult (Share Doctor QR Pass)
                  </div>
                </div>
              )}
            </div>

            {/* Nearest Hospitals / PHCs for RED or YELLOW */}
            {(finalTier === "RED" || finalTier === "YELLOW") && (
              <div className="rounded-2xl border border-[#E4DCCF] bg-[#FAF7F2] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#14241F]">
                    <MapPin className="h-4 w-4 text-[#D95D39]" />
                    Nearest {finalTier === "RED" ? "Emergency Hospitals" : "PHCs / Clinics"}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-clinical-mono text-[10px] text-[#5A6560]">
                      {locationLabel}
                      {facilitySource ? ` · ${facilitySource}` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        const fresh = await requestBrowserGps(10000);
                        const target = fresh || coordsRef.current;
                        if (finalTier === "RED" || finalTier === "YELLOW") {
                          await loadHospitals(target.lat, target.lon, finalTier);
                        }
                      }}
                      className="rounded-lg border border-[#DCD3C4] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#14241F] hover:border-[#D95D39] hover:text-[#D95D39]"
                    >
                      {hasLiveGps ? "Refresh GPS" : "Use My GPS"}
                    </button>
                  </div>
                </div>

                {loadingFacilities ? (
                  <div className="mt-3 flex items-center gap-2 text-xs text-[#5A6560]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#D95D39]" />
                    Locating nearest hospitals via OpenStreetMap...
                  </div>
                ) : (
                  <div className="mt-3 space-y-2">
                    {facilities.map((fac, idx) => (
                      <div
                        key={fac.id}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-shadow ${
                          idx === 0
                            ? "border-[#D95D39]/50 bg-white shadow-xs"
                            : "border-[#E4DCCF] bg-white"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {idx === 0 && (
                              <span className="shrink-0 rounded-md bg-[#D95D39]/12 px-1.5 py-0.5 font-clinical-mono text-[9px] font-bold text-[#D95D39] uppercase">
                                Nearest
                              </span>
                            )}
                            <p className="truncate text-xs font-bold text-[#14241F]">
                              {fac.name}
                            </p>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-[#5A6560]">
                            {fac.distance_km > 0
                              ? `${fac.distance_km} km away · `
                              : ""}
                            {fac.address}
                          </p>
                        </div>
                        <a
                          href={fac.directions_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-white ${
                            finalTier === "RED"
                              ? "bg-[#B42318] hover:bg-[#912018]"
                              : "bg-[#D95D39] hover:bg-[#C14D2B]"
                          }`}
                        >
                          <Navigation className="h-3.5 w-3.5" />
                          Directions
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Safe While-You-Wait First-Aid & Carry Checklist */}
            {soapNote.plan.first_aid_guidance && (
              <div className="rounded-2xl border border-[#DFD6C7] bg-[#FFFFFF] p-4 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE9DE] pb-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#14241F]">
                    <ShieldCheck className="h-4 w-4 text-[#1E6B5C]" />
                    While Going to the Doctor · Safe First-Aid
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const fa = soapNote.plan.first_aid_guidance;
                      if (!fa) return;
                      const spoken = [
                        ...fa.do_now_vernacular,
                        ...fa.avoid_vernacular,
                      ].join(" ");
                      void speakWithSarvam(spoken, resolvedLanguage);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E4DCCF] bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-semibold text-[#14241F] hover:bg-[#EFE8DB]"
                  >
                    <Volume2 className="h-3 w-3 text-[#D95D39]" />
                    Listen Steps
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* Do This Now */}
                  <div className="rounded-xl border border-[#ABEFC6] bg-[#ECFDF3]/70 p-3">
                    <span className="font-clinical-mono text-[10px] font-bold tracking-wider text-[#067647] uppercase">
                      Do This Now
                    </span>
                    <ul className="mt-2 space-y-2">
                      {soapNote.plan.first_aid_guidance.do_now_vernacular.map(
                        (item, i) => (
                          <li key={i} className="text-xs text-[#14241F]">
                            <p className="font-bold leading-snug">{item}</p>
                            <p className="mt-0.5 text-[11px] text-[#31423B]">
                              {
                                soapNote.plan.first_aid_guidance
                                  ?.do_now_english[i]
                              }
                            </p>
                          </li>
                        )
                      )}
                    </ul>
                  </div>

                  {/* Do NOT Do */}
                  <div className="rounded-xl border border-[#FECDCA] bg-[#FEF3F2]/75 p-3">
                    <span className="inline-flex items-center gap-1 font-clinical-mono text-[10px] font-bold tracking-wider text-[#B42318] uppercase">
                      <Ban className="h-3 w-3" />
                      Do Not Do (No Unprescribed Pills)
                    </span>
                    <ul className="mt-2 space-y-2">
                      {soapNote.plan.first_aid_guidance.avoid_vernacular.map(
                        (item, i) => (
                          <li key={i} className="text-xs text-[#14241F]">
                            <p className="font-bold leading-snug">{item}</p>
                            <p className="mt-0.5 text-[11px] text-[#5A2D28]">
                              {
                                soapNote.plan.first_aid_guidance
                                  ?.avoid_english[i]
                              }
                            </p>
                          </li>
                        )
                      )}
                    </ul>
                  </div>
                </div>

                {/* Carry With You Checklist */}
                <div className="mt-3 rounded-xl border border-[#E4DCCF] bg-[#FAF7F2] p-3">
                  <span className="inline-flex items-center gap-1.5 font-clinical-mono text-[10px] font-bold tracking-wider text-[#14241F] uppercase">
                    <ClipboardList className="h-3 w-3 text-[#D95D39]" />
                    Carry With You
                  </span>
                  <ul className="mt-1.5 space-y-1.5">
                    {soapNote.plan.first_aid_guidance.carry_checklist_vernacular.map(
                      (item, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 text-xs text-[#14241F]"
                        >
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E6B5C]" />
                          <div>
                            <span className="font-semibold">{item}</span>{" "}
                            <span className="text-[11px] text-[#5A6560]">
                              (
                              {
                                soapNote.plan.first_aid_guidance
                                  ?.carry_checklist_english[i]
                              }
                              )
                            </span>
                          </div>
                        </li>
                      )
                    )}
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Reset Control */}
      <div className="mt-4 flex items-center justify-between border-t border-[#EFE9DE] pt-3">
        <span className="text-[11px] text-[#5A6560]">
          No login · Vernacular audio in & out
        </span>
        {(stage !== "intake" || soapNote) && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D9D0C1] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#14241F] hover:bg-[#EFE8DB]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            New Patient
          </button>
        )}
      </div>

      {/* Fixed 1-Tap Emergency Call 108 Bar on every RED result */}
      {isRedResult && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 px-4 pb-4 pt-2 print:hidden">
          <div className="pointer-events-auto mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-2xl border-2 border-[#FECDCA] bg-[#B42318] px-4 py-3 text-white shadow-2xl">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <AlertTriangle className="h-5 w-5 animate-pulse text-[#FECDCA]" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-clinical-mono text-[10px] font-bold tracking-wider text-[#FECDCA] uppercase">
                  Red Triage · Emergency Bypass
                </p>
                <p className="truncate text-xs font-semibold text-white sm:text-sm">
                  One tap to dial emergency ambulance
                </p>
              </div>
            </div>
            <a
              href="tel:108"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold text-[#B42318] shadow-sm transition-transform hover:bg-[#FEF3F2] active:scale-95 sm:text-sm"
            >
              <PhoneCall className="h-4 w-4" />
              CALL 108
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
