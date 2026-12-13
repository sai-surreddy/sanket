export type LanguageCode = "te-IN" | "hi-IN" | "ta-IN" | "en-IN" | "unknown";

export type BodyZone = "head" | "chest" | "stomach" | "joints" | "general";

export type TriageTier = "RED" | "YELLOW" | "GREEN";

export interface RedFlagQuestion {
  id: string;
  question_english: string;
  question_vernacular: string;
  clinical_rationale: string;
  answer: boolean | null;
}

export interface SoapNote {
  case_id: string;
  timestamp_iso: string;
  detected_language: string;
  subjective: {
    chief_complaint: string;
    vernacular_transcript: string;
    english_translation: string;
    anatomical_site: BodyZone;
    duration: string;
    comorbidities: string[];
    associated_symptoms: string[];
  };
  objective_red_flags: {
    id: string;
    question: string;
    status: "YES" | "NO" | "PENDING";
    rationale: string;
  }[];
  assessment: {
    triage_tier: TriageTier | "PENDING";
    clinical_impression: string;
    urgency_reason: string;
    guardrail_triggered: string | null;
  };
  plan: {
    care_route_title: string;
    patient_verdict_vernacular: string;
    patient_verdict_english: string;
    doctor_handoff_notes: string[];
    recommended_facility_type: "EMERGENCY_HOSPITAL" | "LOCAL_PHC_OPD" | "TELE_CONSULT";
    first_aid_guidance?: {
      do_now_vernacular: string[];
      do_now_english: string[];
      avoid_vernacular: string[];
      avoid_english: string[];
      carry_checklist_vernacular: string[];
      carry_checklist_english: string[];
    };
  };
}

export interface HospitalResult {
  id: string;
  name: string;
  amenity: "hospital" | "clinic";
  distance_km: number;
  lat: number;
  lon: number;
  address: string;
  emergency_capable: boolean;
  directions_url: string;
}

export interface AnalyzeResponse {
  rejected_non_medical?: boolean;
  rejection_message_english?: string;
  rejection_message_vernacular?: string;
  soap_draft?: SoapNote;
  questions?: RedFlagQuestion[];
  resolved_language: Exclude<LanguageCode, "unknown">;
}

export interface FinalizeResponse {
  soap_final: SoapNote;
}
