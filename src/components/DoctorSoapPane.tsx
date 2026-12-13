"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  AlertOctagon,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  FileText,
  Printer,
  QrCode,
  Share2,
  ShieldAlert,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import type { BodyZone, LanguageCode, SoapNote } from "@/lib/types";

interface DoctorSoapPaneProps {
  selectedLanguage: LanguageCode;
  selectedZone: BodyZone;
  liveTranscript: string;
  soapNote: SoapNote | null;
  stage: "intake" | "analyzing" | "questions" | "finalizing" | "result";
}

export function DoctorSoapPane({
  selectedLanguage,
  selectedZone,
  liveTranscript,
  soapNote,
  stage,
}: DoctorSoapPaneProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const tier = soapNote?.assessment.triage_tier ?? "PENDING";

  const soapPlainText = soapNote
    ? [
        `SANKET PRE-TELEMEDICINE SOAP HANDOFF (${soapNote.case_id})`,
        `Triage Tier: ${soapNote.assessment.triage_tier}`,
        `Route: ${soapNote.plan.care_route_title}`,
        ``,
        `[S] SUBJECTIVE`,
        `• Chief Complaint: ${soapNote.subjective.chief_complaint}`,
        `• Site: ${soapNote.subjective.anatomical_site.toUpperCase()} | Duration: ${soapNote.subjective.duration}`,
        `• Comorbidities: ${soapNote.subjective.comorbidities.join(", ") || "None reported"}`,
        `• Vernacular (${soapNote.detected_language}): "${soapNote.subjective.vernacular_transcript}"`,
        `• English Summary: "${soapNote.subjective.english_translation}"`,
        ``,
        `[O] OBJECTIVE RED FLAGS`,
        ...soapNote.objective_red_flags.map(
          (rf) => `• ${rf.question} -> ${rf.status}`
        ),
        ``,
        `[A] ASSESSMENT`,
        `• ${soapNote.assessment.clinical_impression}`,
        `• Urgency: ${soapNote.assessment.urgency_reason}`,
        ``,
        `[P] PLAN`,
        ...soapNote.plan.doctor_handoff_notes.map((n) => `• ${n}`),
      ].join("\n")
    : "";

  useEffect(() => {
    if (!soapNote || tier === "PENDING") {
      setQrDataUrl("");
      return;
    }

    const compactPayload = JSON.stringify({
      id: soapNote.case_id,
      tier: soapNote.assessment.triage_tier,
      cc: soapNote.subjective.chief_complaint,
      site: soapNote.subjective.anatomical_site,
      dur: soapNote.subjective.duration,
      pmh: soapNote.subjective.comorbidities,
      rf: soapNote.objective_red_flags.map((r) => `${r.id}:${r.status}`),
      imp: soapNote.assessment.clinical_impression,
    });

    QRCode.toDataURL(compactPayload, {
      width: 180,
      margin: 1,
      color: { dark: "#14241F", light: "#FFFFFF" },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [soapNote, tier]);

  const handleCopy = async () => {
    if (!soapPlainText) return;
    await navigator.clipboard.writeText(soapPlainText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const whatsappUrl = soapPlainText
    ? `https://wa.me/?text=${encodeURIComponent(soapPlainText)}`
    : "#";

  const tierBadge =
    tier === "RED"
      ? "border-[#F04438]/40 bg-[#B42318] text-white"
      : tier === "YELLOW"
        ? "border-[#F79009]/40 bg-[#B54708] text-white"
        : tier === "GREEN"
          ? "border-[#12B76A]/40 bg-[#067647] text-white"
          : "border-white/15 bg-white/10 text-[#E5EFEA]";

  const tierLabel =
    tier === "RED"
      ? "RED · EMERGENCY BYPASS"
      : tier === "YELLOW"
        ? "YELLOW · LOCAL OPD <24H"
        : tier === "GREEN"
          ? "GREEN · TELE-CONSULT READY"
          : "LIVE INTAKE STREAM";

  return (
    <section className="print-only-full flex h-full flex-col overflow-hidden rounded-3xl border border-[#D8CFC0] bg-[#EFE9DD] shadow-sm">
      {/* Dark Botanical Executive Console Header */}
      <div className="bg-[#14241F] px-5 py-4 text-[#FAF7F2] sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#1E6B5C] text-white shadow-inner">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-editorial text-lg font-semibold tracking-tight text-[#FAF7F2]">
                  Doctor Live SOAP Handoff
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#A7E3CE]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#34D399]" />
                  {stage === "result" ? "Handoff Ready" : "Live Sync"}
                </span>
              </div>
              <p className="font-clinical-mono text-[11px] text-[#A9BAB3]">
                {soapNote?.case_id ?? "AWAITING VOICE"} · CareConnect Pre-Consult
                Pass
              </p>
            </div>
          </div>

          <span
            className={`rounded-full border px-3 py-1 font-clinical-mono text-[11px] font-bold tracking-wide ${tierBadge}`}
          >
            {tierLabel}
          </span>
        </div>
      </div>

      {/* Body Content */}
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        {!soapNote ? (
          <div className="flex flex-1 flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#DFD6C7] bg-white p-5 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#5A6560] uppercase">
                    <Clock className="h-3.5 w-3.5 text-[#D95D39]" />
                    Pre-Speech Telemetry
                  </div>
                  <span className="rounded-full bg-[#ECFDF3] px-2.5 py-0.5 font-clinical-mono text-[10px] font-semibold text-[#067647]">
                    SAVES ~3 MIN INTAKE
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl border border-[#EFE9DE] bg-[#FAF7F2] p-3.5">
                    <span className="text-[11px] font-medium text-[#5A6560]">
                      Tapped Body Region
                    </span>
                    <p className="mt-1 font-editorial text-base font-semibold capitalize text-[#14241F]">
                      {selectedZone}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#EFE9DE] bg-[#FAF7F2] p-3.5">
                    <span className="text-[11px] font-medium text-[#5A6560]">
                      Spoken Language
                    </span>
                    <p className="mt-1 font-clinical-mono text-base font-semibold text-[#14241F]">
                      {selectedLanguage === "unknown"
                        ? "Auto-Detect"
                        : selectedLanguage}
                    </p>
                  </div>
                </div>

                {liveTranscript && (
                  <div className="mt-4 rounded-xl border border-[#D4E4DE] bg-[#F4FAF7] p-3.5">
                    <span className="text-xs font-semibold text-[#1E6B5C]">
                      Sarvam Transcript Captured:
                    </span>
                    <p className="mt-1 text-sm text-[#14241F]">
                      {liveTranscript}
                    </p>
                  </div>
                )}
              </div>

              {/* Preview skeleton of SOAP structure */}
              <div className="rounded-2xl border border-dashed border-[#CEC3B2] bg-white/60 p-4">
                <p className="font-clinical-mono text-[10px] font-semibold tracking-wider text-[#5A6560] uppercase">
                  Live SOAP Structure (Populates Automatically)
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs text-[#5A6560]">
                  {[
                    ["S", "Chief Complaint, Duration & BP/Comorbidities"],
                    ["O", "2 Adaptive Red-Flag Rule-Out Answers"],
                    ["A", "Clinical Impression & Safety Guardrail Check"],
                    ["P", "Traffic-Light Route, QR & WhatsApp Pass"],
                  ].map(([letter, desc]) => (
                    <div
                      key={letter}
                      className="flex items-start gap-2.5 rounded-xl border border-[#E9E2D5] bg-white/80 p-2.5"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#14241F]/8 font-clinical-mono text-xs font-bold text-[#14241F]">
                        {letter}
                      </span>
                      <span className="leading-snug">{desc}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-2xl border border-[#DFD6C7] bg-white/90 p-4 text-xs leading-relaxed text-[#5A6560]">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#D95D39]" />
              <span>
                <strong className="text-[#14241F]">
                  Built for 3-Minute Tele-Consults:
                </strong>{" "}
                As soon as the patient speaks in Telugu, Hindi, or Tamil, this
                dashboard translates symptoms, tracks red-flag answers live, and
                generates an ER/OPD-ready QR handoff.
              </span>
            </div>
          </div>
        ) : (
          <div className="animate-enter flex flex-1 flex-col gap-3.5">
            {/* S: Subjective */}
            <div className="rounded-2xl border border-[#DFD6C7] bg-white p-4 shadow-2xs">
              <div className="flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1E6B5C] font-clinical-mono text-xs font-bold text-white">
                  S
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-clinical-mono text-[10px] font-semibold tracking-wider text-[#1E6B5C] uppercase">
                      Subjective Intake
                    </span>
                    <span className="rounded-md bg-[#F3EFE6] px-2 py-0.5 font-clinical-mono text-[10px] font-semibold text-[#14241F]">
                      SITE: {soapNote.subjective.anatomical_site.toUpperCase()}
                    </span>
                  </div>

                  <h3 className="mt-1.5 text-base font-bold text-[#14241F]">
                    {soapNote.subjective.chief_complaint}
                  </h3>

                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="rounded-xl bg-[#FAF7F2] px-3 py-2 text-xs">
                      <span className="text-[#5A6560]">Duration: </span>
                      <span className="font-semibold text-[#14241F]">
                        {soapNote.subjective.duration}
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#FAF7F2] px-3 py-2 text-xs">
                      <span className="text-[#5A6560]">Comorbidities: </span>
                      <span className="font-semibold text-[#14241F]">
                        {soapNote.subjective.comorbidities.length > 0
                          ? soapNote.subjective.comorbidities.join(", ")
                          : "None reported"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 space-y-1.5 rounded-xl border border-[#EFE9DE] bg-[#FCFBF8] p-3 text-xs">
                    <div>
                      <span className="font-semibold text-[#5A6560]">
                        Patient ({soapNote.detected_language}):{" "}
                      </span>
                      <span className="text-[#14241F]">
                        “{soapNote.subjective.vernacular_transcript}”
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-[#5A6560]">
                        English:{" "}
                      </span>
                      <span className="text-[#14241F]">
                        {soapNote.subjective.english_translation}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* O: Objective Red Flags */}
            <div className="rounded-2xl border border-[#DFD6C7] bg-white p-4 shadow-2xs">
              <div className="flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#14241F] font-clinical-mono text-xs font-bold text-white">
                  O
                </span>
                <div className="min-w-0 flex-1">
                  <span className="font-clinical-mono text-[10px] font-semibold tracking-wider text-[#1E6B5C] uppercase">
                    2-Tap Red-Flag Screen
                  </span>
                  <div className="mt-2 space-y-2">
                    {soapNote.objective_red_flags.map((rf) => (
                      <div
                        key={rf.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-[#EFE9DE] bg-[#FAF7F2] px-3 py-2.5"
                      >
                        <div>
                          <p className="text-xs font-semibold text-[#14241F]">
                            {rf.question}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#5A6560]">
                            {rf.rationale}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-lg px-2.5 py-1 font-clinical-mono text-[11px] font-bold ${
                            rf.status === "YES"
                              ? "bg-[#FEF3F2] text-[#B42318] ring-1 ring-[#FECDCA]"
                              : rf.status === "NO"
                                ? "bg-[#ECFDF3] text-[#067647] ring-1 ring-[#ABEFC6]"
                                : "bg-[#EFE9DE] text-[#5A6560]"
                          }`}
                        >
                          {rf.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* A: Assessment */}
            <div className="rounded-2xl border border-[#DFD6C7] bg-white p-4 shadow-2xs">
              <div className="flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#D95D39] font-clinical-mono text-xs font-bold text-white">
                  A
                </span>
                <div className="min-w-0 flex-1">
                  <span className="font-clinical-mono text-[10px] font-semibold tracking-wider text-[#1E6B5C] uppercase">
                    Clinical Assessment
                  </span>
                  <p className="mt-1 text-sm font-semibold text-[#14241F]">
                    {soapNote.assessment.clinical_impression}
                  </p>
                  <p className="mt-1 text-xs text-[#5A6560]">
                    {soapNote.assessment.urgency_reason}
                  </p>

                  {soapNote.assessment.guardrail_triggered && (
                    <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] p-2.5 text-xs font-medium text-[#B42318]">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{soapNote.assessment.guardrail_triggered}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* P: Plan + Medical Referral Ticket / QR Pass */}
            {tier !== "PENDING" && (
              <div className="animate-enter rounded-2xl border border-[#CFC5B4] bg-white p-4 shadow-xs">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-1 items-start gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1E6B5C] font-clinical-mono text-xs font-bold text-white">
                      P
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 font-clinical-mono text-[10px] font-semibold tracking-wider text-[#1E6B5C] uppercase">
                        <FileText className="h-3.5 w-3.5" />
                        Handoff Plan & Doctor Pass
                      </div>
                      <p className="mt-1 text-sm font-bold text-[#14241F]">
                        {soapNote.plan.care_route_title}
                      </p>
                      <ul className="mt-2 space-y-1 text-xs text-[#31423B]">
                        {soapNote.plan.doctor_handoff_notes.map((note, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            {tier === "RED" ? (
                              <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B42318]" />
                            ) : (
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E6B5C]" />
                            )}
                            <span>{note}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="no-print mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleCopy}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#D9D0C1] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-[#14241F] transition-colors hover:bg-[#EFE8DB]"
                        >
                          {copied ? (
                            <ClipboardCheck className="h-3.5 w-3.5 text-[#067647]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {copied ? "Copied SOAP" : "Copy SOAP"}
                        </button>

                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#1E6B5C] px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#175549]"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          WhatsApp Pass
                        </a>

                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#D9D0C1] bg-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-[#14241F] transition-colors hover:bg-[#FAF7F2]"
                        >
                          <Printer className="h-3.5 w-3.5 text-[#D95D39]" />
                          Print / Save Slip
                        </button>
                      </div>
                    </div>
                  </div>

                  {qrDataUrl && (
                    <div className="flex shrink-0 flex-col items-center rounded-2xl border border-dashed border-[#C7BAA7] bg-[#FAF7F2] p-3">
                      <img
                        src={qrDataUrl}
                        alt="Doctor SOAP QR Pass"
                        className="h-28 w-28 rounded-lg bg-white p-1.5 shadow-2xs"
                      />
                      <span className="mt-2 inline-flex items-center gap-1 font-clinical-mono text-[10px] font-bold text-[#14241F]">
                        <QrCode className="h-3 w-3 text-[#D95D39]" />
                        {soapNote.case_id}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
