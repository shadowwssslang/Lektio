import { getSupabaseBrowserClient, isSupabaseConfigured } from "./supabase/client";
import { hydrateLessonContents, isR2Pointer } from "./r2Client";
import { CourseChapter, CourseRecord, LevelName } from "./types";

export type CircleCategoryId =
  | "fantasy"
  | "mystery"
  | "podcast_spoken"
  | "graded_reader"
  | "biography"
  | "modern_fiction";

export interface CircleCategoryDef {
  id: CircleCategoryId;
  label: string;
  labelZh: string;
}

export const CIRCLE_CATEGORIES: CircleCategoryDef[] = [
  { id: "fantasy", label: "Fantasy & Sci-Fi", labelZh: "奇幻与科幻" },
  { id: "mystery", label: "Mystery & Thriller", labelZh: "悬疑与侦探" },
  { id: "graded_reader", label: "Graded Readers", labelZh: "分级读物" },
  { id: "podcast_spoken", label: "Podcasts & Spoken", labelZh: "播客与口语" },
  { id: "biography", label: "Biography & Culture", labelZh: "传记与纪实" },
  { id: "modern_fiction", label: "Modern Fiction", labelZh: "现代小说" },
];

/**
 * Automatically classify any uploaded/shared book into a clean modern shelf category
 * based on explicit `cat:*` tag, title, author, and description.
 */
export function inferCircleBookCategory(
  course: Pick<CourseRecord, "title" | "author" | "description" | "tags">
): CircleCategoryId {
  const explicit = (course.tags || []).find((t) => t.startsWith("cat:"));
  if (explicit) {
    const id = explicit.slice(4) as CircleCategoryId;
    if (CIRCLE_CATEGORIES.some((c) => c.id === id)) return id;
  }

  const hay = `${course.title} ${course.author || ""} ${course.description || ""} ${(course.tags || []).join(" ")}`.toLowerCase();

  if (
    /harry potter|hogwarts|hobbit|lord of the rings|narnia|dune|magic|wizard|dragon|sci-fi|science fiction|fantasy|percy jackson|hunger games|哈利|魔法|奇幻|科幻/.test(
      hay
    )
  ) {
    return "fantasy";
  }
  if (
    /murder|agatha|christie|highsmith|strangers on a train|sherlock|holmes|detective|mystery|thriller|crime|killer|gone girl|悬疑|侦探|推理|谋杀/.test(
      hay
    )
  ) {
    return "mystery";
  }
  if (
    /podcast|6 minute english|britishcouncil|british council|bbc learning|spoken|dialogue|conversation|esl|ielts|toefl|ted talk|播客|口语|对话|听写/.test(
      hay
    )
  ) {
    return "podcast_spoken";
  }
  if (
    /biography|hepburn|beatles|steve jobs|elon musk|memoir|history|profile|true story|传记|人物|历史|纪实/.test(
      hay
    )
  ) {
    return "biography";
  }
  if (
    /oxford bookworm|penguin reader|english-e-reader|graded|bookworm|macmillan reader|cambridge english reader|书虫|分级读物/.test(
      hay
    )
  ) {
    return "graded_reader";
  }
  return "modern_fiction";
}

export interface PrivateCircle {
  id: string;
  name: string;
  description: string;
  invite_code: string;
  owner_id: string;
  created_at: string;
  memberCount?: number;
  myRole?: "owner" | "member";
}

export interface CircleCourseRecord extends CourseRecord {
  id: string;
  circle_id: string;
  uploader_id: string;
  uploader_name: string;
  created_at: string;
}

const DEMO_CIRCLES_KEY = "lektio_demo_circles_v1";
const DEMO_CIRCLE_MEMBERS_KEY = "lektio_demo_circle_members_v1";
const DEMO_CIRCLE_COURSES_KEY = "lektio_demo_circle_courses_v1";

function readLocal<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key: string, val: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore quota errors
  }
}

