import { NextRequest, NextResponse } from "next/server";
import { callNvidiaNemotronJson } from "@/lib/nvidia";
import { sarvamTranslate, sarvamTranslateToEnglish } from "@/lib/sarvam";
import { normalizeSarvamLanguage } from "@/lib/languages";
import type { BodyZone, LanguageCode, RedFlagQuestion, SoapNote } from "@/lib/types";

interface NemotronAnalyzeOutput {
  is_medical_symptom: boolean;
  detected_body_zone?: string;
  chief_complaint: string;
  english_translation: string;
  duration: string;
  comorbidities: string[];
  associated_symptoms: string[];
  clinical_impression_preliminary: string;
  red_flag_questions: {
    question_english: string;
    clinical_rationale: string;
  }[];
}

const VALID_BODY_ZONES: BodyZone[] = ["head", "chest", "stomach", "joints", "general"];

function resolveBodyZone(detected: string | undefined, fallback: BodyZone): BodyZone {
  const normalized = detected?.trim().toLowerCase() as BodyZone | undefined;
  if (normalized && VALID_BODY_ZONES.includes(normalized)) {
    return normalized;
  }
  return fallback;
}

const NON_MEDICAL_ENGLISH =
  "I check medical symptoms only. Please tap where it hurts and tell me your health symptoms.";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      transcript?: string;
      languageCode?: LanguageCode;
      bodyZone?: BodyZone;
    };

    const transcript = body.transcript?.trim();
    if (!transcript) {
      return NextResponse.json(
        { error: "Transcript is required." },
        { status: 400 }
      );
    }

    const resolvedLang = normalizeSarvamLanguage(body.languageCode, "te-IN");
    const tappedZone: BodyZone = body.bodyZone || "general";

    // Step 1: Translate regional transcript to accurate English via Sarvam AI first
    // so downstream clinical reasoning never hallucinates from regional script tokens.
    const sarvamTranslated = await sarvamTranslateToEnglish(
      transcript,
      resolvedLang
    );
    const hasVerifiedSarvamEnglish =
      Boolean(sarvamTranslated) &&
      (resolvedLang === "en-IN" ||
        (sarvamTranslated !== transcript && /[a-zA-Z]{2,}/.test(sarvamTranslated)));
    const authoritativeEnglish = hasVerifiedSarvamEnglish
      ? sarvamTranslated
      : transcript;

    const systemPrompt = `You are a senior Indian clinical triage physician AI assisting a rural pre-telemedicine intake system (Sanket).
FIRST — STRICT SCOPE CHECK:
Check whether the patient's translated complaint describes a medical symptom, pain, illness, injury, fall/trauma, health reading (BP/sugar), or medical concern.
- If the input is irrelevant / non-medical (for example: cricket scores, weather, jokes, politics, math, coding, movies, general knowledge questions, or greetings with NO health symptoms), set "is_medical_symptom": false and DO NOT answer the off-topic question.
- If it IS a health/medical concern, set "is_medical_symptom": true and:
  1. CRITICAL ACCURACY RULE: Base ALL medical extraction STRICTLY on what the patient actually said in the Verified English Translation below. NEVER invent chest pain, breathing issues, or unrelated symptoms that the patient did not report, even if User-Tapped Body Zone was left on another zone.
  2. Set "detected_body_zone" to the ACTUAL anatomical zone mentioned by the patient ("head" | "chest" | "stomach" | "joints" | "general"). Use "joints" for arm, wrist, hand, shoulder, leg, knee, ankle, bone, or back injury/pain. Only keep User-Tapped Body Zone if the transcript is vague about location.
  3. Generate EXACTLY 2 short, simple, direct Yes/No clinical rule-out questions in clear, plain English specifically relevant to the patient's ACTUAL complaint and detected_body_zone:
     - chest: radiating pain to left arm/jaw/back, and heavy sweating or shortness of breath.
     - head: sudden severe onset / worst-ever headache or slurred speech / facial droop / one-sided weakness.
     - stomach: severe rigid abdominal pain / vomiting blood, and inability to keep fluids down / high fever.
     - joints (including wrist/arm/fall/injury): visible deformity / severe swelling / bone poking or open bleeding wound, and numbness/tingling or complete inability to move or bear weight.
     - general: high fever with altered consciousness / breathing difficulty, or persistent inability to keep fluids down.

Return STRICTLY valid JSON (no markdown fences, no commentary) matching this exact schema:
{
  "is_medical_symptom": true,
  "detected_body_zone": "head" | "chest" | "stomach" | "joints" | "general",
  "chief_complaint": "concise English medical chief complaint accurately reflecting the patient's words (empty string if non-medical)",
  "english_translation": "faithful English translation matching the Verified English Translation",
  "duration": "extracted onset/duration (e.g. Since last night / After a bike fall, or Not specified)",
  "comorbidities": ["list of explicitly mentioned conditions like Hypertension (BP), Diabetes, Asthma, or empty array"],
  "associated_symptoms": ["list of associated symptoms explicitly mentioned in English"],
  "clinical_impression_preliminary": "brief 1-sentence preliminary clinical note matching the actual complaint",
  "red_flag_questions": [
    {
      "question_english": "Short, simple Yes/No clinical red-flag question 1 in plain English",
      "clinical_rationale": "Why this rule-out matters"
    },
    {
      "question_english": "Short, simple Yes/No clinical red-flag question 2 in plain English",
      "clinical_rationale": "Why this rule-out matters"
    }
  ]
}`;

    const userPrompt = `User-Tapped Body Zone (may be default): ${tappedZone}
Detected Patient Language: ${resolvedLang}
Verified English Translation (Sarvam AI): "${authoritativeEnglish}"
Original Patient Transcript: "${transcript}"`;

    const llmOut = await callNvidiaNemotronJson<NemotronAnalyzeOutput>([
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ]);

    if (llmOut.is_medical_symptom === false) {
      const rejectionVernacular = await sarvamTranslate(
        NON_MEDICAL_ENGLISH,
        resolvedLang
      );
      return NextResponse.json({
        rejected_non_medical: true,
        rejection_message_english: NON_MEDICAL_ENGLISH,
        rejection_message_vernacular: rejectionVernacular,
        resolved_language: resolvedLang,
      });
    }

    const bodyZone = resolveBodyZone(llmOut.detected_body_zone, tappedZone);
    const englishTranslation = hasVerifiedSarvamEnglish
      ? sarvamTranslated
      : llmOut.english_translation || transcript;

    const rawQuestions = (llmOut.red_flag_questions || []).slice(0, 2);
    while (rawQuestions.length < 2) {
      rawQuestions.push({
        question_english:
          rawQuestions.length === 0
            ? "Are you having difficulty breathing or sweating heavily right now?"
            : "Is the pain sudden and very severe?",
        clinical_rationale: "General acute distress screen",
      });
    }

    const translatedQuestions = await Promise.all(
      rawQuestions.map((q) => sarvamTranslate(q.question_english, resolvedLang))
    );

    const questions: RedFlagQuestion[] = rawQuestions.map((q, idx) => ({
      id: `rf-${idx + 1}`,
      question_english: q.question_english,
      question_vernacular: translatedQuestions[idx] || q.question_english,
      clinical_rationale: q.clinical_rationale,
      answer: null,
    }));

    const caseId = `SNK-${Math.floor(100000 + Math.random() * 900000)}`;

    const soapDraft: SoapNote = {
      case_id: caseId,
      timestamp_iso: new Date().toISOString(),
      detected_language: resolvedLang,
      subjective: {
        chief_complaint: llmOut.chief_complaint || "Spoken symptom intake",
        vernacular_transcript: transcript,
        english_translation: englishTranslation,
        anatomical_site: bodyZone,
        duration: llmOut.duration || "Not specified",
        comorbidities: Array.isArray(llmOut.comorbidities)
          ? llmOut.comorbidities
          : [],
        associated_symptoms: Array.isArray(llmOut.associated_symptoms)
          ? llmOut.associated_symptoms
          : [],
      },
      objective_red_flags: questions.map((q) => ({
        id: q.id,
        question: q.question_english,
        status: "PENDING",
        rationale: q.clinical_rationale,
      })),
      assessment: {
        triage_tier: "PENDING",
        clinical_impression:
          llmOut.clinical_impression_preliminary ||
          "Awaiting 2-tap red-flag confirmation.",
        urgency_reason: "Pending patient Yes/No rule-out responses.",
        guardrail_triggered: null,
      },
      plan: {
        care_route_title: "Awaiting Red-Flag Check",
        patient_verdict_vernacular: "",
        patient_verdict_english: "",
        doctor_handoff_notes: [],
        recommended_facility_type: "TELE_CONSULT",
      },
    };

    return NextResponse.json({
      rejected_non_medical: false,
      soap_draft: soapDraft,
      questions,
      resolved_language: resolvedLang,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Symptom analysis failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
