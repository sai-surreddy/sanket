import type { BodyZone, LanguageCode } from "./types";

export interface LanguageOption {
  code: LanguageCode;
  nativeLabel: string;
  englishLabel: string;
  shortTag: string;
  yesLabel: string;
  noLabel: string;
  tapBodyPrompt: string;
  speakPrompt: string;
  listeningPrompt: string;
  processingPrompt: string;
  zones: Record<BodyZone, string>;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: "te-IN",
    nativeLabel: "తెలుగు",
    englishLabel: "Telugu",
    shortTag: "TE",
    yesLabel: "అవును (Yes)",
    noLabel: "కాదు (No)",
    tapBodyPrompt: "నొప్పి ఉన్న భాగాన్ని తాకండి",
    speakPrompt: "మైక్ నొక్కి మీ సమస్య చెప్పండి",
    listeningPrompt: "వింటున్నాము... మాట్లాడండి",
    processingPrompt: "మీ వివరాలను పరిశీలిస్తున్నాము...",
    zones: {
      head: "తల (Head)",
      chest: "ఛాతి (Chest)",
      stomach: "కడుపు (Stomach)",
      joints: "కీళ్ళు (Joints)",
      general: "సాధారణ (General)",
    },
  },
  {
    code: "hi-IN",
    nativeLabel: "हिन्दी",
    englishLabel: "Hindi",
    shortTag: "HI",
    yesLabel: "हाँ (Yes)",
    noLabel: "नहीं (No)",
    tapBodyPrompt: "जहाँ दर्द है वहाँ टैप करें",
    speakPrompt: "माइक दबाकर अपनी समस्या बोलें",
    listeningPrompt: "सुन रहे हैं... बोलिए",
    processingPrompt: "आपके लक्षणों की जाँच हो रही है...",
    zones: {
      head: "सिर (Head)",
      chest: "सीना (Chest)",
      stomach: "पेट (Stomach)",
      joints: "जोड़ (Joints)",
      general: "सामान्य (General)",
    },
  },
  {
    code: "ta-IN",
    nativeLabel: "தமிழ்",
    englishLabel: "Tamil",
    shortTag: "TA",
    yesLabel: "ஆம் (Yes)",
    noLabel: "இல்லை (No)",
    tapBodyPrompt: "வலி உள்ள இடத்தைத் தொடவும்",
    speakPrompt: "மைக்கை அழுத்தி உங்கள் அறிகுறியைப் பேசுங்கள்",
    listeningPrompt: "கேட்கிறோம்... பேசுங்கள்",
    processingPrompt: "உங்கள் அறிகுறிகளை ஆய்வு செய்கிறோம்...",
    zones: {
      head: "தலை (Head)",
      chest: "மார்பு (Chest)",
      stomach: "வயிறு (Stomach)",
      joints: "மூட்டு (Joints)",
      general: "பொது (General)",
    },
  },
  {
    code: "unknown",
    nativeLabel: "Auto",
    englishLabel: "Any Indian Language",
    shortTag: "AUTO",
    yesLabel: "Yes / అవును / हाँ",
    noLabel: "No / కాదు / नहीं",
    tapBodyPrompt: "Tap where it hurts",
    speakPrompt: "Tap mic & speak in any language",
    listeningPrompt: "Listening in your language...",
    processingPrompt: "Analyzing symptoms & generating SOAP...",
    zones: {
      head: "Head",
      chest: "Chest",
      stomach: "Stomach",
      joints: "Joints",
      general: "General",
    },
  },
];

export function getLanguageOption(code: LanguageCode): LanguageOption {
  return (
    LANGUAGE_OPTIONS.find((item) => item.code === code) ?? LANGUAGE_OPTIONS[0]
  );
}

export function normalizeSarvamLanguage(
  detected?: string | null,
  fallback: LanguageCode = "te-IN"
): Exclude<LanguageCode, "unknown"> {
  if (
    detected === "te-IN" ||
    detected === "hi-IN" ||
    detected === "ta-IN" ||
    detected === "en-IN"
  ) {
    return detected;
  }
  if (fallback !== "unknown") {
    return fallback;
  }
  return "hi-IN";
}