export function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let part1 = "";
  let part2 = "";
  for (let i = 0; i < 4; i++) {
    part1 += chars[Math.floor(Math.random() * chars.length)];
    part2 += chars[Math.floor(Math.random() * chars.length)];
  }
  return `LK-${part1}-${part2}`;
}

export async function listMyCircles(userId: string): Promise<{
  circles: PrivateCircle[];
  schemaMissing?: boolean;
}> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const { data: memberships, error: memErr } = await supabase
      .from("circle_members")
      .select("circle_id, role")
      .eq("user_id", userId);

    if (memErr) {
      // Detect if user hasn't run supabase/circles.sql yet
      if (memErr.code === "42P01" || /does not exist|schema cache/i.test(memErr.message)) {
        return { circles: [], schemaMissing: true };
      }
      return { circles: [] };
    }
    if (!memberships || memberships.length === 0) return { circles: [] };

    const ids = memberships.map((m) => m.circle_id);
    const roleMap = new Map(memberships.map((m) => [m.circle_id, m.role as "owner" | "member"]));

    const [{ data: circleRows }, { data: allMembers }] = await Promise.all([
      supabase.from("circles").select("*").in("id", ids).order("created_at", { ascending: false }),
      supabase.from("circle_members").select("circle_id").in("circle_id", ids),
    ]);

    const countMap = new Map<string, number>();
    for (const m of allMembers || []) {
      countMap.set(m.circle_id, (countMap.get(m.circle_id) || 0) + 1);
    }

    const circles: PrivateCircle[] = (circleRows || []).map((c) => ({
      ...(c as PrivateCircle),
      memberCount: countMap.get(c.id) || 1,
      myRole: roleMap.get(c.id) || (c.owner_id === userId ? "owner" : "member"),
    }));
    return { circles };
  }

  const allCircles = readLocal<PrivateCircle[]>(DEMO_CIRCLES_KEY, []);
  const allMembers = readLocal<{ circle_id: string; user_id: string; role: "owner" | "member" }[]>(
    DEMO_CIRCLE_MEMBERS_KEY,
    []
  );
  const myCircleIds = new Set(allMembers.filter((m) => m.user_id === userId).map((m) => m.circle_id));
  const circles = allCircles
    .filter((c) => myCircleIds.has(c.id))
    .map((c) => ({
      ...c,
      memberCount: allMembers.filter((m) => m.circle_id === c.id).length,
      myRole:
        allMembers.find((m) => m.circle_id === c.id && m.user_id === userId)?.role || "member",
    }));
  return { circles };
}

export async function createPrivateCircle(params: {
  userId: string;
  displayName: string;
  name: string;
  description?: string;
}): Promise<{ circle?: PrivateCircle; error?: string }> {
  const inviteCode = generateInviteCode();
  const cleanName = params.name.trim();
  if (!cleanName) return { error: "Please enter a circle name." };

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const { data: created, error } = await supabase
      .from("circles")
      .insert({
        name: cleanName,
        description: (params.description || "").trim(),
        invite_code: inviteCode,
        owner_id: params.userId,
      })
      .select("*")
      .single();

    if (error || !created) {
      return { error: error?.message || "Failed to create circle." };
    }

    const { error: joinErr } = await supabase.from("circle_members").insert({
      circle_id: created.id,
      user_id: params.userId,
      display_name: params.displayName || "Owner",
      role: "owner",
    });
    if (joinErr) return { error: joinErr.message };

    return {
      circle: { ...(created as PrivateCircle), memberCount: 1, myRole: "owner" },
    };
  }

  const circle: PrivateCircle = {
    id: crypto.randomUUID(),
    name: cleanName,
    description: (params.description || "").trim(),
    invite_code: inviteCode,
    owner_id: params.userId,
    created_at: new Date().toISOString(),
    memberCount: 1,
    myRole: "owner",
  };
  const all = readLocal<PrivateCircle[]>(DEMO_CIRCLES_KEY, []);
  all.unshift(circle);
  writeLocal(DEMO_CIRCLES_KEY, all);

  const members = readLocal<{ circle_id: string; user_id: string; role: "owner" | "member" }[]>(
    DEMO_CIRCLE_MEMBERS_KEY,
    []
  );
  members.push({ circle_id: circle.id, user_id: params.userId, role: "owner" });
  writeLocal(DEMO_CIRCLE_MEMBERS_KEY, members);
  return { circle };
}

