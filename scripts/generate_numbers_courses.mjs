/**
 * Generates 6 A1 Numbers & Everyday Counting Starter Courses (en, ja, es, de, it, fr)
 * into data/curated-courses/27_multi_numbers_starter.json.
 *
 * Rules:
 * - 5 chapters per language (30 chapters total), all numbers spelled out in target-language WORDS.
 * - Zero Arabic digits (0-9) inside chapter content.
 * - Natural everyday short stories/dialogues (no dry number lists, no Markdown, no Chinese/English notes).
 * - audioUrl set to "/audio/numbers/<lang>_0X.mp3".
 *
 * Security: reads AI_BASE_URL / AI_API_KEY / AI_MODEL from .env.local; never prints any secret.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT_FILE = path.join(ROOT, "data", "curated-courses", "27_multi_numbers_starter.json");

const COURSES = [
  {
    lang: "en",
    name: "English",
    slug: "lektio-orig-en-numbers-a1",
    title: "Numbers & Everyday Counting (A1)",
    description: "Five short everyday stories to master English numbers from zero to one thousand, telling time, prices, dates, and phone numbers — every number spelled out in words.",
  },
  {
    lang: "ja",
    name: "Japanese",
    slug: "lektio-orig-ja-numbers-a1",
    title: "数字と日常の数え方（A1）",
    description: "ゼロから千まで、音便（三百・六百・八百・三千）、時間、買い物、日付、電話番号を自然な会話と短文で身につける五章。",
  },
  {
    lang: "es",
    name: "Spanish",
    slug: "lektio-orig-es-numbers-a1",
    title: "Números y conteo diario (A1)",
    description: "Cinco historias cotidianas para dominar los números en español del cero al mil, la hora, los precios, las fechas y el teléfono.",
  },
  {
    lang: "de",
    name: "German",
    slug: "lektio-orig-de-numbers-a1",
    title: "Zahlen und Alltagszählen (A1)",
    description: "Fünf kurze Alltagsgeschichten für deutsche Zahlen von null bis tausend, Uhrzeit, Preise, Daten und Telefonnummern.",
  },
  {
    lang: "it",
    name: "Italian",
    slug: "lektio-orig-it-numbers-a1",
    title: "Numeri e conteggio quotidiano (A1)",
    description: "Cinque brevi storie quotidiane per padroneggiare i numeri italiani da zero a mille, l'ora, i prezzi, le date e il telefono.",
  },
  {
    lang: "fr",
    name: "French",
    slug: "lektio-orig-fr-numbers-a1",
    title: "Les nombres du quotidien (A1)",
    description: "Cinq courtes histoires pour maîtriser les nombres en français de zéro à mille, l'heure, les prix, les dates et le téléphone.",
  },
];

const CHAPTER_SPECS = [
  {
    num: "01",
    titles: {
      en: "Zero to Twenty at Home",
      ja: "ゼロから二十まで、朝のキッチン",
      es: "Del cero al veinte en casa",
      de: "Null bis zwanzig zu Hause",
      it: "Da zero a venti in casa",
      fr: "De zéro à vingt à la maison",
    },
    goal: {
      en: "Everyday scene counting from zero to twenty (include zero, one, two, three, five, seven, ten, eleven, twelve, fifteen, eighteen, twenty naturally in a warm breakfast/kitchen scene).",
      ja: "朝のキッチンで零（ゼロ）から二十までを自然に数える場面。必ず「いち・に・さん」等の基本の数え方と、「一つ・二つ・三つ・五つ・十個」などの一般的な数え方を自然に織り交ぜる。丁寧なです・ます体。アラビア数字は絶対に使わない。",
      es: "Escena cotidiana en la cocina usando números del cero al veinte (cero, uno, dos, tres, cinco, siete, diez, once, doce, quince, dieciocho, veinte).",
      de: "Alltagsszene in der Küche mit Zahlen von null bis zwanzig (null, eins, zwei, drei, fünf, sieben, zehn, elf, zwölf, fünfzehn, achtzehn, zwanzig).",
      it: "Scena quotidiana in cucina con numeri da zero a venti (zero, uno, due, tre, cinque, sette, dieci, undici, dodici, quindici, diciotto, venti).",
      fr: "Scène quotidienne dans la cuisine avec les nombres de zéro à vingt (zéro, un, deux, trois, cinq, sept, dix, onze, douze, quinze, dix-huit, vingt).",
    },
  },
  {
    num: "02",
    titles: {
      en: "Twenty-One to One Thousand",
      ja: "二十一から千まで、町の本屋と散歩",
      es: "Del veintiuno al mil",
      de: "Einundzwanzig bis tausend",
      it: "Da ventuno a mille",
      fr: "De vingt et un à mille",
    },
    goal: {
      en: "Natural story about a neighborhood bookshop and walk featuring twenty-one, thirty-five, forty-eight, seventy, eighty, ninety-nine, one hundred, three hundred, six hundred, and one thousand.",
      ja: "本屋や散歩の場面で、二十一・五十・九十・百・三百・六百・八百・千・三千を自然に使い、さんびゃく・ろっぴゃく・はっぴゃく・さんぜんなどの音変化が身につくようにする。表記は漢数字またはひらがな（アラビア数字厳禁）。丁寧なです・ます体。",
      es: "Historia cotidiana en una librería usando veintiuno, veinticinco, treinta y dos, cuarenta, sesenta, setenta, ochenta, noventa y nueve, cien, trescientos, seiscientos y mil.",
      de: "Alltagsgeschichte über einen Buchladen mit umgekehrter Einer-Zehner-Stellung: einundzwanzig, vierunddreißig, siebenundfünfzig, neunundachtzig, hundert, dreihundert, sechshundert, tausend.",
      it: "Storia quotidiana in libreria con ventuno, ventotto, trentadue, cinquanta, settanta, ottanta, novantanove, cento, trecento, seicento e mille.",
      fr: "Histoire quotidienne en librairie mettant en pratique vingt et un, quarante-deux, soixante-dix, soixante-quinze, quatre-vingts, quatre-vingt-dix, cent, trois cents et mille.",
    },
  },
  {
    num: "03",
    titles: {
      en: "Time and Daily Routine",
      ja: "時間と一日のスケジュール",
      es: "La hora y la rutina diaria",
      de: "Uhrzeit und Tagesablauf",
      it: "L'ora e la routine quotidiana",
      fr: "L'heure et la routine quotidienne",
    },
    goal: {
      en: "Short story about a full day using exact hours, half past, quarter past, quarter to, morning, afternoon, and evening (e.g., seven o'clock, half past eight, quarter past twelve, quarter to six, ten at night).",
      ja: "朝・昼・夕方・夜のスケジュールで、七時、八時半、十二時十五分、三時前、六時四十五分、夜十時などをすべて文字表記で自然に使う。丁寧なです・ます体。",
      es: "Historia de un día completo usando las siete de la mañana, las ocho y media, las doce y cuarto, las seis menos cuarto y las diez de la noche.",
      de: "Tagesablauf mit sieben Uhr, halb neun, Viertel nach zwölf, Viertel vor sechs, nachmittags und zehn Uhr abends.",
      it: "Giornata intera con le sette del mattino, le otto e mezza, mezzogiorno e un quarto, le sei meno un quarto e le dieci di sera.",
      fr: "Une journée complète avec sept heures du matin, huit heures et demie, midi et quart, six heures moins le quart et dix heures du soir.",
    },
  },
  {
    num: "04",
    titles: {
      en: "At the Café and Supermarket",
      ja: "カフェとスーパーでの買いもの",
      es: "En la cafetería y el supermercado",
      de: "Im Café und im Supermarkt",
      it: "Al bar e al supermercato",
      fr: "Au café et au supermarché",
    },
    goal: {
      en: "Natural short dialogue asking prices, paying, getting change, and hearing a small discount (e.g., three euros fifty, twelve euros, twenty euros, eight euros change, ten percent discount).",
      ja: "カフェやスーパーでの会話で、値段を聞く・お金を払う・おつりを受け取る・十パーセント割引などを自然に描く。三百五十円、五百円、千円、二千円、千五百円など、すべて文字で書く。",
      es: "Diálogo corto en una cafetería y tienda pidiendo precios, pagando con un billete de veinte euros, recibiendo cambio y mencionando un descuento del diez por ciento.",
      de: "Kurzer Dialog im Café und Supermarkt über Preise, Bezahlen mit zwanzig Euro, Wechselgeld und zehn Prozent Rabatt.",
      it: "Breve dialogo al bar e al supermercato sui prezzi, pagamento con venti euro, resto e dieci per cento di sconto.",
      fr: "Court dialogue au café et au supermarché sur les prix, le paiement avec vingt euros, la monnaie rendue et dix pour cent de réduction.",
    },
  },
  {
    num: "05",
    titles: {
      en: "Dates, Age, Floor, and Phone",
      ja: "日付・曜日・年齢・階・電話番号",
      es: "Fechas, edad, piso y teléfono",
      de: "Datum, Alter, Stockwerk und Telefon",
      it: "Date, età, piano e telefono",
      fr: "Dates, âge, étage et téléphone",
    },
    goal: {
      en: "Friendly scene introducing a birthday date, day of the week, age, apartment floor, and a spelled-out phone number (every single number written in words).",
      ja: "友だちの誕生日、曜日（火曜日・土曜日など）、年齢（二十五歳など）、マンションの階（三階・五階）、電話番号（ゼロ九ゼロ…など一桁ずつ文字で）を自然に会話や短文で表現する。",
      es: "Escena amistosa con una fecha de cumpleaños, día de la semana, edad, número de piso y un número de teléfono dicho dígito por dígito en palabras.",
      de: "Freundliche Szene mit Geburtsdatum, Wochentag, Alter, Stockwerk und einer vollständig ausgeschriebenen Telefonnummer.",
      it: "Scena amichevole con data di compleanno, giorno della settimana, età, piano dell'appartamento e numero di telefono scritto interamente in lettere.",
      fr: "Scène amicale avec une date d'anniversaire, un jour de la semaine, l'âge, l'étage de l'appartement et un numéro de téléphone écrit entièrement en lettres.",
    },
  },
];

function loadEnvLocal() {
  const envPath = path.join(ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

function runQc(lang, text) {
  const issues = [];
  const clean = (text || "").trim();
  if (!clean) return { ok: false, issues: ["empty"], count: 0 };

  if (/[0-9０-９]/.test(clean)) {
    const match = clean.match(/[0-9０-９]+/);
    issues.push(`contains digit '${match ? match[0] : ""}' — must spell ALL numbers in words`);
  }
  if (/^#{1,6}\s/m.test(clean) || /^\s*[-*•・]\s/m.test(clean) || /\*\*/.test(clean)) {
    issues.push("contains Markdown formatting");
  }

  if (lang === "ja") {
    const chars = clean.replace(/\s+/g, "").length;
    if (chars < 180 || chars > 300) issues.push(`length ${chars} chars outside [180, 300]`);
    const punct = (clean.match(/[。？！]/g) || []).length;
    if (punct < 6) issues.push(`too few puncts (${punct})`);
    if (/[这们说个吗呢吧啦呀啊哦嗯为从没让给把被对还过时车书买卖钱听饭现经总问开电关见动发]/.test(clean)) {
      issues.push("contains Simplified Chinese char");
    }
    if (/[A-Za-z]{2,}/.test(clean)) issues.push("contains Latin letters");
    return { ok: issues.length === 0, issues, count: chars, unit: "chars", punct };
  }

  const words = clean.split(/\s+/).filter(Boolean).length;
  const punct = (clean.match(/[.?!]/g) || []).length;
  if (words < 95 || words > 170) issues.push(`length ${words} words outside [95, 170]`);
  if (punct < 6 || punct / words < 0.03) issues.push(`punct density too low (${punct}/${words})`);
  if (/[\u3040-\u30ff\u3400-\u9fff]/.test(clean)) issues.push("contains CJK");
  return { ok: issues.length === 0, issues, count: words, unit: "words", punct };
}

