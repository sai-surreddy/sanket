import { NextRequest, NextResponse } from "next/server";
import { callNvidiaNemotronJson } from "@/lib/nvidia";
import { applyClinicalGuardrails } from "@/lib/clinical-guardrails";
import { buildFirstAidGuidance } from "@/lib/first-aid";
import { sarvamTranslate } from "@/lib/sarvam";
import { normalizeSarvamLanguage } from "@/lib/languages";
import type {
  LanguageCode,
  RedFlagQuestion,
  SoapNote,
  TriageTier,
} from "@/lib/types";

interface NemotronFinalizeOutput {
  triage_tier: TriageTier;
  clinical_impression: string;
  urgency_reason: string;
  care_route_title: string;
  patient_verdict_english: string;
  doctor_handoff_notes: string[];
}

const DEFAULT_ENGLISH_VERDICTS: Record<TriageTier, string> = {
  RED: "This needs urgent emergency care. Do not wait for a video call. Please go to the nearest emergency hospital immediately or call 108.",
  YELLOW:
    "Please visit your nearest Primary Health Centre or local doctor within 24 hours for an in-person check.",
  GREEN:
    "Your symptoms appear stable for a video doctor consultation right now. Please share your Doctor Pass to join the call.",
};

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      soapDraft?: SoapNote;
      questions?: RedFlagQuestion[];
      languageCode?: LanguageCode;
    };

    if (!body.soapDraft || !Array.isArray(body.questions)) {
      return NextResponse.json(
        { error: "soapDraft and questions are required." },
        { status: 400 }
      );
    }

    const resolvedLang = normalizeSarvamLanguage(
      body.languageCode || (body.soapDraft.detected_language as LanguageCode),
      "te-IN"
    );

    const answeredSummary = body.questions
      .map(
        (q, i) =>
          `Q${i + 1}: ${q.question_english} -> Answer: ${
            q.answer === true ? "YES" : q.answer === false ? "NO" : "UNKNOWN"
          }`
      )
      .join("\n");

    const systemPrompt = `You are a senior Indian telemedicine triage physician completing a pre-consult Care Router & SOAP handoff.
Determine the exact triage tier:
- RED: Emergency Bypass — potential life/limb-threatening presentation (ACS/chest pain + risk factors or red flags, stroke signs, respiratory distress, severe trauma/bleeding). Do NOT wait for video call.
- YELLOW: Local OPD Within 24h — needs in-person physical exam, vitals, or lab/ECG within 24h at PHC/clinic.
- GREEN: Tele-Consult Ready — low acuity, safe for immediate video tele-consultation.

Return STRICTLY valid JSON (no markdown fences) matching this exact schema (ALL fields in clear English):
{
  "triage_tier": "RED" | "YELLOW" | "GREEN",
  "clinical_impression": "concise clinical impression in English (1-2 sentences)",
  "urgency_reason": "concise clinical reasoning explaining why this tier was selected",
  "care_route_title": "Emergency Bypass — Go to Hospital Now" | "Local OPD Within 24 Hours" | "Tele-Consult Ready (Video Call)",
  "patient_verdict_english": "Clear, calm, caring 2-sentence plain English instruction telling the patient/family what to do next",
  "doctor_handoff_notes": ["bullet 1 for doctor", "bullet 2 (e.g. suggested ECG/vitals or tele-consult focus)", "bullet 3"]
}`;

    const userPrompt = `Body Site: ${body.soapDraft.subjective.anatomical_site}
Chief Complaint: ${body.soapDraft.subjective.chief_complaint}
Patient Transcript: "${body.soapDraft.subjective.vernacular_transcript}"
English Translation: "${body.soapDraft.subjective.english_translation}"
Duration: ${body.soapDraft.subjective.duration}
Comorbidities: ${body.soapDraft.subjective.comorbidities.join(", ") || "None reported"}
Associated Symptoms: ${body.soapDraft.subjective.associated_symptoms.join(", ") || "None"}

2-Tap Red-Flag Responses:
${answeredSummary}`;

    const llmOut = await callNvidiaNemotronJson<NemotronFinalizeOutput>([
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ]);

    const llmTier: TriageTier =
      llmOut.triage_tier === "RED" ||
      llmOut.triage_tier === "YELLOW" ||
      llmOut.triage_tier === "GREEN"
        ? llmOut.triage_tier
        : "YELLOW";

    const guardrail = applyClinicalGuardrails({
      bodyZone: body.soapDraft.subjective.anatomical_site,
      transcript: body.soapDraft.subjective.vernacular_transcript,
      englishTranslation: body.soapDraft.subjective.english_translation,
      comorbidities: body.soapDraft.subjective.comorbidities,
      questions: body.questions,
      llmTier,
    });

    const finalTier = guardrail.finalTier;
    const escalatedByGuardrail = finalTier !== llmTier;

    const facilityType =
      finalTier === "RED"
        ? "EMERGENCY_HOSPITAL"
        : finalTier === "YELLOW"
        ? "LOCAL_PHC_OPD"
        : "TELE_CONSULT";

    const careRouteTitle =
      finalTier === "RED"
        ? "Emergency Bypass — Go to Hospital Now"
        : finalTier === "YELLOW"
        ? "Local OPD Within 24 Hours"
        : "Tele-Consult Ready (Video Call)";

    const patientVerdictEnglish = escalatedByGuardrail
      ? DEFAULT_ENGLISH_VERDICTS[finalTier]
      : llmOut.patient_verdict_english || DEFAULT_ENGLISH_VERDICTS[finalTier];

    const [patientVerdictVernacular, firstAidGuidance] = await Promise.all([
      sarvamTranslate(patientVerdictEnglish, resolvedLang),
      buildFirstAidGuidance(
        finalTier,
        body.soapDraft.subjective.anatomical_site,
        resolvedLang
      ),
    ]);

    const soapFinal: SoapNote = {
      ...body.soapDraft,
      objective_red_flags: body.questions.map((q) => ({
        id: q.id,
        question: q.question_english,
        status: q.answer === true ? "YES" : q.answer === false ? "NO" : "PENDING",
        rationale: q.clinical_rationale,
      })),
      assessment: {
        triage_tier: finalTier,
        clinical_impression: llmOut.clinical_impression,
        urgency_reason: llmOut.urgency_reason,
        guardrail_triggered: guardrail.guardrailTriggered,
      },
      plan: {
        care_route_title: careRouteTitle,
        patient_verdict_vernacular: patientVerdictVernacular,
        patient_verdict_english: patientVerdictEnglish,
        doctor_handoff_notes: Array.isArray(llmOut.doctor_handoff_notes)
          ? llmOut.doctor_handoff_notes
          : [],
        recommended_facility_type: facilityType,
        first_aid_guidance: firstAidGuidance,
      },
    };

    return NextResponse.json({ soap_final: soapFinal });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Triage finalization failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