export async function joinPrivateCircleByCode(params: {
  userId: string;
  displayName: string;
  inviteCode: string;
}): Promise<{ circle?: PrivateCircle; error?: string }> {
  const cleanCode = params.inviteCode.trim().toUpperCase();
  if (!cleanCode) return { error: "Please enter an invite code." };

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const { data, error } = await supabase.rpc("join_circle_by_code", {
      p_invite_code: cleanCode,
      p_display_name: params.displayName || "Member",
    });
    if (error || !data) {
      return {
        error:
          error?.message?.includes("Invalid invite code")
            ? "Invalid invite code. Please check with your friend."
            : error?.message || "Could not join circle.",
      };
    }
    return { circle: { ...(data as PrivateCircle), myRole: "member" } };
  }

  const all = readLocal<PrivateCircle[]>(DEMO_CIRCLES_KEY, []);
  const target = all.find((c) => c.invite_code.toUpperCase() === cleanCode);
  if (!target) return { error: "Invalid invite code." };
  const members = readLocal<{ circle_id: string; user_id: string; role: "owner" | "member" }[]>(
    DEMO_CIRCLE_MEMBERS_KEY,
    []
  );
  if (!members.some((m) => m.circle_id === target.id && m.user_id === params.userId)) {
    members.push({ circle_id: target.id, user_id: params.userId, role: "member" });
    writeLocal(DEMO_CIRCLE_MEMBERS_KEY, members);
  }
  return { circle: { ...target, myRole: "member" } };
}

const CIRCLE_COURSES_MEM_TTL_MS = 3 * 60_000;
const circleCoursesMemCache = new Map<string, { ts: number; data: CircleCourseRecord[] }>();

export function invalidateCircleCoursesCache(circleId?: string) {
  if (!circleId) {
    circleCoursesMemCache.clear();
    return;
  }
  for (const key of circleCoursesMemCache.keys()) {
    if (key.startsWith(`${circleId}::`)) {
      circleCoursesMemCache.delete(key);
    }
  }
}

function buildSummaryChapters(
  chapterCount: number,
  previewChapters: CourseChapter[]
): CourseChapter[] {
  const count = Math.max(0, Number(chapterCount) || 0);
  if (count === 0) return previewChapters;
  const out: CourseChapter[] = [];
  for (let i = 0; i < count; i++) {
    if (i < previewChapters.length) {
      out.push(previewChapters[i]);
    } else {
      out.push({ num: String(i + 1), title: "", content: "" });
    }
  }
  return out;
}

