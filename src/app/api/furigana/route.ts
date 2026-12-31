import path from "path";
import { NextRequest, NextResponse } from "next/server";
import kuromoji from "kuromoji";
import { containsHanzi, katakanaToHiragana } from "@/lib/rubyAnnotator";
import { rateLimit, verifyAllowedOrigin } from "@/lib/supabase/server";

interface KuromojiToken {
  surface_form: string;
  reading?: string;
  pronunciation?: string;
}

interface KuromojiTokenizer {
  tokenize: (text: string) => KuromojiToken[];
}

let tokenizerPromise: Promise<KuromojiTokenizer> | null = null;

function getTokenizer(): Promise<KuromojiTokenizer> {
  if (!tokenizerPromise) {
    const dicPath = path.join(process.cwd(), "node_modules", "kuromoji", "dict");
    tokenizerPromise = new Promise<KuromojiTokenizer>((resolve, reject) => {
      kuromoji.builder({ dicPath }).build((err: Error | null, tokenizer: KuromojiTokenizer) => {
        if (err) {
          tokenizerPromise = null;
          reject(err);
        } else {
          resolve(tokenizer);
        }
      });
    });
  }
  return tokenizerPromise;
}

export async function POST(req: NextRequest) {
  if (!verifyAllowedOrigin(req)) {
    return NextResponse.json(
      { error: "Forbidden origin", readings: {}, sentenceReadings: {} },
      { status: 403 }
    );
  }
  const ip =
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "anon";
  if (!rateLimit(`furigana-ip:${ip}`, 60, 60_000)) {
    return NextResponse.json(
      { error: "Too many requests", readings: {}, sentenceReadings: {} },
      { status: 429 }
    );
  }

  try {
    const body = (await req.json()) as {
      sentences?: string[];
      tokens?: string[];
    };

    const MAX_SENTENCE_LEN = 400;
    const MAX_TOKEN_LEN = 40;
    const MAX_TOTAL_CHARS = 30_000;

    const rawSentences = Array.isArray(body.sentences) ? body.sentences.slice(0, 400) : [];
    const rawTokens = Array.isArray(body.tokens) ? body.tokens.slice(0, 600) : [];

    let totalChars = 0;
    const sentences: string[] = [];
    for (const s of rawSentences) {
      if (typeof s !== "string") continue;
      const clipped = s.slice(0, MAX_SENTENCE_LEN);
      if (totalChars + clipped.length > MAX_TOTAL_CHARS) break;
      totalChars += clipped.length;
      sentences.push(clipped);
    }

    const extraTokens: string[] = [];
    for (const t of rawTokens) {
      if (typeof t !== "string") continue;
      const clipped = t.slice(0, MAX_TOKEN_LEN);
      if (totalChars + clipped.length > MAX_TOTAL_CHARS) break;
      totalChars += clipped.length;
      extraTokens.push(clipped);
    }

    if (sentences.length === 0 && extraTokens.length === 0) {
      return NextResponse.json({ readings: {}, sentenceReadings: {} });
    }

    const tokenizer = await getTokenizer();
    const globalReadings: Record<string, string> = {};
    const sentenceReadings: Record<number, Record<string, string>> = {};

    sentences.forEach((sentence, idx) => {
      if (!sentence || !containsHanzi(sentence)) return;
      const analyzed = tokenizer.tokenize(sentence);
      const localMap: Record<string, string> = {};

      for (const tk of analyzed) {
        const surface = tk.surface_form;
        if (!surface || !containsHanzi(surface)) continue;
        const rawReading = tk.reading && tk.reading !== "*" ? tk.reading : "";
        if (!rawReading) continue;
        const hira = katakanaToHiragana(rawReading);
        if (hira && hira !== surface) {
          localMap[surface] = hira;
          if (!globalReadings[surface]) {
            globalReadings[surface] = hira;
          }
        }
      }

      if (Object.keys(localMap).length > 0) {
        sentenceReadings[idx] = localMap;
      }
    });

    // Also resolve any Intl.Segmenter word tokens that span multiple kuromoji morphemes (e.g. compound words)
    for (const rawTok of extraTokens) {
      const token = rawTok.trim();
      if (!token || !containsHanzi(token) || globalReadings[token]) continue;
      const parts = tokenizer.tokenize(token);
      if (parts.length === 0) continue;
      const combined = parts
        .map((p) => {
          const r = p.reading && p.reading !== "*" ? katakanaToHiragana(p.reading) : p.surface_form;
          return r;
        })
        .join("");
      if (combined && combined !== token) {
        globalReadings[token] = combined;
      }
    }

    return NextResponse.json({
      readings: globalReadings,
      sentenceReadings,
    });
  } catch (err) {
    console.error("Furigana API error:", err);
    return NextResponse.json(
      { error: "Failed to generate Japanese furigana", readings: {}, sentenceReadings: {} },
      { status: 500 }
    );
  }
}
