import type { HospitalResult, LanguageCode, SoapNote } from "./types";

export interface SavedTriagePass {
  id: string;
  savedAt: string;
  language: Exclude<LanguageCode, "unknown">;
  areaLabel: string;
  facilities: HospitalResult[];
  soap: SoapNote;
}

const STORAGE_KEY = "sanket_saved_passes_v1";
const MAX_SAVED = 10;

export function loadSavedPasses(): SavedTriagePass[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedTriagePass[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTriagePass(pass: SavedTriagePass): SavedTriagePass[] {
  const existing = loadSavedPasses().filter((p) => p.id !== pass.id);
  const next = [pass, ...existing].slice(0, MAX_SAVED);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function deleteSavedPass(id: string): SavedTriagePass[] {
  const next = loadSavedPasses().filter((p) => p.id !== id);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  }
  return next;
}