export async function listCircleCourses(
  circleId: string,
  languageCode: string,
  options?: { forceRefresh?: boolean }
): Promise<CircleCourseRecord[]> {
  const cacheKey = `${circleId}::${languageCode}`;
  if (!options?.forceRefresh) {
    const cached = circleCoursesMemCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CIRCLE_COURSES_MEM_TTL_MS) {
      return cached.data;
    }
  }

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const PAGE = 500;

    type SummaryRpcRow = {
      id: string;
      circle_id: string;
      uploader_id: string;
      uploader_name?: string | null;
      created_at: string;
      slug: string;
      language_code: string;
      title: string;
      author?: string | null;
      description?: string | null;
      level?: string | null;
      short_level?: string | null;
      cover_image_url?: string | null;
      tags?: string[] | null;
      chapter_count?: number | null;
      preview_chapters?: CourseChapter[] | null;
    };

    const mapped: CircleCourseRecord[] = [];
    let rpcMissing = false;

    for (let offset = 0; offset < 20_000; offset += PAGE) {
      const { data, error } = await supabase.rpc("list_circle_course_summaries", {
        p_circle_id: circleId,
        p_language_code: languageCode,
        p_limit: PAGE,
        p_offset: offset,
      });
      if (error) {
        const msg = error.message || "";
        if (
          error.code === "PGRST202" ||
          error.code === "42883" ||
          (/list_circle_course_summaries/i.test(msg) && /not found|does not exist/i.test(msg))
        ) {
          rpcMissing = true;
        }
        break;
      }
      const rows = (data as SummaryRpcRow[] | null) || [];
      for (const row of rows) {
        const previews = Array.isArray(row.preview_chapters) ? row.preview_chapters : [];
        const totalChapters = Math.max(Number(row.chapter_count) || 0, previews.length);
        mapped.push({
          id: row.id,
          circle_id: row.circle_id,
          uploader_id: row.uploader_id,
          uploader_name: row.uploader_name || "",
          created_at: row.created_at,
          slug: row.slug,
          language_code: row.language_code,
          title: row.title,
          author: row.author || row.uploader_name || "Circle Member",
          description: row.description || "",
          level: (row.level || "Intermediate 1") as LevelName,
          shortLevel: row.short_level || "Int 1",
          coverImageUrl: row.cover_image_url || undefined,
          sourceType: "original" as const,
          tags: Array.isArray(row.tags) ? row.tags : ["circle-shared"],
          chapters: buildSummaryChapters(totalChapters, previews),
        });
      }
      if (rows.length < PAGE) break;
    }

    if (rpcMissing) {
      // Fallback when RPC migration has not been applied yet: paginated metadata ONLY (no chapters JSONB).
      const FALLBACK_PAGE = 1000;
      for (let from = 0; from < 20_000; from += FALLBACK_PAGE) {
        const { data, error } = await supabase
          .from("circle_courses")
          .select(
            "id,circle_id,uploader_id,uploader_name,created_at,slug,language_code,title,author,description,level,short_level,cover_image_url,tags"
          )
          .eq("circle_id", circleId)
          .eq("language_code", languageCode)
          .order("created_at", { ascending: false })
          .range(from, from + FALLBACK_PAGE - 1);
        if (error || !data || data.length === 0) break;
        for (const row of data) {
          mapped.push({
            id: row.id,
            circle_id: row.circle_id,
            uploader_id: row.uploader_id,
            uploader_name: row.uploader_name || "",
            created_at: row.created_at,
            slug: row.slug,
            language_code: row.language_code,
            title: row.title,
            author: row.author || row.uploader_name || "Circle Member",
            description: row.description || "",
            level: (row.level || "Intermediate 1") as LevelName,
            shortLevel: row.short_level || "Int 1",
            coverImageUrl: row.cover_image_url || undefined,
            sourceType: "original" as const,
            tags: Array.isArray(row.tags) ? row.tags : ["circle-shared"],
            chapters: [],
          });
        }
        if (data.length < FALLBACK_PAGE) break;
      }
    }

    circleCoursesMemCache.set(cacheKey, { ts: Date.now(), data: mapped });
    return mapped;
  }

  const all = readLocal<CircleCourseRecord[]>(DEMO_CIRCLE_COURSES_KEY, []);
  return all.filter((c) => c.circle_id === circleId && c.language_code === languageCode);
}

/**
 * True total number of books shared inside a circle (all target languages),
 * served by a database `count: exact` query instead of a paginated row array.
 */
