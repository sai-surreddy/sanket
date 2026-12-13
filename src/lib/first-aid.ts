import { sarvamTranslate } from "./sarvam";
import type { BodyZone, LanguageCode, TriageTier } from "./types";

export interface FirstAidGuidance {
  do_now_vernacular: string[];
  do_now_english: string[];
  avoid_vernacular: string[];
  avoid_english: string[];
  carry_checklist_vernacular: string[];
  carry_checklist_english: string[];
}

interface FirstAidTemplate {
  do_now: string[];
  avoid: string[];
  carry: string[];
}

function getFirstAidTemplate(
  tier: TriageTier,
  zone: BodyZone
): FirstAidTemplate {
  if (tier === "RED" && zone === "chest") {
    return {
      do_now: [
        "Sit upright calmly and rest; loosen tight collar or clothing around your chest.",
        "Wait for a 108 ambulance or have a family member take you to the hospital.",
      ],
      avoid: [
        "Do not drive yourself, walk fast, or exert yourself.",
        "Do not take unprescribed painkillers or eat heavy food before a doctor checks you.",
      ],
      carry: [
        "Show this Sanket Doctor QR Pass at the emergency desk.",
        "Carry any current blood pressure, heart, or diabetes tablet strips.",
      ],
    };
  }

  if (tier === "RED" && zone === "head") {
    return {
      do_now: [
        "Rest quietly with your head slightly raised, or lie on your side if dizzy.",
        "Note the exact time symptoms started to tell the emergency doctor.",
      ],
      avoid: [
        "Do not give food, water, or oral pills if drowsy or having trouble speaking or swallowing.",
        "Do not drive yourself to the hospital.",
      ],
      carry: [
        "Show this Sanket Doctor QR Pass at the emergency desk.",
        "Carry any blood pressure, diabetes, or seizure medicine strips.",
      ],
    };
  }

  if (tier === "RED") {
    return {
      do_now: [
        "Rest calmly, keep the painful area still, and have someone stay with you.",
        "Arrange immediate transport or call 108 for emergency evaluation.",
      ],
      avoid: [
        "Do not take leftover antibiotics, strong painkillers, or heavy meals before evaluation.",
        "Do not delay going to the hospital if symptoms worsen.",
      ],
      carry: [
        "Show this Sanket Doctor QR Pass at the emergency desk.",
        "Carry your regular medicine strips and any recent reports.",
      ],
    };
  }

  if (tier === "YELLOW") {
    return {
      do_now: [
        "Rest and take small sips of clean water or ORS if you can swallow comfortably.",
        "Visit your nearest Primary Health Centre or local doctor within 24 hours.",
      ],
      avoid: [
        "Do not self-medicate with leftover antibiotics or strong painkillers on an empty stomach.",
        "Do not wait if high fever, breathlessness, or dizziness starts.",
      ],
      carry: [
        "Show this Sanket Doctor QR Pass or WhatsApp summary to the doctor.",
        "Carry strips of any medicines you currently take.",
      ],
    };
  }

  return {
    do_now: [
      "Rest in a quiet, well-lit place and stay hydrated before your video call.",
      "Share your Doctor Pass so the telemedicine doctor has your full summary.",
    ],
    avoid: [
      "Do not take leftover prescription medicines before speaking with the doctor.",
    ],
    carry: [
      "Keep your Sanket Doctor Pass ready for the video consultation.",
      "Keep strips or photos of any daily medicines and allergies nearby.",
    ],
  };
}

/**
 * Generates clinically safe, deterministic first-aid & carry guidance
 * (zero autonomous drug prescribing) translated via Sarvam Translate.
 */
export async function buildFirstAidGuidance(
  tier: TriageTier,
  zone: BodyZone,
  languageCode: Exclude<LanguageCode, "unknown">
): Promise<FirstAidGuidance> {
  const tpl = getFirstAidTemplate(tier, zone);

  const [doNowVernacular, avoidVernacular, carryVernacular] = await Promise.all(
    [
      Promise.all(tpl.do_now.map((line) => sarvamTranslate(line, languageCode))),
      Promise.all(tpl.avoid.map((line) => sarvamTranslate(line, languageCode))),
      Promise.all(tpl.carry.map((line) => sarvamTranslate(line, languageCode))),
    ]
  );

  return {
    do_now_vernacular: doNowVernacular,
    do_now_english: tpl.do_now,
    avoid_vernacular: avoidVernacular,
    avoid_english: tpl.avoid,
    carry_checklist_vernacular: carryVernacular,
    carry_checklist_english: tpl.carry,
  };
}
