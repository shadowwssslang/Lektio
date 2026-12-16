import { NextRequest, NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { getLanguageConfig } from "@/lib/languages";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = String(body.text || "").trim();
    const langCode = String(body.lang || "en");
    const requestedVoice = body.voice ? String(body.voice) : "";
    const rate = typeof body.rate === "string" ? body.rate : "+0%";

    if (!text) {
      return NextResponse.json({ error: "Missing text" }, { status: 400 });
    }
    if (text.length > 1500) {
      return NextResponse.json({ error: "Text too long for single segment" }, { status: 400 });
    }

    const langConfig = getLanguageConfig(langCode);
    const voiceId = requestedVoice || langConfig.voices[0]?.id || "en-US-AndrewMultilingualNeural";

    const tts = new MsEdgeTTS();
    await tts.setMetadata(voiceId, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

    const { audioStream } = tts.toStream(text, { rate });
    const chunks: Buffer[] = [];

    await new Promise<void>((resolve, reject) => {
      audioStream.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
      audioStream.on("end", () => resolve());
      audioStream.on("error", (err: Error) => reject(err));
    });

    const audioBuffer = Buffer.concat(chunks);

    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch (err) {
    console.error("TTS error:", err);
    return NextResponse.json(
      { error: "TTS generation failed", detail: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