export async function countCircleCourses(circleId: string): Promise<number> {
  if (!circleId) return 0;
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const { count, error } = await supabase
      .from("circle_courses")
      .select("id", { count: "exact", head: true })
      .eq("circle_id", circleId);
    if (error || typeof count !== "number") return 0;
    return count;
  }
  const all = readLocal<CircleCourseRecord[]>(DEMO_CIRCLE_COURSES_KEY, []);
  return all.filter((c) => c.circle_id === circleId).length;
}

interface CuratedPackIndexItem {
  id?: string;
  slug?: string;
  title?: string;
  language_code?: string;
}

function normalizeCountTitle(title?: string | null): string {
  return String(title || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Full book count for a circle: Supabase `circle_courses` rows (all languages) merged
 * with server-side curated packs (`data/curated-courses` / LEKTIO_PACKS_DIR), deduped
 * by id/slug and normalized title so VPS deployments include the curated 54-book shelf.
 */
export async function countCircleBooks(
  circleId: string,
  languageCode?: string
): Promise<number> {
  if (!circleId) return 0;

  let curated: CuratedPackIndexItem[] = [];
  const curatedPromise = (async () => {
    try {
      const url = languageCode
        ? `/api/catalog/curated-packs?index=1&lang=${encodeURIComponent(languageCode)}`
        : "/api/catalog/curated-packs?index=1";
      const res = await fetch(url);
      if (res.ok) {
        const json = (await res.json()) as { items?: CuratedPackIndexItem[] };
        if (Array.isArray(json?.items)) curated = json.items;
      }
    } catch {
      // Curated packs optional (e.g. local repo without data/curated-courses)
    }
  })();

  let dbCount = 0;
  let existingSlugs = new Set<string>();
  let existingTitles = new Set<string>();

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    let countQuery = supabase
      .from("circle_courses")
      .select("id", { count: "exact", head: true })
      .eq("circle_id", circleId);
    if (languageCode) {
      countQuery = countQuery.eq("language_code", languageCode);
    }
    const [countRes] = await Promise.all([countQuery, curatedPromise]);
    dbCount = typeof countRes.count === "number" ? countRes.count : 0;

    // Targeted slug/title dedupe only against curated packs (never full-table scan).
    const packSlugs = Array.from(
      new Set(curated.map((c) => String(c.slug || "").trim()).filter(Boolean))
    );
    const packTitles = Array.from(
      new Set(curated.map((c) => String(c.title || "").trim()).filter(Boolean))
    );
    if (packSlugs.length > 0 || packTitles.length > 0) {
      const [slugRes, titleRes] = await Promise.all([
        packSlugs.length > 0
          ? supabase
              .from("circle_courses")
              .select("slug,title")
              .eq("circle_id", circleId)
              .in("slug", packSlugs)
          : Promise.resolve({ data: [] as Array<{ slug?: string | null; title?: string | null }> }),
        packTitles.length > 0
          ? supabase
              .from("circle_courses")
              .select("slug,title")
              .eq("circle_id", circleId)
              .in("title", packTitles)
          : Promise.resolve({ data: [] as Array<{ slug?: string | null; title?: string | null }> }),
      ]);
      for (const r of [...(slugRes.data || []), ...(titleRes.data || [])]) {
        if (r.slug) existingSlugs.add(String(r.slug).trim().toLowerCase());
        if (r.title) existingTitles.add(normalizeCountTitle(r.title));
      }
    }
  } else {
    await curatedPromise;
    const all = readLocal<CircleCourseRecord[]>(DEMO_CIRCLE_COURSES_KEY, []).filter(
      (c) => c.circle_id === circleId && (!languageCode || c.language_code === languageCode)
    );
    dbCount = all.length;
    existingSlugs = new Set(all.map((c) => String(c.slug || "").trim().toLowerCase()));
    existingTitles = new Set(all.map((c) => normalizeCountTitle(c.title)));
  }

  let total = dbCount;
  const seenCurated = new Set<string>();
  for (const item of curated) {
    const slugKey = String(item.slug || "").trim().toLowerCase();
    const titleKey = normalizeCountTitle(item.title);
    const duplicateDb =
      (slugKey && existingSlugs.has(slugKey)) || (titleKey && existingTitles.has(titleKey));
    const duplicateLocal =
      (slugKey && seenCurated.has(`s:${slugKey}`)) || (titleKey && seenCurated.has(`t:${titleKey}`));
    if (slugKey) seenCurated.add(`s:${slugKey}`);
    if (titleKey) seenCurated.add(`t:${titleKey}`);
    if (!duplicateDb && !duplicateLocal) total++;
  }
  return total;
}

export async function getCircleCourseBySlug(slug: string): Promise<CircleCourseRecord | null> {
  if (!slug.startsWith("circle-")) return null;
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const { data, error } = await supabase
      .from("circle_courses")
      .select("*")
      .eq("slug", slug)
      .maybeSingle();
    if (error || !data) return null;
    return {
      id: data.id,
      circle_id: data.circle_id,
      uploader_id: data.uploader_id,
      uploader_name: data.uploader_name || "",
      created_at: data.created_at,
      slug: data.slug,
      language_code: data.language_code,
      title: data.title,
      author: data.author || data.uploader_name || "Circle Member",
      description: data.description || "",
      level: (data.level || "Intermediate 1") as LevelName,
      shortLevel: data.short_level || "Int 1",
      coverImageUrl: data.cover_image_url || undefined,
      sourceType: "original",
      tags: Array.isArray(data.tags) ? data.tags : ["circle-shared"],
      chapters: (data.chapters || []) as CourseChapter[],
    };
  }
  const all = readLocal<CircleCourseRecord[]>(DEMO_CIRCLE_COURSES_KEY, []);
  return all.find((c) => c.slug === slug) ?? null;
}

