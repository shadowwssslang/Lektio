import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { isEffectivePaidPlan } from "@/lib/plan";
import { rateLimit } from "@/lib/supabase/server";

const PROTOCOL_VERSION = "2024-11-05";
const SERVER_INFO = { name: "lektio-personal-mcp", version: "1.0.0" };

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Mcp-Session-Id",
  "Access-Control-Max-Age": "86400",
};

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function sha256Hex(raw: string): string {
  return crypto.createHash("sha256").update(raw, "utf8").digest("hex");
}

function jsonWithCors(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: CORS_HEADERS });
}

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

function rpcOk(id: string | number | null | undefined, result: unknown) {
  return {
    jsonrpc: "2.0",
    id: id ?? null,
    result,
  };
}

function rpcError(
  id: string | number | null | undefined,
  code: number,
  message: string
) {
  return {
    jsonrpc: "2.0",
    id: id ?? null,
    error: { code, message },
  };
}

const TOOL_DEFINITIONS = [
  {
    name: "get_learning_overview",
    description:
      "Read-only overview of the authenticated user's reading/listening proficiency ratings, confidence, total settled words, concrete blindspots, rating history trend, and LingQ archive summaries.",
    inputSchema: {
      type: "object",
      properties: {
        lang: {
          type: "string",
          description: "Optional language code filter (e.g. 'en', 'es', 'ja', 'de').",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_vocab_summary",
    description:
      "Read-only vocabulary counts by status (-1 ignored, 1-4 learning, 5 known, split by word vs phrase) and paginated vocabulary entries for the authenticated user.",
    inputSchema: {
      type: "object",
      properties: {
        lang: {
          type: "string",
          description: "Optional language code filter (default 'en').",
        },
        statuses: {
          type: "array",
          items: { type: "integer" },
          description: "Optional status list from -1, 1, 2, 3, 4, 5 (default [1, 2, 3, 4]).",
        },
        limit: {
          type: "integer",
          description: "Items per page (default 50, max 200).",
        },
        offset: {
          type: "integer",
          description: "Pagination offset (default 0).",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_activity_history",
    description:
      "Read-only daily study statistics (words read, listening minutes, words graduated) and interval totals for the authenticated user.",
    inputSchema: {
      type: "object",
      properties: {
        lang: {
          type: "string",
          description: "Optional language code filter (e.g. 'en').",
        },
        days: {
          type: "integer",
          description: "Number of recent days to include (default 30, max 365).",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_reading_library",
    description:
      "Read-only list of imported courses/book groups and recent standalone lessons for the authenticated user.",
    inputSchema: {
      type: "object",
      properties: {
        lang: {
          type: "string",
          description: "Optional language code filter (e.g. 'en').",
        },
        limit: {
          type: "integer",
          description: "Max standalone lessons to return (default 30, max 100).",
        },
      },
      additionalProperties: false,
    },
  },
] as const;

type ServiceDb = NonNullable<ReturnType<typeof getServiceClient>>;

function cleanLang(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.length > 16 || !/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/i.test(trimmed)) {
    return null;
  }
  return trimmed;
}

async function handleGetLearningOverview(
  db: ServiceDb,
  userId: string,
  args: Record<string, unknown>
) {
  const lang = cleanLang(args.lang);
  let profQuery = db
    .from("user_proficiency")
    .select(
      "language_code,reading_rating,listening_rating,reading_confidence,listening_confidence,total_settled_words,content_age_mode,flow_mode,concrete_blindspots,history,last_active_at,updated_at"
    )
    .eq("user_id", userId);
  if (lang) {
    profQuery = profQuery.eq("language_code", lang);
  }

  const [profRes, profileRes] = await Promise.all([
    profQuery,
    db
      .from("user_profiles")
      .select("active_target_lang,target_languages,preferences_json")
      .eq("id", userId)
      .maybeSingle(),
  ]);

  if (profRes.error) {
    throw new Error(profRes.error.message || "failed_to_load_proficiency");
  }
  if (profileRes.error) {
    throw new Error(profileRes.error.message || "failed_to_load_profile");
  }

  const prefs =
    profileRes.data?.preferences_json &&
    typeof profileRes.data.preferences_json === "object"
      ? (profileRes.data.preferences_json as Record<string, unknown>)
      : {};
  const rawArchives =
    prefs.lingq_archives && typeof prefs.lingq_archives === "object"
      ? (prefs.lingq_archives as Record<string, unknown>)
      : null;
  const lingqArchives =
    lang && rawArchives
      ? { [lang]: rawArchives[lang] ?? null }
      : rawArchives;

  return {
    active_target_lang: profileRes.data?.active_target_lang ?? null,
    target_languages: Array.isArray(profileRes.data?.target_languages)
      ? profileRes.data.target_languages
      : [],
    filtered_lang: lang,
    proficiency: (profRes.data ?? []).map((row) => ({
      language_code: String(row.language_code || ""),
      reading_rating: Number(row.reading_rating ?? 0),
      listening_rating: Number(row.listening_rating ?? 0),
      reading_confidence: Number(row.reading_confidence ?? 0),
      listening_confidence: Number(row.listening_confidence ?? 0),
      total_settled_words: Number(row.total_settled_words ?? 0),
      content_age_mode: row.content_age_mode === "youth" ? "youth" : "adult",
      flow_mode: Boolean(row.flow_mode),
      concrete_blindspots: Array.isArray(row.concrete_blindspots)
        ? row.concrete_blindspots
        : [],
      history: Array.isArray(row.history) ? row.history : [],
      last_active_at: row.last_active_at ? String(row.last_active_at) : null,
      updated_at: row.updated_at ? String(row.updated_at) : null,
    })),
    lingq_archives: lingqArchives,
  };
}

async function handleGetVocabSummary(
  db: ServiceDb,
  userId: string,
  args: Record<string, unknown>
) {
  const lang = cleanLang(args.lang) ?? "en";
  const rawStatuses = Array.isArray(args.statuses)
    ? args.statuses
        .map((s) => Number(s))
        .filter((n) => Number.isInteger(n) && (n === -1 || (n >= 1 && n <= 5)))
    : [1, 2, 3, 4];
  const statuses =
    rawStatuses.length > 0 ? Array.from(new Set(rawStatuses)) : [1, 2, 3, 4];

  const rawLimit = Number(args.limit ?? 50);
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(200, Math.floor(rawLimit)))
    : 50;
  const rawOffset = Number(args.offset ?? 0);
  const offset = Number.isFinite(rawOffset)
    ? Math.max(0, Math.floor(rawOffset))
    : 0;

  const countStatus = async (status: number, isPhrase?: boolean) => {
    let q = db
      .from("user_vocab")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("language_code", lang)
      .eq("status", status);
    if (typeof isPhrase === "boolean") {
      q = q.eq("is_phrase", isPhrase);
    }
    const res = await q;
    return res.count ?? 0;
  };

  const [
    ignoredWords,
    ignoredPhrases,
    s1Words,
    s1Phrases,
    s2Words,
    s2Phrases,
    s3Words,
    s3Phrases,
    s4Words,
    s4Phrases,
    s5Words,
    s5Phrases,
    itemsRes,
  ] = await Promise.all([
    countStatus(-1, false),
    countStatus(-1, true),
    countStatus(1, false),
    countStatus(1, true),
    countStatus(2, false),
    countStatus(2, true),
    countStatus(3, false),
    countStatus(3, true),
    countStatus(4, false),
    countStatus(4, true),
    countStatus(5, false),
    countStatus(5, true),
    db
      .from("user_vocab")
      .select("term,status,is_phrase,meaning,updated_at")
      .eq("user_id", userId)
      .eq("language_code", lang)
      .in("status", statuses)
      .order("updated_at", { ascending: false })
      .range(offset, offset + limit - 1),
  ]);

  if (itemsRes.error) {
    throw new Error(itemsRes.error.message || "failed_to_load_vocab");
  }

  return {
    lang,
    counts: {
      ignored: { words: ignoredWords, phrases: ignoredPhrases, total: ignoredWords + ignoredPhrases },
      status_1: { words: s1Words, phrases: s1Phrases, total: s1Words + s1Phrases },
      status_2: { words: s2Words, phrases: s2Phrases, total: s2Words + s2Phrases },
      status_3: { words: s3Words, phrases: s3Phrases, total: s3Words + s3Phrases },
      status_4: { words: s4Words, phrases: s4Phrases, total: s4Words + s4Phrases },
      known: { words: s5Words, phrases: s5Phrases, total: s5Words + s5Phrases },
      learning_total:
        s1Words +
        s1Phrases +
        s2Words +
        s2Phrases +
        s3Words +
        s3Phrases +
        s4Words +
        s4Phrases,
      tracked_total:
        ignoredWords +
        ignoredPhrases +
        s1Words +
        s1Phrases +
        s2Words +
        s2Phrases +
        s3Words +
        s3Phrases +
        s4Words +
        s4Phrases +
        s5Words +
        s5Phrases,
    },
    queried_statuses: statuses,
    limit,
    offset,
    items: (itemsRes.data ?? []).map((r) => ({
      term: String(r.term || ""),
      status: Number(r.status ?? 0),
      is_phrase: Boolean(r.is_phrase),
      meaning: String(r.meaning || ""),
      updated_at: r.updated_at ? String(r.updated_at) : null,
    })),
  };
}

async function handleGetActivityHistory(
  db: ServiceDb,
  userId: string,
  args: Record<string, unknown>
) {
  const lang = cleanLang(args.lang);
  const rawDays = Number(args.days ?? 30);
  const days = Number.isFinite(rawDays)
    ? Math.max(1, Math.min(365, Math.floor(rawDays)))
    : 30;

  const since = new Date();
  since.setUTCDate(since.getUTCDate() - (days - 1));
  const sinceStr = since.toISOString().slice(0, 10);

  let query = db
    .from("user_daily_stats")
    .select("lang,stat_date,words_read,listen_minutes,lexemes_graduated")
    .eq("user_id", userId)
    .gte("stat_date", sinceStr)
    .order("stat_date", { ascending: true })
    .range(0, 1999);

  if (lang) {
    query = query.eq("lang", lang);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(error.message || "failed_to_load_activity");
  }

  let wordsReadTotal = 0;
  let listenMinutesTotal = 0;
  let lexemesGraduatedTotal = 0;

  const rows = (data ?? []).map((r) => {
    const wordsRead = Number(r.words_read) || 0;
    const listenMinutes = Number(r.listen_minutes) || 0;
    const lexemesGraduated = Number(r.lexemes_graduated) || 0;
    wordsReadTotal += wordsRead;
    listenMinutesTotal += listenMinutes;
    lexemesGraduatedTotal += lexemesGraduated;
    return {
      lang: String(r.lang || ""),
      stat_date: String(r.stat_date || ""),
      words_read: wordsRead,
      listen_minutes: listenMinutes,
      lexemes_graduated: lexemesGraduated,
    };
  });

  return {
    filtered_lang: lang,
    days,
    since_date: sinceStr,
    totals: {
      words_read: wordsReadTotal,
      listen_minutes: listenMinutesTotal,
      lexemes_graduated: lexemesGraduatedTotal,
      active_days: new Set(rows.map((r) => r.stat_date)).size,
    },
    daily: rows,
  };
}

async function handleGetReadingLibrary(
  db: ServiceDb,
  userId: string,
  args: Record<string, unknown>
) {
  const lang = cleanLang(args.lang);
  const rawLimit = Number(args.limit ?? 30);
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(100, Math.floor(rawLimit)))
    : 30;

  const courseMap = new Map<
    string,
    {
      slug: string;
      language_code: string;
      sample_title: string;
      chapters: number;
      total_words: number;
      latest_at: string | null;
    }
  >();
  const standaloneLessons: Array<{
    title: string;
    language_code: string;
    word_count: number;
    created_at: string | null;
  }> = [];

  for (let offset = 0; offset < 2000; offset += 1000) {
    let q = db
      .from("lessons")
      .select("language_code,title,source_url,word_count,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .range(offset, offset + 999);
    if (lang) {
      q = q.eq("language_code", lang);
    }

    const { data, error } = await q;
    if (error) {
      throw new Error(error.message || "failed_to_load_library");
    }
    if (!data || data.length === 0) break;

    for (const row of data) {
      const rowLang = String(row.language_code || "");
      const src = String(row.source_url || "");
      const title = String(row.title || "").trim();
      const wordCount = Number(row.word_count) || 0;
      const createdAt = row.created_at ? String(row.created_at) : null;
      const match = /^lingflow:\/\/course\/([^/?#]+)/i.exec(src);
      if (match?.[1]) {
        const slug = decodeURIComponent(match[1]);
        const key = `${rowLang}::${slug}`;
        const prev = courseMap.get(key);
        if (prev) {
          prev.chapters += 1;
          prev.total_words += wordCount;
        } else {
          courseMap.set(key, {
            slug,
            language_code: rowLang,
            sample_title: title,
            chapters: 1,
            total_words: wordCount,
            latest_at: createdAt,
          });
        }
      } else if (standaloneLessons.length < limit && title) {
        standaloneLessons.push({
          title,
          language_code: rowLang,
          word_count: wordCount,
          created_at: createdAt,
        });
      }
    }

    if (data.length < 1000) break;
  }

  const courses = Array.from(courseMap.values()).sort((a, b) =>
    String(b.latest_at || "").localeCompare(String(a.latest_at || ""))
  );

  return {
    filtered_lang: lang,
    courses_count: courses.length,
    courses,
    standalone_lessons_count: standaloneLessons.length,
    standalone_lessons: standaloneLessons,
  };
}

const ADMIN_TARGET_PROPERTIES = {
  target_user_id: {
    type: "string",
    description:
      "Admin only: optional target user UUID. Omit to query your own account.",
  },
  target_email: {
    type: "string",
    description:
      "Admin only: optional target user email. Omit to query your own account.",
  },
};

const ADMIN_LIST_USERS_TOOL = {
  name: "admin_list_users",
  description:
    "Admin only, read-only: list Lektio users with pagination and optional email/display_name search.",
  inputSchema: {
    type: "object",
    properties: {
      limit: {
        type: "integer",
        description: "Users per page (default 30, max 100).",
      },
      offset: {
        type: "integer",
        description: "Pagination offset (default 0).",
      },
      search: {
        type: "string",
        description: "Optional substring search against email or display_name.",
      },
    },
    additionalProperties: false,
  },
};

function getToolsForRole(isAdmin: boolean) {
  if (!isAdmin) return TOOL_DEFINITIONS;
  const extended = TOOL_DEFINITIONS.map((tool) => ({
    ...tool,
    inputSchema: {
      ...tool.inputSchema,
      properties: {
        ...tool.inputSchema.properties,
        ...ADMIN_TARGET_PROPERTIES,
      },
    },
  }));
  return [...extended, ADMIN_LIST_USERS_TOOL];
}

async function resolveAdminTargetUserId(
  db: ServiceDb,
  callerUserId: string,
  args: Record<string, unknown>
): Promise<{ userId: string; error?: string }> {
  const targetUserId =
    typeof args.target_user_id === "string" ? args.target_user_id.trim() : "";
  if (targetUserId) {
    return { userId: targetUserId };
  }
  const targetEmail =
    typeof args.target_email === "string" ? args.target_email.trim().toLowerCase() : "";
  if (!targetEmail) {
    return { userId: callerUserId };
  }

  const { data: profileMatch } = await db
    .from("user_profiles")
    .select("id")
    .ilike("email", targetEmail)
    .maybeSingle();
  if (profileMatch?.id) {
    return { userId: String(profileMatch.id) };
  }

  let page = 1;
  while (page <= 10) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) break;
    const users = data?.users ?? [];
    const hit = users.find((u) => (u.email || "").trim().toLowerCase() === targetEmail);
    if (hit?.id) return { userId: hit.id };
    if (users.length < 200) break;
    page += 1;
  }
  return { userId: callerUserId, error: `User not found for email: ${targetEmail}` };
}

async function handleAdminListUsers(
  db: ServiceDb,
  args: Record<string, unknown>
) {
  const rawLimit = Number(args.limit ?? 30);
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(100, Math.floor(rawLimit)))
    : 30;
  const rawOffset = Number(args.offset ?? 0);
  const offset = Number.isFinite(rawOffset)
    ? Math.max(0, Math.floor(rawOffset))
    : 0;
  const search =
    typeof args.search === "string" ? args.search.trim().replace(/[%,]/g, "") : "";

  let query = db
    .from("user_profiles")
    .select(
      "id,email,display_name,role,active_target_lang,created_at,preferences_json",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (search) {
    query = query.or(`email.ilike.%${search}%,display_name.ilike.%${search}%`);
  }

  const { data, count, error } = await query;
  if (error) {
    throw new Error(error.message || "failed_to_list_users");
  }

  return {
    total: count ?? 0,
    limit,
    offset,
    search: search || null,
    users: (data ?? []).map((row) => {
      const prefs =
        row.preferences_json && typeof row.preferences_json === "object"
          ? (row.preferences_json as Record<string, unknown>)
          : {};
      const planTier =
        typeof prefs.plan_tier === "string" ? prefs.plan_tier : "free";
      const planExpiresAt =
        typeof prefs.plan_expires_at === "string" ? prefs.plan_expires_at : null;
      return {
        id: String(row.id || ""),
        email: row.email ? String(row.email) : null,
        display_name: row.display_name ? String(row.display_name) : null,
        role: row.role ? String(row.role) : "member",
        plan_tier: planTier,
        plan_expires_at: planExpiresAt,
        active_target_lang: row.active_target_lang
          ? String(row.active_target_lang)
          : null,
        created_at: row.created_at ? String(row.created_at) : null,
      };
    }),
  };
}

async function dispatchJsonRpc(
  db: ServiceDb,
  userId: string,
  isAdmin: boolean,
  message: JsonRpcRequest
): Promise<{ status?: number; body: Record<string, unknown> | null }> {
  const method = String(message?.method || "");
  const id = message?.id;

  if (method === "initialize") {
    return {
      body: rpcOk(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      }),
    };
  }

  if (method === "notifications/initialized") {
    return { status: 202, body: null };
  }

  if (method === "ping") {
    return { body: rpcOk(id, {}) };
  }

  if (method === "tools/list") {
    return { body: rpcOk(id, { tools: getToolsForRole(isAdmin) }) };
  }

  if (method === "tools/call") {
    const params = message.params && typeof message.params === "object" ? message.params : {};
    const toolName = typeof params.name === "string" ? params.name : "";
    const rawArgs =
      params.arguments && typeof params.arguments === "object"
        ? (params.arguments as Record<string, unknown>)
        : {};

    if (toolName === "admin_list_users") {
      if (!isAdmin) {
        return {
          body: rpcError(id, -32003, "Forbidden: admin privileges required."),
        };
      }
      try {
        const data = await handleAdminListUsers(db, rawArgs);
        return {
          body: rpcOk(id, {
            content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
            structuredContent: data,
          }),
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : "tool_execution_failed";
        return {
          body: rpcOk(id, {
            content: [{ type: "text", text: JSON.stringify({ error: msg }) }],
            isError: true,
          }),
        };
      }
    }

    let effectiveUserId = userId;
    if (isAdmin) {
      const resolved = await resolveAdminTargetUserId(db, userId, rawArgs);
      if (resolved.error) {
        return {
          body: rpcOk(id, {
            content: [{ type: "text", text: JSON.stringify({ error: resolved.error }) }],
            isError: true,
          }),
        };
      }
      effectiveUserId = resolved.userId;
    }

    try {
      let data: unknown;
      switch (toolName) {
        case "get_learning_overview":
          data = await handleGetLearningOverview(db, effectiveUserId, rawArgs);
          break;
        case "get_vocab_summary":
          data = await handleGetVocabSummary(db, effectiveUserId, rawArgs);
          break;
        case "get_activity_history":
          data = await handleGetActivityHistory(db, effectiveUserId, rawArgs);
          break;
        case "get_reading_library":
          data = await handleGetReadingLibrary(db, effectiveUserId, rawArgs);
          break;
        default:
          return {
            body: rpcError(id, -32602, `Unknown tool: ${toolName || "(empty)"}`),
          };
      }
      return {
        body: rpcOk(id, {
          content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
          structuredContent: data,
        }),
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "tool_execution_failed";
      return {
        body: rpcOk(id, {
          content: [{ type: "text", text: JSON.stringify({ error: msg }) }],
          isError: true,
        }),
      };
    }
  }

  return {
    body: rpcError(id, -32601, `Method not found: ${method}`),
  };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  return new NextResponse(
    JSON.stringify(
      rpcError(null, -32601, "Method Not Allowed: use HTTP POST for MCP JSON-RPC requests")
    ),
    {
      status: 405,
      headers: {
        ...CORS_HEADERS,
        "Content-Type": "application/json",
        Allow: "POST, OPTIONS",
      },
    }
  );
}

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization") || "";
  const headerMatch = /^Bearer\s+(lkt_[a-f0-9]+)$/i.exec(authHeader.trim());
  const queryTokenRaw = req.nextUrl.searchParams.get("token")?.trim() || "";
  const queryMatch = /^(lkt_[a-f0-9]+)$/i.exec(queryTokenRaw);
  const rawToken = headerMatch?.[1]?.trim() || queryMatch?.[1]?.trim() || "";
  if (!rawToken) {
    return jsonWithCors(
      rpcError(
        null,
        -32001,
        "Unauthorized: Bearer lkt_ token or ?token=lkt_ query parameter required"
      ),
      401
    );
  }

  const db = getServiceClient();
  if (!db) {
    return jsonWithCors(
      rpcError(null, -32000, "Server missing SUPABASE_SERVICE_ROLE_KEY"),
      503
    );
  }

  const tokenHash = sha256Hex(rawToken);
  const { data: tokenRow, error: tokenErr } = await db
    .from("user_mcp_tokens")
    .select("user_id")
    .eq("token_hash", tokenHash)
    .is("revoked_at", null)
    .maybeSingle();

  if (tokenErr || !tokenRow?.user_id) {
    return jsonWithCors(
      rpcError(null, -32001, "Unauthorized: invalid or revoked MCP token"),
      401
    );
  }

  const userId = String(tokenRow.user_id);

  const { data: profile } = await db
    .from("user_profiles")
    .select("role, preferences_json")
    .eq("id", userId)
    .maybeSingle();

  const prefs =
    profile?.preferences_json && typeof profile.preferences_json === "object"
      ? (profile.preferences_json as Record<string, unknown>)
      : {};
  const prefsPlan = typeof prefs.plan_tier === "string" ? prefs.plan_tier : null;
  const prefsExpiresAt =
    typeof prefs.plan_expires_at === "string" ? prefs.plan_expires_at : null;
  const isAdmin = profile?.role === "admin";
  const isPaid =
    isAdmin || isEffectivePaidPlan(prefsPlan, prefsExpiresAt, profile?.role);

  if (!isPaid) {
    return jsonWithCors(
      rpcError(
        null,
        -32003,
        "Lektio Pro or Lifetime membership is required to use MCP."
      ),
      403
    );
  }

  if (!rateLimit(`mcp:${userId}`, 30, 60_000)) {
    return jsonWithCors(
      rpcError(null, -32029, "Rate limit exceeded (max 30 requests/min)"),
      429
    );
  }

  // Fire-and-forget usage timestamp update
  void db
    .from("user_mcp_tokens")
    .update({ last_used_at: new Date().toISOString() })
    .eq("user_id", userId)
    .then(
      () => undefined,
      () => undefined
    );

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return jsonWithCors(rpcError(null, -32700, "Parse error: invalid JSON"), 400);
  }

  if (Array.isArray(payload)) {
    const responses: Record<string, unknown>[] = [];
    for (const item of payload) {
      if (!item || typeof item !== "object") {
        responses.push(rpcError(null, -32600, "Invalid Request"));
        continue;
      }
      const res = await dispatchJsonRpc(db, userId, isAdmin, item as JsonRpcRequest);
      if (res.body) responses.push(res.body);
    }
    if (responses.length === 0) {
      return new NextResponse(null, { status: 202, headers: CORS_HEADERS });
    }
    return jsonWithCors(responses, 200);
  }

  if (!payload || typeof payload !== "object") {
    return jsonWithCors(rpcError(null, -32600, "Invalid Request"), 400);
  }

  const res = await dispatchJsonRpc(db, userId, isAdmin, payload as JsonRpcRequest);
  if (!res.body) {
    return new NextResponse(null, { status: res.status ?? 202, headers: CORS_HEADERS });
  }
  return jsonWithCors(res.body, res.status ?? 200);
}
