import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isAuthorizedAgent(req: NextRequest): boolean {
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  if (!bearer) return false;
  const expected = (
    process.env.LEKTIO_AGENT_TOKEN ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();
  if (!expected) return false;
  return safeEqual(bearer, expected);
}

async function resolveUserId(
  db: NonNullable<ReturnType<typeof getServiceClient>>,
  emailParam?: string | null
): Promise<{ id: string; email: string } | null> {
  const targetEmail = (
    emailParam ||
    process.env.ADMIN_EMAIL ||
    "jorycealian@gmail.com"
  )
    .trim()
    .toLowerCase();

  let page = 1;
  while (page <= 10) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) return null;
    const users = data?.users ?? [];
    const match = users.find((u) => (u.email || "").trim().toLowerCase() === targetEmail);
    if (match) return { id: match.id, email: match.email || targetEmail };
    if (users.length < 200) break;
    page += 1;
  }
  return null;
}

function distributeExactInt(total: number, count: number): number[] {
  if (count <= 0) return [];
  const clean = Math.max(0, Math.round(total));
  const base = Math.floor(clean / count);
  const rem = clean - base * count;
  const out = new Array<number>(count).fill(base);
  for (let i = 0; i < rem; i++) {
    out[count - 1 - i] += 1;
  }
  return out;
}

interface RawLingqPeriodRow {
  period?: string;
  reading_val?: number;
  listening_val?: number;
  knownWords_val?: number;
  coins_val?: number;
  earnedCoins_val?: number;
}

interface RawLingqSummaryAll {
  wpm?: number;
  readWords?: number;
  listeningTime?: number;
  studyTime?: number;
  readingUsage?: number;
  listeningUsage?: number;
  earnedCoins?: number;
  cardsCreated?: number;
  cardsLearned?: number;
}

interface RawLingqLangPayload {
  summary_all?: RawLingqSummaryAll;
  monthly_rows?: RawLingqPeriodRow[];
  daily_30d_rows?: RawLingqPeriodRow[];
}

