import { NextRequest, NextResponse } from "next/server";
import { sarvamTextToSpeech } from "@/lib/sarvam";
import { normalizeSarvamLanguage } from "@/lib/languages";
import type { LanguageCode } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      text?: string;
      languageCode?: LanguageCode;
    };

    if (!body.text || !body.text.trim()) {
      return NextResponse.json(
        { error: "Text is required for speech synthesis." },
        { status: 400 }
      );
    }

    const resolvedLang = normalizeSarvamLanguage(body.languageCode, "te-IN");
    const audioBase64 = await sarvamTextToSpeech(body.text, resolvedLang);

    return NextResponse.json({
      audioBase64,
      mimeType: "audio/wav",
      languageCode: resolvedLang,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Text-to-speech failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
