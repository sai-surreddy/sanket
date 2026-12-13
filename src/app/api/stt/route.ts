import { NextRequest, NextResponse } from "next/server";
import { sarvamSpeechToText } from "@/lib/sarvam";
import { normalizeSarvamLanguage } from "@/lib/languages";
import type { LanguageCode } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("audio");
    const languageCode = (formData.get("languageCode") as LanguageCode) || "unknown";

    if (!(file instanceof Blob)) {
      return NextResponse.json(
        { error: "Missing audio file in form data." },
        { status: 400 }
      );
    }

    const buffer = await file.arrayBuffer();
    if (buffer.byteLength < 500) {
      return NextResponse.json(
        { error: "Audio clip was too short. Please speak for at least 2 seconds." },
        { status: 400 }
      );
    }

    const filename = file instanceof File && file.name ? file.name : "recording.wav";
    const result = await sarvamSpeechToText(
      buffer,
      file.type || "audio/wav",
      filename,
      languageCode
    );

    if (!result.transcript) {
      return NextResponse.json(
        { error: "Could not hear clear speech. Please tap the mic and try again." },
        { status: 422 }
      );
    }

    const resolvedLanguage = normalizeSarvamLanguage(
      result.language_code,
      languageCode
    );

    return NextResponse.json({
      transcript: result.transcript,
      detected_language: resolvedLanguage,
      language_probability: result.language_probability ?? null,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Speech recognition failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