export async function publishCourseToCircle(params: {
  circleId: string;
  uploaderId: string;
  uploaderName: string;
  course: CourseRecord;
  coverImageUrl?: string;
}): Promise<{ course?: CircleCourseRecord; error?: string }> {
  const safeBase = params.course.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28);
  const slug = `circle-${safeBase || "book"}-${Date.now().toString(36)}`;
  const finalCover = params.coverImageUrl || params.course.coverImageUrl || null;
  const inferredCat = inferCircleBookCategory(params.course);
  const mergedTags = Array.from(
    new Set([
      ...(params.course.tags || []).filter((t) => !t.startsWith("cat:")),
      `cat:${inferredCat}`,
      "circle-shared",
    ])
  );

  let hydratedChapters: CourseChapter[] = params.course.chapters;
  if (
    isSupabaseConfigured() &&
    hydratedChapters.some((ch) => !ch.content || !ch.content.trim())
  ) {
    try {
      const supabase = getSupabaseBrowserClient()!;
      const rawSlug = params.course.slug.replace(/^circle-/, "");
      const { data: lessonRows } = await supabase
        .from("lessons")
        .select("source_url,title,content,word_count,audio_url")
        .eq("user_id", params.uploaderId)
        .eq("language_code", params.course.language_code)
        .or(`source_url.ilike.%${rawSlug}%,title.ilike.%${params.course.title}%`);
      if (lessonRows && lessonRows.length > 0) {
        const hydratedRows = await hydrateLessonContents(lessonRows);
        const byBaseSource = new Map<
          string,
          { content: string; word_count?: number | null; audio_url?: string | null }
        >();
        for (const r of hydratedRows) {
          const content = String(r.content || "");
          if (!content.trim() || isR2Pointer(content) || !r.source_url) continue;
          const base = String(r.source_url).split("?")[0];
          const prev = byBaseSource.get(base);
          if (!prev || (r.word_count || 0) > (prev.word_count || 0)) {
            byBaseSource.set(base, {
              content,
              word_count: r.word_count,
              audio_url: r.audio_url,
            });
          }
        }
        hydratedChapters = hydratedChapters.map((ch) => {
          if (ch.content && ch.content.trim()) return ch;
          const match =
            byBaseSource.get(`lingflow://course/${params.course.slug}/${ch.num}`) ||
            byBaseSource.get(`lingflow://course/${rawSlug}/${ch.num}`);
          if (!match) return ch;
          return {
            ...ch,
            content: match.content,
            wordCount: match.word_count || ch.wordCount,
            audioUrl: match.audio_url ?? ch.audioUrl ?? null,
          };
        });
      }
    } catch {
      // keep existing chapters if cloud hydration fails
    }
  }
  const hydrated = { chapters: hydratedChapters };

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const { data, error } = await supabase
      .from("circle_courses")
      .insert({
        circle_id: params.circleId,
        uploader_id: params.uploaderId,
        uploader_name: params.uploaderName,
        slug,
        language_code: params.course.language_code,
        title: params.course.title,
        author: params.course.author || params.uploaderName,
        description: params.course.description || "",
        level: params.course.level || "Intermediate 1",
        short_level: params.course.shortLevel || "Int 1",
        cover_image_url: finalCover,
        tags: mergedTags,
        chapters: hydrated.chapters,
      })
      .select("*")
      .single();

    if (error || !data) {
      return { error: error?.message || "Failed to publish course to circle." };
    }
    invalidateCircleCoursesCache(params.circleId);
    return {
      course: {
        id: data.id,
        circle_id: data.circle_id,
        uploader_id: data.uploader_id,
        uploader_name: data.uploader_name || "",
        created_at: data.created_at,
        slug: data.slug,
        language_code: data.language_code,
        title: data.title,
        author: data.author || "",
        description: data.description || "",
        level: (data.level || "Intermediate 1") as LevelName,
        shortLevel: data.short_level || "Int 1",
        coverImageUrl: data.cover_image_url || undefined,
        sourceType: "original",
        tags: data.tags || [],
        chapters: (data.chapters || []) as CourseChapter[],
      },
    };
  }

  const record: CircleCourseRecord = {
    ...params.course,
    id: crypto.randomUUID(),
    circle_id: params.circleId,
    uploader_id: params.uploaderId,
    uploader_name: params.uploaderName,
    slug,
    coverImageUrl: finalCover || undefined,
    created_at: new Date().toISOString(),
  };
  const all = readLocal<CircleCourseRecord[]>(DEMO_CIRCLE_COURSES_KEY, []);
  all.unshift(record);
  writeLocal(DEMO_CIRCLE_COURSES_KEY, all);
  invalidateCircleCoursesCache(params.circleId);
  return { course: record };
}

export async function updateCircleCourseCover(
  courseId: string,
  coverImageUrl: string
): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    await supabase
      .from("circle_courses")
      .update({ cover_image_url: coverImageUrl, updated_at: new Date().toISOString() })
      .eq("id", courseId);
    invalidateCircleCoursesCache();
    return;
  }
  const all = readLocal<CircleCourseRecord[]>(DEMO_CIRCLE_COURSES_KEY, []);
  const idx = all.findIndex((c) => c.id === courseId);
  if (idx >= 0) {
    all[idx] = { ...all[idx], coverImageUrl };
    writeLocal(DEMO_CIRCLE_COURSES_KEY, all);
  }
  invalidateCircleCoursesCache();
}

export async function deleteCircleCourse(courseId: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const { error } = await supabase.from("circle_courses").delete().eq("id", courseId);
    if (error) throw new Error(error.message);
    invalidateCircleCoursesCache();
    return;
  }
  const all = readLocal<CircleCourseRecord[]>(DEMO_CIRCLE_COURSES_KEY, []);
  writeLocal(
    DEMO_CIRCLE_COURSES_KEY,
    all.filter((c) => c.id !== courseId)
  );
  invalidateCircleCoursesCache();
}