async function callLLM(cfg, system, user) {
  const endpoint = `${cfg.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  let lastErr;
  for (let i = 1; i <= 3; i++) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model,
          temperature: 0.45,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content;
      if (!content || !content.trim()) throw new Error("empty LLM response");
      return content.trim().replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n");
    } catch (err) {
      lastErr = err;
      if (i < 3) await new Promise((r) => setTimeout(r, 1000 * i));
    }
  }
  throw lastErr;
}

async function generateChapter(cfg, course, spec) {
  const isJa = course.lang === "ja";
  const system = [
    `You are a native-level ${course.name} A1 graded-reader author writing Lektio Originals.`,
    `Write ONLY pure ${course.name} — natural everyday short story or light dialogue.`,
    "ABSOLUTE RULES:",
    "- SPELL OUT EVERY SINGLE NUMBER IN TARGET-LANGUAGE WORDS. ZERO Arabic digits (0-9 or ０-９) anywhere in the text!",
    "- Do NOT write a dry list of numbers. Tell a warm, realistic everyday scene.",
    "- Do NOT include Markdown (#, *, -, bullets), titles, translations, Chinese, English explanations (unless the target language is English), or pronunciation guides.",
    isJa ? "- Use polite です/ます form consistently throughout." : "",
  ].filter(Boolean).join("\n");

  let feedback = "";
  let best = "";
  let bestQc = null;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const user = [
      `Chapter ${spec.num}: ${spec.titles[course.lang]}`,
      `Topic & required numbers: ${spec.goal[course.lang]}`,
      `Format: 3 to 4 short paragraphs (separated by one blank line).`,
      isJa
        ? "Length: STRICTLY between 180 and 280 Japanese characters (excluding whitespace)."
        : "Length: STRICTLY between 100 and 160 words.",
      "Double check before replying: ZERO Arabic digits (0,1,2,3,4,5,6,7,8,9) anywhere!",
      feedback ? `\nPREVIOUS DRAFT FAILED QC: ${feedback}. Fix ALL issues.` : "",
    ].filter(Boolean).join("\n");

    const text = await callLLM(cfg, system, user);
    const qc = runQc(course.lang, text);
    best = text;
    bestQc = qc;
    if (qc.ok) return { text, qc, attempts: attempt };
    feedback = qc.issues.join("; ");
  }
  return { text: best, qc: bestQc, attempts: 4 };
}

async function runPool(tasks, concurrency, fn) {
  let idx = 0;
  const runners = Array.from({ length: Math.min(concurrency, tasks.length) }, async () => {
    while (idx < tasks.length) {
      const i = idx++;
      await fn(tasks[i]);
    }
  });
  await Promise.all(runners);
}

async function main() {
  loadEnvLocal();
  const apiKey = String(process.env.AI_API_KEY || "").trim();
  const baseUrl = String(process.env.AI_BASE_URL || "https://api.deepseek.com/v1").trim();
  const model = String(process.env.AI_MODEL || "deepseek-chat").trim();
  if (!apiKey || apiKey.includes("your-ai-api-key")) {
    console.error("ERROR: AI_API_KEY missing in .env.local");
    process.exit(1);
  }
  const cfg = { apiKey, baseUrl, model };

  const tasks = [];
  const results = new Map();
  for (const course of COURSES) {
    results.set(course.lang, []);
    for (const spec of CHAPTER_SPECS) {
      tasks.push({ course, spec });
    }
  }

  let pass = 0;
  let warn = 0;
  await runPool(tasks, 6, async ({ course, spec }) => {
    const { text, qc, attempts } = await generateChapter(cfg, course, spec);
    results.get(course.lang).push({
      num: spec.num,
      title: spec.titles[course.lang],
      content: text,
      level: "A1",
      shortLevel: "A1",
      audioUrl: `/audio/numbers/${course.lang}_${spec.num}.mp3`,
      coverImageUrl: null,
    });
    if (qc.ok) {
      pass++;
      console.log(`[${course.lang.toUpperCase()} #${spec.num}] PASS | ${qc.count}${qc.unit === "chars" ? "c" : "w"} | punct=${qc.punct} | att=${attempts}`);
    } else {
      warn++;
      console.warn(`[${course.lang.toUpperCase()} #${spec.num}] WARN | ${qc.count}${qc.unit === "chars" ? "c" : "w"} | att=${attempts} | ${qc.issues.join("; ")}`);
    }
  });

  const payload = {
    courses: COURSES.map((c) => {
      const chapters = results.get(c.lang).sort((a, b) => Number(a.num) - Number(b.num));
      return {
        slug: c.slug,
        language_code: c.lang,
        title: c.title,
        author: "Lektio Originals",
        description: c.description,
        level: "A1",
        shortLevel: "A1",
        coverImageUrl: null,
        tags: ["Lektio Originals", "Numbers", "A1"],
        chapters,
      };
    }),
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(`\nWrote ${OUT_FILE} | PASS=${pass} WARN=${warn}`);
  if (warn > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error("FATAL:", err.message || err);
  process.exit(1);
});
