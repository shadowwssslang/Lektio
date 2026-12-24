#!/usr/bin/env node
/**
 * Sync merged multi-account LingQ history (lingq_history_merged_all.json)
 * directly into Supabase `public.user_daily_stats` for the target Lektio account.
 *
 * Preserves any higher existing Lektio daily stats via Math.max per field.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");
const DEFAULT_HISTORY_PATH =
  "C:\\Users\\Lenovo\\Documents\\AI_协同共享\\LingQ_英语词库\\lingq_history_merged_all.json";

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  const raw = fs.readFileSync(envPath, "utf8").replace(/^\uFEFF/, "");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

function distributeExactInt(total, count) {
  if (count <= 0) return [];
  const clean = Math.max(0, Math.round(total));
  const base = Math.floor(clean / count);
  const rem = clean - base * count;
  const out = new Array(count).fill(base);
  for (let i = 0; i < rem; i++) {
    out[count - 1 - i] += 1;
  }
  return out;
}

function buildRowsForLang(userId, lang, langData, exportedAt) {
  const exportDateStr = String(exportedAt || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const exportMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(exportDateStr);
  const now = new Date();
  const exportYear = exportMatch ? Number(exportMatch[1]) : now.getFullYear();
  const exportMonth = exportMatch ? Number(exportMatch[2]) : now.getMonth() + 1;
  const exportDay = exportMatch ? Number(exportMatch[3]) : now.getDate();

  const dailyMap = new Map();
  const exactDailyDates = new Set();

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

    const uncoveredKeys = [];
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
      dailyMap.set(uncoveredKeys[i], {
        words_read: readArr[i],
        listen_minutes: listenArr[i],
        lexemes_graduated: knownArr[i],
      });
    }
  }

  return Array.from(dailyMap.entries())
    .filter(([, v]) => v.words_read > 0 || v.listen_minutes > 0 || v.lexemes_graduated > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([stat_date, v]) => ({
      user_id: userId,
      lang,
      stat_date,
      words_read: v.words_read,
      listen_minutes: v.listen_minutes,
      lexemes_graduated: v.lexemes_graduated,
    }));
}

async function findUserByEmail(supabase, targetEmail) {
  let page = 1;
  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Failed to list auth users: ${error.message}`);
    const users = data?.users ?? [];
    const match = users.find((u) => String(u.email ?? "").toLowerCase() === targetEmail);
    if (match) return match;
    if (users.length < 200) return null;
    page += 1;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const remoteIdx = args.indexOf("--remote");
  const remoteUrl = remoteIdx !== -1 && args[remoteIdx + 1] ? args[remoteIdx + 1] : null;
  const positional = args.filter((a, idx) => a !== "--remote" && idx !== remoteIdx + 1);
  const filePath = positional[0] || DEFAULT_HISTORY_PATH;

  const env = {
    ...loadEnvFile("C:\\Users\\Lenovo\\Desktop\\Lektio_VPS_Backup\\.env"),
    ...loadEnvFile("C:\\Users\\Lenovo\\Desktop\\Lektio_VPS_Backup\\.env.local"),
    ...loadEnvFile(path.join(REPO_ROOT, ".env")),
    ...loadEnvFile(path.join(REPO_ROOT, ".env.local")),
    ...process.env,
  };
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const agentToken = env.LEKTIO_AGENT_TOKEN || serviceKey;
  const targetEmail = (env.ADMIN_EMAIL || "jorycealian@gmail.com").trim().toLowerCase();

  if (!fs.existsSync(filePath)) {
    throw new Error(`History JSON not found: ${filePath}`);
  }

  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));

  if (remoteUrl) {
    if (!agentToken) {
      throw new Error("Missing LEKTIO_AGENT_TOKEN or SUPABASE_SERVICE_ROLE_KEY for --remote");
    }
    const resp = await fetch(remoteUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${agentToken}`,
      },
      body: JSON.stringify({
        action: "import_lingq_history",
        email: targetEmail,
        exported_at: raw.exported_at,
        languages: raw.languages || {},
      }),
    });
    const out = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(`Remote agent API failed (${resp.status}): ${JSON.stringify(out)}`);
    }
    console.log("Remote /api/agent sync succeeded:", JSON.stringify(out.summary || out, null, 2));
    return;
  }

  if (!supabaseUrl || !serviceKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in local env files");
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const user = await findUserByEmail(supabase, targetEmail);
  if (!user) {
    throw new Error(`Target user not found in Supabase auth: ${targetEmail}`);
  }

  const languages = raw.languages || {};

  console.log(`Target account: ${user.email} (${user.id})`);
  for (const [lang, langData] of Object.entries(languages)) {
    const candidates = buildRowsForLang(user.id, lang, langData || {}, raw.exported_at);
    if (candidates.length === 0) continue;

    const { data: existingData, error: readErr } = await supabase
      .from("user_daily_stats")
      .select("stat_date,words_read,listen_minutes,lexemes_graduated")
      .eq("user_id", user.id)
      .eq("lang", lang)
      .range(0, 1999);
    if (readErr) throw new Error(`Read existing ${lang} failed: ${readErr.message}`);

    const existingMap = new Map();
    for (const ex of existingData || []) {
      existingMap.set(String(ex.stat_date).slice(0, 10), {
        words_read: Number(ex.words_read) || 0,
        listen_minutes: Number(ex.listen_minutes) || 0,
        lexemes_graduated: Number(ex.lexemes_graduated) || 0,
      });
    }

    const mergedRows = candidates.map((row) => {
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
      const { error } = await supabase
        .from("user_daily_stats")
        .upsert(mergedRows.slice(i, i + CHUNK), { onConflict: "user_id,lang,stat_date" });
      if (error) throw new Error(`Upsert ${lang} failed at ${i}: ${error.message}`);
    }

    const sumRead = mergedRows.reduce((s, r) => s + r.words_read, 0);
    const sumListenMin = mergedRows.reduce((s, r) => s + r.listen_minutes, 0);
    const sumKnown = mergedRows.reduce((s, r) => s + r.lexemes_graduated, 0);
    console.log(
      `  [${lang}] upserted ${mergedRows.length} days (${mergedRows[0].stat_date} -> ${mergedRows[mergedRows.length - 1].stat_date}) | read=${sumRead.toLocaleString()} | listen=${(sumListenMin / 60).toFixed(1)}h | known=+${sumKnown.toLocaleString()}`
    );
  }

  // Also persist full lifetime LingQ archives & coin baselines into user_profiles.preferences_json
  const archivesToSave = {};
  for (const [lang, langData] of Object.entries(languages)) {
    const s = langData?.summary_all;
    if (!s) continue;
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

    archivesToSave[lang] = {
      langCode: lang,
      exportedAt: raw.exported_at || new Date().toISOString().slice(0, 10),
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

  if (Object.keys(archivesToSave).length > 0) {
    const { data: prof, error: profReadErr } = await supabase
      .from("user_profiles")
      .select("preferences_json")
      .eq("id", user.id)
      .maybeSingle();
    if (profReadErr) {
      throw new Error(`Read user_profiles failed: ${profReadErr.message}`);
    }
    const prevPrefs =
      prof?.preferences_json && typeof prof.preferences_json === "object"
        ? prof.preferences_json
        : {};
    const prevArchives =
      prevPrefs.lingq_archives && typeof prevPrefs.lingq_archives === "object"
        ? prevPrefs.lingq_archives
        : {};
    const { error: profUpdErr } = await supabase
      .from("user_profiles")
      .update({
        preferences_json: {
          ...prevPrefs,
          lingq_archives: { ...prevArchives, ...archivesToSave },
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id);
    if (profUpdErr) {
      throw new Error(`Update user_profiles.preferences_json failed: ${profUpdErr.message}`);
    }
    console.log(
      `  [archives] synced ${Object.keys(archivesToSave).join(", ")} lifetime archives + coin baselines to user_profiles.preferences_json`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
