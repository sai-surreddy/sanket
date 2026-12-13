/**
 * Matches spoken Telugu, Hindi, Tamil, or English affirmative/negative replies
 * for hands-free Step 2 red-flag answering.
 */
export function parseSpokenYesNo(transcript: string): boolean | null {
  const text = transcript.trim().toLowerCase();
  if (!text) return null;

  const noTokens = [
    "కాదు",
    "లేదు",
    "kadu",
    "kaadu",
    "ledu",
    "ledhu",
    "नहीं",
    "नही",
    "nahi",
    "nahin",
    "இல்லை",
    "இல்ல",
    "illai",
    "illa",
    "nope",
    "negative",
    "no",
    "not",
  ];

  const yesTokens = [
    "అవును",
    "ఉంది",
    "avunu",
    "avnu",
    "undi",
    "undhi",
    "हाँ",
    "हां",
    "जी",
    "haan",
    "ha",
    "hai",
    "ஆம்",
    "ஆமா",
    "இருக்கு",
    "aam",
    "ama",
    "irukku",
    "yes",
    "yeah",
    "yep",
    "correct",
    "true",
  ];

  // Check negative phrases first (e.g. "nahi hai" or "ledhu")
  for (const tok of noTokens) {
    const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = /[^\x00-\x7F]/.test(tok)
      ? new RegExp(escaped, "i")
      : new RegExp(`\\b${escaped}\\b`, "i");
    if (regex.test(text)) {
      return false;
    }
  }

  for (const tok of yesTokens) {
    const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = /[^\x00-\x7F]/.test(tok)
      ? new RegExp(escaped, "i")
      : new RegExp(`\\b${escaped}\\b`, "i");
    if (regex.test(text)) {
      return true;
    }
  }

  return null;
}