function buildLingqArchiveFromPayload(
  lang: string,
  langData: RawLingqLangPayload,
  exportedAt?: string
) {
  const s = langData?.summary_all;
  if (!s) return null;
  const monthly = (langData.monthly_rows || [])
    .filter((r) => Boolean(r.period))
    .map((r) => ({
      period: String(r.period),
      readingWords: Math.round(r.reading_val || 0),
      listeningHours: Number((r.listening_val || 0).toFixed(1)),
      knownAdded: Math.round(r.knownWords_val || 0),
      coinsEarned: Math.round(r.earnedCoins_val ?? r.coins_val ?? 0),
    }))
    .sort((a, b) => a.period.replace(/\//g, "-").localeCompare(b.period.replace(/\//g, "-")));

  return {
    langCode: lang,
    exportedAt: exportedAt || new Date().toISOString().slice(0, 10),
    studyHours: Number(((s.studyTime || 0) / 3600).toFixed(1)),
    readingHours: Number(((s.readingUsage || 0) / 3600).toFixed(1)),
    listeningHours: Number((s.listeningTime || (s.listeningUsage || 0) / 3600).toFixed(1)),
    readWords: Math.round(s.readWords || 0),
    wpm: Math.round(s.wpm || 0),
    earnedCoins: Math.round(s.earnedCoins || 0),
    cardsCreated: Math.round(s.cardsCreated || 0),
    cardsLearned: Math.round(s.cardsLearned || 0),
    monthly,
  };
}

function buildDailyUpsertsFromLingq(
  userId: string,
  lang: string,
  langData: RawLingqLangPayload,
  exportedAt?: string
) {
  const exportDateStr = String(exportedAt || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const exportMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(exportDateStr);
  const now = new Date();
  const exportYear = exportMatch ? Number(exportMatch[1]) : now.getFullYear();
  const exportMonth = exportMatch ? Number(exportMatch[2]) : now.getMonth() + 1;
  const exportDay = exportMatch ? Number(exportMatch[3]) : now.getDate();

  const dailyMap = new Map<
    string,
    { words_read: number; listen_minutes: number; lexemes_graduated: number }
  >();
  const exactDailyDates = new Set<string>();

  for (const r of langData.daily_30d_rows || []) {
    const rawPeriod = String(r.period || "").trim();
    let dateKey = "";
    const fullMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(rawPeriod);
    const shortMatch = /^(\d{1,2})[-/](\d{1,2})$/.exec(rawPeriod);
    if (fullMatch) {
      dateKey = `${fullMatch[1]}-${fullMatch[2].padStart(2, "0")}-${fullMatch[3].padStart(2, "0")}`;
    } else if (shortMatch) {
      const m = Number(shortMatch[1]);
      const d = Number(shortMatch[2]);
      const y = m > exportMonth ? exportYear - 1 : exportYear;
      dateKey = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
    if (!dateKey) continue;
    exactDailyDates.add(dateKey);
    dailyMap.set(dateKey, {
      words_read: Math.max(0, Math.round(r.reading_val || 0)),
      listen_minutes: Math.max(0, Math.round((r.listening_val || 0) * 60)),
      lexemes_graduated: Math.max(0, Math.round(r.knownWords_val || 0)),
    });
  }

  for (const r of langData.monthly_rows || []) {
    const ymMatch = /^(\d{4})[-/](\d{1,2})/.exec(String(r.period || "").trim());
    if (!ymMatch) continue;
    const y = Number(ymMatch[1]);
    const m = Number(ymMatch[2]);
    if (!y || m < 1 || m > 12) continue;
    const daysInMonth = new Date(y, m, 0).getDate();
    const maxDay =
      y === exportYear && m === exportMonth ? Math.min(daysInMonth, exportDay) : daysInMonth;

    const uncoveredKeys: string[] = [];
    let coveredRead = 0;
    let coveredListenMin = 0;
    let coveredKnown = 0;

    for (let day = 1; day <= maxDay; day++) {
      const key = `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      if (exactDailyDates.has(key)) {
        const ex = dailyMap.get(key);
        if (ex) {
          coveredRead += ex.words_read;
          coveredListenMin += ex.listen_minutes;
          coveredKnown += ex.lexemes_graduated;
        }
      } else {
        uncoveredKeys.push(key);
      }
    }

    if (uncoveredKeys.length === 0) continue;

    const remRead = Math.max(0, Math.round(r.reading_val || 0) - coveredRead);
    const remListenMin = Math.max(0, Math.round((r.listening_val || 0) * 60) - coveredListenMin);
    const remKnown = Math.max(0, Math.round(r.knownWords_val || 0) - coveredKnown);
    if (remRead === 0 && remListenMin === 0 && remKnown === 0) continue;

    const n = uncoveredKeys.length;
    const readArr = distributeExactInt(remRead, n);
    const listenArr = distributeExactInt(remListenMin, n);
    const knownArr = distributeExactInt(remKnown, n);

    for (let i = 0; i < n; i++) {
      const key = uncoveredKeys[i];
      dailyMap.set(key, {
        words_read: readArr[i],
        listen_minutes: listenArr[i],
        lexemes_graduated: knownArr[i],
      });
    }
  }

  return Array.from(dailyMap.entries())
    .filter(([, v]) => v.words_read > 0 || v.listen_minutes > 0 || v.lexemes_graduated > 0)
    .map(([stat_date, v]) => ({
      user_id: userId,
      lang,
      stat_date,
      words_read: v.words_read,
      listen_minutes: v.listen_minutes,
      lexemes_graduated: v.lexemes_graduated,
    }));
}

export async function GET(req: NextRequest) {
  if (!isAuthorizedAgent(req)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const db = getServiceClient();
  if (!db) {
    return NextResponse.json({ error: "MISSING_SERVICE_ROLE_KEY" }, { status: 503 });
  }

  const email = req.nextUrl.searchParams.get("email");
  const lang = (req.nextUrl.searchParams.get("lang") || "en").trim();
  const view = (req.nextUrl.searchParams.get("view") || "").trim().toLowerCase();
  const user = await resolveUserId(db, email);
  if (!user) {
    return NextResponse.json({ error: "USER_NOT_FOUND" }, { status: 404 });
  }

  if (view === "vocab") {
    const rawLimit = Number(req.nextUrl.searchParams.get("limit") || 300);
    const limit = Math.max(1, Math.min(2000, Number.isFinite(rawLimit) ? Math.floor(rawLimit) : 300));
    const rawStatuses = (req.nextUrl.searchParams.get("statuses") || "1,2,3,4")
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 5);
    const targetStatuses = rawStatuses.length > 0 ? Array.from(new Set(rawStatuses)) : [1, 2, 3, 4];

    const countByStatus = async (status: number, phraseOnly?: boolean, wordOnly?: boolean) => {
      let q = db
        .from("user_vocab")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("language_code", lang)
        .eq("status", status);
      if (phraseOnly) q = q.eq("is_phrase", true);
      if (wordOnly) q = q.eq("is_phrase", false);
      const res = await q;
      return res.count ?? 0;
    };

    const [s1, s2, s3, s4, s5Words, s5Phrases, phrasesLearningRes] = await Promise.all([
      countByStatus(1),
      countByStatus(2),
      countByStatus(3),
      countByStatus(4),
      countByStatus(5, false, true),
      countByStatus(5, true, false),
      db
        .from("user_vocab")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("language_code", lang)
        .in("status", [1, 2, 3, 4])
        .eq("is_phrase", true),
    ]);

    const learningItems: {
      term: string;
      normalized_term: string;
      status: number;
      is_phrase: boolean;
      meaning: string;
      updated_at: string | null;
    }[] = [];

    const pageSize = 1000;
    for (let offset = 0; offset < limit; offset += pageSize) {
      const end = Math.min(limit - 1, offset + pageSize - 1);
      const { data: batch } = await db
        .from("user_vocab")
        .select("term,normalized_term,status,is_phrase,meaning,updated_at")
        .eq("user_id", user.id)
        .eq("language_code", lang)
        .in("status", targetStatuses)
        .order("updated_at", { ascending: false })
        .range(offset, end);
      if (!batch || batch.length === 0) break;
      for (const r of batch) {
        learningItems.push({
          term: String(r.term || ""),
          normalized_term: String(r.normalized_term || ""),
          status: Number(r.status || 1),
          is_phrase: Boolean(r.is_phrase),
          meaning: String(r.meaning || ""),
          updated_at: r.updated_at ? String(r.updated_at) : null,
        });
      }
      if (batch.length < end - offset + 1) break;
    }

    const courseMap = new Map<
      string,
      { slug: string; sample_title: string; chapters: number; total_words: number; latest_at: string | null }
    >();
    const standaloneLessons: { title: string; word_count: number; created_at: string | null }[] = [];

    for (let offset = 0; offset < 2000; offset += 1000) {
      const { data: lessonRows } = await db
        .from("lessons")
        .select("title,source_url,word_count,created_at")
        .eq("user_id", user.id)
        .eq("language_code", lang)
        .order("created_at", { ascending: false })
        .range(offset, offset + 999);
      if (!lessonRows || lessonRows.length === 0) break;
      for (const row of lessonRows) {
        const src = String(row.source_url || "");
        const title = String(row.title || "").trim();
        const wc = Number(row.word_count) || 0;
        const createdAt = row.created_at ? String(row.created_at) : null;
        const m = /^lingflow:\/\/course\/([^/?#]+)/i.exec(src);
        if (m?.[1]) {
          const slug = decodeURIComponent(m[1]);
          const prev = courseMap.get(slug);
          if (prev) {
            prev.chapters += 1;
            prev.total_words += wc;
          } else {
            courseMap.set(slug, {
              slug,
              sample_title: title,
              chapters: 1,
              total_words: wc,
              latest_at: createdAt,
            });
          }
        } else if (standaloneLessons.length < 100 && title) {
          standaloneLessons.push({ title, word_count: wc, created_at: createdAt });
        }
      }
      if (lessonRows.length < 1000) break;
    }

    const importedCourses = Array.from(courseMap.values()).sort((a, b) =>
      String(b.latest_at || "").localeCompare(String(a.latest_at || ""))
    );

    return NextResponse.json({
      ok: true,
      view: "vocab",
      user,
      lang,
      by_status: {
        status_1: s1,
        status_2: s2,
        status_3: s3,
        status_4: s4,
        learning_total: s1 + s2 + s3 + s4,
        learning_phrases: phrasesLearningRes.count ?? 0,
        known_words: s5Words,
        known_phrases: s5Phrases,
        total: s1 + s2 + s3 + s4 + s5Words + s5Phrases,
      },
      queried_statuses: targetStatuses,
      learning_items_count: learningItems.length,
      learning_items: learningItems,
      imported_courses_count: importedCourses.length,
      imported_courses: importedCourses,
      standalone_lessons: standaloneLessons,
    });
  }

  const [statsRes, vocabTotalRes, knownRes] = await Promise.all([
    db
      .from("user_daily_stats")
      .select("stat_date,words_read,listen_minutes,lexemes_graduated")
      .eq("user_id", user.id)
      .eq("lang", lang)
      .order("stat_date", { ascending: true })
      .range(0, 1999),
    db
      .from("user_vocab")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("language_code", lang),
    db
      .from("user_vocab")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("language_code", lang)
      .eq("status", 5)
      .eq("is_phrase", false),
  ]);

  const rows = statsRes.data || [];
  let wordsRead = 0;
  let listenMinutes = 0;
  let lexemesGraduated = 0;
  for (const r of rows) {
    wordsRead += Number(r.words_read) || 0;
    listenMinutes += Number(r.listen_minutes) || 0;
    lexemesGraduated += Number(r.lexemes_graduated) || 0;
  }

  return NextResponse.json({
    ok: true,
    user,
    lang,
    daily_stats: {
      days: rows.length,
      earliest_date: rows[0]?.stat_date || null,
      latest_date: rows[rows.length - 1]?.stat_date || null,
      words_read: wordsRead,
      listen_minutes: listenMinutes,
      lexemes_graduated: lexemesGraduated,
    },
    vocab: {
      total: vocabTotalRes.count ?? 0,
      known_words: knownRes.count ?? 0,
    },
  });
}

export async function POST(req: NextRequest) {
  if (!isAuthorizedAgent(req)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const db = getServiceClient();
  if (!db) {
    return NextResponse.json({ error: "MISSING_SERVICE_ROLE_KEY" }, { status: 503 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const action = String(body.action || "").trim();
  const user = await resolveUserId(db, typeof body.email === "string" ? body.email : null);
  if (!user) {
    return NextResponse.json({ error: "USER_NOT_FOUND" }, { status: 404 });
  }

  if (action === "import_lingq_history") {
    const exportedAt = typeof body.exported_at === "string" ? body.exported_at : undefined;
    const languages = (body.languages || {}) as Record<string, RawLingqLangPayload>;
    const summary: Record<string, { rows: number; earliest: string | null; latest: string | null }> = {};

    for (const [lang, langData] of Object.entries(languages)) {
      const candidateRows = buildDailyUpsertsFromLingq(user.id, lang, langData || {}, exportedAt);
      if (candidateRows.length === 0) continue;

      // Preserve any higher existing Lektio values per date
      const { data: existingData } = await db
        .from("user_daily_stats")
        .select("stat_date,words_read,listen_minutes,lexemes_graduated")
        .eq("user_id", user.id)
        .eq("lang", lang)
        .range(0, 1999);

      const existingMap = new Map<
        string,
        { words_read: number; listen_minutes: number; lexemes_graduated: number }
      >();
      for (const ex of existingData || []) {
        existingMap.set(String(ex.stat_date).slice(0, 10), {
          words_read: Number(ex.words_read) || 0,
          listen_minutes: Number(ex.listen_minutes) || 0,
          lexemes_graduated: Number(ex.lexemes_graduated) || 0,
        });
      }

      const mergedRows = candidateRows.map((row) => {
        const prev = existingMap.get(row.stat_date);
        return {
          ...row,
          words_read: Math.max(prev?.words_read ?? 0, row.words_read),
          listen_minutes: Math.max(prev?.listen_minutes ?? 0, row.listen_minutes),
          lexemes_graduated: Math.max(prev?.lexemes_graduated ?? 0, row.lexemes_graduated),
        };
      });

      const CHUNK = 200;
      for (let i = 0; i < mergedRows.length; i += CHUNK) {
        const batch = mergedRows.slice(i, i + CHUNK);
        const { error } = await db
          .from("user_daily_stats")
          .upsert(batch, { onConflict: "user_id,lang,stat_date" });
        if (error) {
          return NextResponse.json(
            { error: "UPSERT_FAILED", lang, detail: error.message },
            { status: 500 }
          );
        }
      }

      const sortedDates = mergedRows.map((r) => r.stat_date).sort();
      summary[lang] = {
        rows: mergedRows.length,
        earliest: sortedDates[0] || null,
        latest: sortedDates[sortedDates.length - 1] || null,
      };
    }

    // Also persist lifetime LingQ archives & coin baselines into user_profiles.preferences_json
    const archivesToSave: Record<string, ReturnType<typeof buildLingqArchiveFromPayload>> = {};
    for (const [lang, langData] of Object.entries(languages)) {
      const arch = buildLingqArchiveFromPayload(lang, langData || {}, exportedAt);
      if (arch) archivesToSave[lang] = arch;
    }
    if (Object.keys(archivesToSave).length > 0) {
      const { data: prof } = await db
        .from("user_profiles")
        .select("preferences_json")
        .eq("id", user.id)
        .maybeSingle();
      const prevPrefs =
        prof?.preferences_json && typeof prof.preferences_json === "object"
          ? (prof.preferences_json as Record<string, unknown>)
          : {};
      const prevArchives =
        prevPrefs.lingq_archives && typeof prevPrefs.lingq_archives === "object"
          ? (prevPrefs.lingq_archives as Record<string, unknown>)
          : {};
      await db
        .from("user_profiles")
        .update({
          preferences_json: {
            ...prevPrefs,
            lingq_archives: { ...prevArchives, ...archivesToSave },
          },
          updated_at: new Date().toISOString(),
        })
        .eq("id", user.id);
    }

    return NextResponse.json({
      ok: true,
      action,
      user,
      summary,
      archives_saved: Object.keys(archivesToSave),
    });
  }

  if (action === "record_daily_stat") {
    const lang = String(body.lang || "en").trim();
    const statDate = String(body.stat_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(statDate)) {
      return NextResponse.json({ error: "INVALID_DATE" }, { status: 400 });
    }
    const { data: prev } = await db
      .from("user_daily_stats")
      .select("words_read,listen_minutes,lexemes_graduated")
      .eq("user_id", user.id)
      .eq("lang", lang)
      .eq("stat_date", statDate)
      .maybeSingle();

    const mode = body.mode === "set" ? "set" : "add";
    const row = {
      user_id: user.id,
      lang,
      stat_date: statDate,
      words_read:
        mode === "set"
          ? Math.max(0, Math.round(Number(body.words_read) || 0))
          : Math.max(0, (Number(prev?.words_read) || 0) + Math.round(Number(body.words_read) || 0)),
      listen_minutes:
        mode === "set"
          ? Math.max(0, Math.round(Number(body.listen_minutes) || 0))
          : Math.max(
              0,
              (Number(prev?.listen_minutes) || 0) + Math.round(Number(body.listen_minutes) || 0)
            ),
      lexemes_graduated:
        mode === "set"
          ? Math.max(0, Math.round(Number(body.lexemes_graduated) || 0))
          : Math.max(
              0,
              (Number(prev?.lexemes_graduated) || 0) +
                Math.round(Number(body.lexemes_graduated) || 0)
            ),
    };

    const { error } = await db
      .from("user_daily_stats")
      .upsert(row, { onConflict: "user_id,lang,stat_date" });
    if (error) {
      return NextResponse.json({ error: "UPSERT_FAILED", detail: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, action, user, row });
  }

  if (action === "upsert_vocab") {
    const lang = String(body.lang || "en").trim();
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      return NextResponse.json({ error: "EMPTY_ITEMS" }, { status: 400 });
    }
    const nowIso = new Date().toISOString();
    const rows = items
      .map((raw) => {
        const it = raw as Record<string, unknown>;
        const term = String(it.term || "").trim();
        if (!term) return null;
        const norm = String(it.normalized_term || term)
          .trim()
          .toLowerCase();
        return {
          user_id: user.id,
          language_code: lang,
          term,
          normalized_term: norm,
          is_phrase: Boolean(it.is_phrase) || norm.includes(" "),
          status: Number(it.status ?? 1),
          meaning: String(it.meaning || "").trim(),
          phonetic: String(it.phonetic || "").trim(),
          context_sentence: String(it.context_sentence || "").trim(),
          updated_at: nowIso,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    const CHUNK = 200;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const { error } = await db
        .from("user_vocab")
        .upsert(rows.slice(i, i + CHUNK), {
          onConflict: "user_id,language_code,normalized_term",
        });
      if (error) {
        return NextResponse.json({ error: "UPSERT_FAILED", detail: error.message }, { status: 500 });
      }
    }
    return NextResponse.json({ ok: true, action, user, lang, upserted: rows.length });
  }

  return NextResponse.json(
    {
      error: "UNKNOWN_ACTION",
      supported_actions: ["import_lingq_history", "record_daily_stat", "upsert_vocab"],
    },
    { status: 400 }
  );
}
