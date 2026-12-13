import type { BodyZone, RedFlagQuestion, TriageTier } from "./types";

interface GuardrailInput {
  bodyZone: BodyZone;
  transcript: string;
  englishTranslation: string;
  comorbidities: string[];
  questions: RedFlagQuestion[];
  llmTier: TriageTier;
}

interface GuardrailResult {
  finalTier: TriageTier;
  guardrailTriggered: string | null;
}

const EMERGENCY_TERMS = [
  "chest pain",
  "chest heaviness",
  "chest tightness",
  "left arm",
  "jaw pain",
  "sweating",
  "diaphoresis",
  "shortness of breath",
  "difficulty breathing",
  "breathless",
  "cannot breathe",
  "unconscious",
  "fainted",
  "seizure",
  "slurred speech",
  "facial droop",
  "sudden weakness",
  "vomiting blood",
  "hematemesis",
  "severe bleeding",
  "thunderclap",
  "chathi",
  "ఛాతి",
  "బరువు",
  "सीने",
  "மார்பு",
];

const CARDIAC_COMORBIDITIES = [
  "hypertension",
  "bp",
  "high blood pressure",
  "diabetes",
  "heart",
  "cardiac",
  "coronary",
];

const MODERATE_TERMS = [
  "fever",
  "dizziness",
  "vertigo",
  "vomiting",
  "dehydration",
  "persistent",
  "3 days",
  "days",
  "swelling",
  "కళ్ళు తిరుగు",
  "జ్వరం",
  "बुखार",
  "चक्कर",
  "காய்ச்சல்",
  "தலைச்சுற்றல்",
];

/**
 * Deterministic clinical safety floor so an LLM can never under-triage
 * life-threatening presentations (especially ACS/stroke/respiratory red flags).
 */
export function applyClinicalGuardrails(input: GuardrailInput): GuardrailResult {
  const combinedText =
    `${input.transcript} ${input.englishTranslation} ${input.comorbidities.join(" ")}`.toLowerCase();

  const yesQuestions = input.questions.filter((q) => q.answer === true);
  const hasEmergencyKeyword = EMERGENCY_TERMS.some((term) =>
    combinedText.includes(term)
  );
  const hasCardiacRisk = CARDIAC_COMORBIDITIES.some((term) =>
    combinedText.includes(term)
  );
  const hasModerateKeyword = MODERATE_TERMS.some((term) =>
    combinedText.includes(term)
  );

  // Rule 1: Chest zone + any positive red flag OR chest + cardiac risk/dizziness -> RED
  if (
    input.bodyZone === "chest" &&
    (yesQuestions.length > 0 ||
      (hasEmergencyKeyword && (hasCardiacRisk || combinedText.includes("dizz") || combinedText.includes("kallu"))))
  ) {
    return {
      finalTier: "RED",
      guardrailTriggered:
        yesQuestions.length > 0
          ? "ACS / Cardiac Red-Flag Protocol: Chest symptom with positive red-flag response requires immediate in-person ER evaluation."
          : "High-Risk Cardiac Protocol: Chest heaviness/pain with hypertension or dizziness bypassed to Emergency care.",
    };
  }

  // Rule 2: Two positive red flags anywhere -> RED
  if (yesQuestions.length >= 2) {
    return {
      finalTier: "RED",
      guardrailTriggered:
        "Dual Red-Flag Override: Both clinical rule-out checks answered YES — immediate emergency evaluation required.",
    };
  }

  // Rule 3: One positive red flag with emergency symptom -> RED; otherwise minimum YELLOW
  if (yesQuestions.length === 1) {
    if (
      hasEmergencyKeyword ||
      input.bodyZone === "head" &&
        yesQuestions[0].question_english.toLowerCase().match(/weakness|speech|vision|sudden|stiff|conscious/)
    ) {
      return {
        finalTier: "RED",
        guardrailTriggered:
          "Critical Neuro/Vascular Red-Flag Override: Positive red-flag response escalated to Emergency Bypass.",
      };
    }

    if (input.llmTier === "GREEN") {
      return {
        finalTier: "YELLOW",
        guardrailTriggered:
          "Positive Red-Flag Floor: Prevented tele-consult downgrade; routed to in-person OPD within 24 hours.",
      };
    }
  }

  // Rule 4: Chest presentation cannot be GREEN if chest discomfort/heaviness is present
  if (input.bodyZone === "chest" && input.llmTier === "GREEN" && hasEmergencyKeyword) {
    return {
      finalTier: "YELLOW",
      guardrailTriggered:
        "Chest Symptom Safety Floor: Unexplained chest discomfort requires at least timely in-person ECG/OPD assessment.",
    };
  }

  // Rule 5: Moderate symptom escalation floor
  if (input.llmTier === "GREEN" && hasModerateKeyword && hasCardiacRisk) {
    return {
      finalTier: "YELLOW",
      guardrailTriggered:
        "Comorbidity Safety Floor: Systemic symptoms with chronic risk factors routed to Local OPD.",
    };
  }

  return {
    finalTier: input.llmTier,
    guardrailTriggered: null,
  };
}
