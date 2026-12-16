import path from "path";
import { NextRequest, NextResponse } from "next/server";
import kuromoji from "kuromoji";
import { containsHanzi, katakanaToHiragana } from "@/lib/rubyAnnotator";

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
  try {
    const body = (await req.json()) as {
      sentences?: string[];
      tokens?: string[];
    };

    const sentences = Array.isArray(body.sentences) ? body.sentences.slice(0, 400) : [];
    const extraTokens = Array.isArray(body.tokens) ? body.tokens.slice(0, 600) : [];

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
