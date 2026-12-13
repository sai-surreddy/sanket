import { NextRequest, NextResponse } from "next/server";
import { callNvidiaNemotronJson } from "@/lib/nvidia";
import { sarvamTranslate } from "@/lib/sarvam";
import { normalizeSarvamLanguage } from "@/lib/languages";
import type { BodyZone, LanguageCode, RedFlagQuestion, SoapNote } from "@/lib/types";

interface NemotronAnalyzeOutput {
  is_medical_symptom: boolean;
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
    const bodyZone: BodyZone = body.bodyZone || "general";

    const systemPrompt = `You are a senior Indian clinical triage physician AI assisting a rural pre-telemedicine intake system (Sanket).
FIRST — STRICT SCOPE CHECK:
Check whether the patient's spoken transcript describes a medical symptom, pain, illness, injury, health reading (BP/sugar), or medical concern.
- If the input is irrelevant / non-medical (for example: cricket scores, weather, jokes, politics, math, coding, movies, general knowledge questions, or greetings with NO health symptoms), set "is_medical_symptom": false and DO NOT answer the off-topic question.
- If it IS a health/medical concern, set "is_medical_symptom": true and:
  1. Produce a clean, accurate English clinical extraction for the receiving doctor.
  2. Generate EXACTLY 2 short, simple, direct Yes/No clinical rule-out questions in clear, plain English to screen for emergency red flags:
     - Chest: radiating pain to left arm/jaw/back, and heavy sweating or shortness of breath.
     - Head: sudden severe onset / worst-ever headache or slurred speech / facial droop / one-sided weakness.
     - Stomach: severe rigid abdominal pain / vomiting blood, and inability to keep fluids down / high fever.
     - Joints: inability to move or bear weight / sudden hot swollen joint with high fever.

Return STRICTLY valid JSON (no markdown fences, no commentary) matching this exact schema:
{
  "is_medical_symptom": true,
  "chief_complaint": "concise English medical chief complaint (empty string if non-medical)",
  "english_translation": "accurate English translation of what the patient said",
  "duration": "extracted onset/duration (e.g. Since last night / ~12 hours, or Not specified)",
  "comorbidities": ["list of mentioned conditions like Hypertension (BP), Diabetes, Asthma, or empty array"],
  "associated_symptoms": ["list of associated symptoms in English"],
  "clinical_impression_preliminary": "brief 1-sentence preliminary clinical note",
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

    const userPrompt = `Tapped Body Zone: ${bodyZone}
Detected Patient Language: ${resolvedLang}
Patient Spoken Transcript: "${transcript}"`;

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
        english_translation: llmOut.english_translation || transcript,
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
