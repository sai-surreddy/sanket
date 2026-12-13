"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  Check,
  Cpu,
  History,
  Languages,
  Trash2,
  X,
} from "lucide-react";
import { PatientPane } from "@/components/PatientPane";
import { DoctorSoapPane } from "@/components/DoctorSoapPane";
import {
  deleteSavedPass,
  loadSavedPasses,
  saveTriagePass,
  type SavedTriagePass,
} from "@/lib/saved-passes";
import type { BodyZone, LanguageCode, SoapNote } from "@/lib/types";

export default function HomePage() {
  const [selectedLanguage, setSelectedLanguage] =
    useState<LanguageCode>("te-IN");
  const [selectedZone, setSelectedZone] = useState<BodyZone>("chest");
  const [liveTranscript, setLiveTranscript] = useState<string>("");
  const [soapNote, setSoapNote] = useState<SoapNote | null>(null);
  const [stage, setStage] = useState<
    "intake" | "analyzing" | "questions" | "finalizing" | "result"
  >("intake");

  const [savedPasses, setSavedPasses] = useState<SavedTriagePass[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [restoredPass, setRestoredPass] = useState<SavedTriagePass | null>(
    null
  );

  useEffect(() => {
    setSavedPasses(loadSavedPasses());
  }, []);

  const handlePassCompleted = (pass: SavedTriagePass) => {
    setSavedPasses(saveTriagePass(pass));
  };

  const handleRestorePass = (pass: SavedTriagePass) => {
    setSelectedLanguage(pass.language);
    setSelectedZone(pass.soap.subjective.anatomical_site);
    setLiveTranscript(pass.soap.subjective.vernacular_transcript);
    setSoapNote(pass.soap);
    setRestoredPass(pass);
    setStage("result");
    setDrawerOpen(false);
  };

  const handleDeletePass = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSavedPasses(deleteSavedPass(id));
  };

  const activeStep =
    stage === "intake" || stage === "analyzing"
      ? 1
      : stage === "questions" || stage === "finalizing"
        ? 2
        : 3;

  const steps = [
    { num: 1, label: "Tap & Speak" },
    { num: 2, label: "2-Tap Check" },
    { num: 3, label: "Care Route & Pass" },
  ];

  return (
    <div className="bg-editorial-dots min-h-screen text-[#14241F]">
      {/* Editorial Top Header */}
      <header className="no-print sticky top-0 z-30 border-b border-[#E4DCCF] bg-[#FAF7F2]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#D95D39] to-[#B84322] text-white shadow-sm">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-editorial text-xl font-bold tracking-tight text-[#14241F]">
                  Sanket
                </h1>
                <span className="rounded-full border border-[#E4DCCF] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#5A6560]">
                  సంకేత్ · संकेत · சங்கேத்
                </span>
              </div>
              <p className="text-xs text-[#5A6560]">
                Pre-Telemedicine Vernacular Triage & Care Router
              </p>
            </div>
          </div>

          {/* Live 3-Step Journey Stepper */}
          <nav
            aria-label="Triage Progress"
            className="hidden items-center gap-1.5 rounded-full border border-[#E4DCCF] bg-white px-2.5 py-1.5 shadow-2xs md:flex"
          >
            {steps.map((s, idx) => {
              const done = activeStep > s.num;
              const current = activeStep === s.num;
              return (
                <React.Fragment key={s.num}>
                  <div
                    className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      current
                        ? "bg-[#14241F] text-[#FAF7F2]"
                        : done
                          ? "bg-[#ECFDF3] text-[#067647]"
                          : "text-[#5A6560]"
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                        current
                          ? "bg-[#D95D39] text-white"
                          : done
                            ? "bg-[#067647] text-white"
                            : "bg-[#EFE9DE] text-[#5A6560]"
                      }`}
                    >
                      {done ? <Check className="h-2.5 w-2.5" /> : s.num}
                    </span>
                    <span>{s.label}</span>
                  </div>
                  {idx < steps.length - 1 && (
                    <span className="h-px w-3 bg-[#DCD3C4]" />
                  )}
                </React.Fragment>
              );
            })}
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-2xs transition-colors ${
                drawerOpen
                  ? "border-[#14241F] bg-[#14241F] text-white"
                  : "border-[#E4DCCF] bg-white text-[#14241F] hover:border-[#D95D39]"
              }`}
            >
              <History className="h-3.5 w-3.5 text-[#D95D39]" />
              Saved Passes ({savedPasses.length})
            </button>
            <span className="hidden items-center gap-1.5 rounded-full border border-[#E4DCCF] bg-white px-3 py-1 text-[11px] font-semibold text-[#14241F] shadow-2xs sm:inline-flex">
              <Languages className="h-3.5 w-3.5 text-[#D95D39]" />
              Sarvam AI
            </span>
            <span className="hidden items-center gap-1.5 rounded-full border border-[#E4DCCF] bg-white px-3 py-1 text-[11px] font-semibold text-[#14241F] shadow-2xs sm:inline-flex">
              <Cpu className="h-3.5 w-3.5 text-[#1E6B5C]" />
              NVIDIA Nemotron
            </span>
          </div>
        </div>

        {/* Saved Passes Slide-Down Panel */}
        {drawerOpen && (
          <div className="border-t border-[#E4DCCF] bg-[#F5EFE5] px-4 py-3 sm:px-6">
            <div className="mx-auto max-w-7xl">
              <div className="flex items-center justify-between">
                <p className="font-clinical-mono text-xs font-bold text-[#14241F] uppercase">
                  Recent Saved Doctor Passes (Stored Locally)
                </p>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-lg p-1 text-[#5A6560] hover:bg-white hover:text-[#14241F]"
                  aria-label="Close saved passes"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {savedPasses.length === 0 ? (
                <p className="mt-2 text-xs text-[#5A6560]">
                  No completed triage passes yet. Complete one check and it will
                  automatically save here for quick hospital handoff.
                </p>
              ) : (
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {savedPasses.map((pass) => {
                    const tier = pass.soap.assessment.triage_tier;
                    const badgeClass =
                      tier === "RED"
                        ? "bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]"
                        : tier === "YELLOW"
                          ? "bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]"
                          : "bg-[#ECFDF3] text-[#067647] border-[#ABEFC6]";
                    return (
                      <div
                        key={pass.id}
                        onClick={() => handleRestorePass(pass)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleRestorePass(pass);
                        }}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-2xl border border-[#DFD6C7] bg-white px-3.5 py-2.5 shadow-2xs transition-colors hover:border-[#D95D39]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`rounded-md border px-1.5 py-0.5 font-clinical-mono text-[10px] font-bold ${badgeClass}`}
                            >
                              {tier}
                            </span>
                            <span className="font-clinical-mono text-[10px] font-semibold text-[#5A6560]">
                              {pass.id}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-xs font-bold text-[#14241F]">
                            {pass.soap.subjective.chief_complaint}
                          </p>
                          <p className="truncate text-[10px] text-[#5A6560]">
                            {new Date(pass.savedAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}{" "}
                            · {pass.areaLabel}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => handleDeletePass(pass.id, e)}
                          className="shrink-0 rounded-lg p-1.5 text-[#5A6560] hover:bg-[#FEF3F2] hover:text-[#B42318]"
                          aria-label={`Delete ${pass.id}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Split-Screen Live Experience */}
      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:py-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
          <div className="no-print lg:col-span-6">
            <PatientPane
              selectedLanguage={selectedLanguage}
              onLanguageChange={setSelectedLanguage}
              selectedZone={selectedZone}
              onZoneChange={setSelectedZone}
              onTranscriptUpdate={setLiveTranscript}
              soapNote={soapNote}
              onSoapUpdate={setSoapNote}
              stage={stage}
              onStageChange={setStage}
              restoredPass={restoredPass}
              onPassCompleted={handlePassCompleted}
            />
          </div>

          <div className="lg:col-span-6">
            <DoctorSoapPane
              selectedLanguage={selectedLanguage}
              selectedZone={selectedZone}
              liveTranscript={liveTranscript}
              soapNote={soapNote}
              stage={stage}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
