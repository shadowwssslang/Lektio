import { getCourseDedupeKey } from "./courseMedia";
import { getGradedCoursesForLang } from "./gradedCourses";
import { getLanguageConfig } from "./languages";
import { getKvCache, setKvCache } from "./localDb";
import {
  ensurePreloadedCatalog,
  getPreloadedArticlesForLang,
  getPreloadedBooksForLang,
} from "./preloadedCatalog";
import { pickRepresentativeChapterIndices } from "./quickMetrics";
import { countWords, normalizeTerm } from "./tokenizer";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "./supabase/client";
import {
  deleteR2ContentByPointer,
  hydrateLessonContent,
  hydrateLessonContents,
  isR2Pointer,
  offloadContentsToR2,
} from "./r2Client";
import { CourseChapter, CourseRecord, Lesson, PlanTier, UILocale, UserProfile, VocabItem, VocabStatus } from "./types";
import { resolveEffectivePlan } from "./plan";

const DEMO_USERS_KEY = "lingflow_demo_users_v1";
const DEMO_CURRENT_USER_KEY = "lingflow_demo_current_user_v1";
const DEMO_LESSONS_KEY = "lingflow_demo_lessons_v1";
const DEMO_VOCAB_KEY = "lingflow_demo_vocab_v1";
const DEMO_COURSES_KEY = "lingflow_demo_courses_v1";

export function stripSourceUrlQuery(sourceUrl?: string | null): string {
  if (!sourceUrl) return "";
  const qIdx = sourceUrl.indexOf("?");
  return qIdx >= 0 ? sourceUrl.slice(0, qIdx) : sourceUrl;
}

export function buildCourseSourceUrl(
  courseSlug: string,
  chapterNum: string,
  coverImageUrl?: string | null
): string {
  const base = `lingflow://course/${encodeURIComponent(courseSlug)}/${encodeURIComponent(chapterNum)}`;
  if (coverImageUrl && /^https?:\/\//i.test(coverImageUrl.trim())) {
    return `${base}?cover=${encodeURIComponent(coverImageUrl.trim())}`;
  }
  return base;
}

export function parseCourseSourceUrl(
  sourceUrl?: string | null
): { courseSlug: string; chapterNum: string; coverImageUrl?: string } | null {
  if (!sourceUrl || !sourceUrl.startsWith("lingflow://course/")) return null;
  const rest = sourceUrl.slice("lingflow://course/".length);
  const qIdx = rest.indexOf("?");
  const pathPart = qIdx >= 0 ? rest.slice(0, qIdx) : rest;
  const queryPart = qIdx >= 0 ? rest.slice(qIdx + 1) : "";
  const parts = pathPart.split("/");
  if (parts.length < 2) return null;
  try {
    let coverImageUrl: string | undefined;
    if (queryPart) {
      const sp = new URLSearchParams(queryPart);
      const c = sp.get("cover");
      if (c && /^https?:\/\//i.test(c)) coverImageUrl = c;
    }
    return {
      courseSlug: decodeURIComponent(parts[0]),
      chapterNum: decodeURIComponent(parts[1]),
      coverImageUrl,
    };
  } catch {
    return null;
  }
}

interface DemoAccount extends UserProfile {
  password: string;
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

export async function getCurrentProfile(): Promise<UserProfile | null> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const [{ data: profile }, { data: govProfile }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).single(),
      supabase
        .from("user_profiles")
        .select("role, daily_prewarm_limit, daily_ai_lookup_limit, onboarding_done")
        .eq("id", user.id)
        .maybeSingle(),
    ]);

    const extPrefs =
      typeof window !== "undefined"
        ? readJson<Partial<UserProfile>>(`lingflow_ext_prefs_${user.id}`, {})
        : {};

    // Read plan_tier & plan_expires_at exclusively from tamper-proof Supabase Auth app_metadata (service_role writable only)
    const appMeta = user.app_metadata as Record<string, unknown> | undefined;
    const rawPlan = typeof appMeta?.plan_tier === "string" ? appMeta.plan_tier : "free";
    const rawExpiresAt =
      typeof appMeta?.plan_expires_at === "string" ? appMeta.plan_expires_at : null;
    const resolvedPlan: PlanTier = resolveEffectivePlan(
      rawPlan,
      rawExpiresAt,
      govProfile?.role
    );

    const govFields = {
      role: (govProfile?.role === "admin" ? "admin" : "member") as "admin" | "member",
      plan_tier: resolvedPlan,
      plan_expires_at: resolvedPlan === "pro" ? rawExpiresAt : null,
      daily_prewarm_limit: govProfile?.daily_prewarm_limit ?? 5,
      daily_ai_lookup_limit: govProfile?.daily_ai_lookup_limit ?? 100,
      onboarding_done:
        typeof extPrefs.onboarding_done === "boolean"
          ? extPrefs.onboarding_done
          : (govProfile?.onboarding_done ?? true),
    };

    if (profile) {
      return {
        ...extPrefs,
        ...govFields,
        id: user.id,
        email: user.email ?? "",
        display_name: profile.display_name || user.email?.split("@")[0] || "Learner",
        avatar_url: typeof profile.avatar_url === "string" ? profile.avatar_url : "",
        ui_locale: (profile.ui_locale as UILocale) || "zh-CN",
        active_target_lang: profile.active_target_lang || "en",
        target_languages: profile.target_languages?.length ? profile.target_languages : ["en"],
      };
    }

    return {
      ...extPrefs,
      ...govFields,
      id: user.id,
      email: user.email ?? "",
      display_name: user.email?.split("@")[0] || "Learner",
      avatar_url: "",
      ui_locale: "zh-CN",
      active_target_lang: "en",
      target_languages: ["en"],
    };
  }

  // Local Demo Multi-Account fallback
  const currentId = readJson<string | null>(DEMO_CURRENT_USER_KEY, null);
  if (!currentId) return null;
  const accounts = readJson<DemoAccount[]>(DEMO_USERS_KEY, []);
  const found = accounts.find((a) => a.id === currentId);
  if (!found) return null;
  const { password: _, ...profile } = found;
  return profile;
}

export async function signUpUser(params: {
  email: string;
  password: string;
  displayName: string;
  uiLocale: UILocale;
  firstTargetLang: string;
  inviteCode?: string;
}): Promise<{ profile?: UserProfile; error?: string }> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const isZh = params.uiLocale === "zh-CN" || params.uiLocale === "zh-TW";
    const cleanInvite = (params.inviteCode || "").trim().toUpperCase();
    let appliedInviteCode = "OPEN-SIGNUP";
    if (cleanInvite) {
      // Keep legacy ?invite= links backward-compatible without blocking open sign-up
      const { data: redeemed, error: inviteErr } = await supabase.rpc("redeem_invite_code", {
        p_code: cleanInvite,
      });
      if (!inviteErr && redeemed) {
        appliedInviteCode = cleanInvite;
      }
    }

    const { data, error } = await supabase.auth.signUp({
      email: params.email,
      password: params.password,
      options: {
        data: {
          display_name: params.displayName,
          ui_locale: params.uiLocale,
          active_target_lang: params.firstTargetLang,
          invited_by_code: appliedInviteCode,
        },
      },
    });
    if (error) return { error: error.message };
    if (!data.user || !data.session) {
      return {
        error: isZh
          ? "注册成功！请先前往邮箱点击确认链接，再切换到「登录」进入 Lektio。"
          : "Sign up succeeded — please confirm your email first, then sign in.",
      };
    }

    const profile: UserProfile = {
      id: data.user.id,
      email: params.email,
      display_name: params.displayName,
      ui_locale: params.uiLocale,
      active_target_lang: params.firstTargetLang,
      target_languages: [params.firstTargetLang],
      role: "member",
      plan_tier: "free",
      onboarding_done: false,
    };
    return { profile };
  }

  const accounts = readJson<DemoAccount[]>(DEMO_USERS_KEY, []);
  if (accounts.some((a) => a.email.toLowerCase() === params.email.toLowerCase())) {
    return { error: "Account already exists. Please sign in." };
  }

  const newAccount: DemoAccount = {
    id: crypto.randomUUID(),
    email: params.email,
    password: params.password,
    display_name: params.displayName || params.email.split("@")[0],
    ui_locale: params.uiLocale,
    active_target_lang: params.firstTargetLang,
    target_languages: [params.firstTargetLang],
    onboarding_done: false,
  };

  accounts.push(newAccount);
  writeJson(DEMO_USERS_KEY, accounts);
  writeJson(DEMO_CURRENT_USER_KEY, newAccount.id);

  // Seed one sample lesson in the chosen target language
  await createSampleLesson(newAccount.id, params.firstTargetLang);

  const { password: _, ...profile } = newAccount;
  return { profile };
}

export async function signInUser(params: {
  email: string;
  password: string;
}): Promise<{ profile?: UserProfile; error?: string }> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const { error } = await supabase.auth.signInWithPassword({
      email: params.email,
      password: params.password,
    });
    if (error) return { error: error.message };
    const profile = await getCurrentProfile();
    return { profile: profile ?? undefined };
  }

  const accounts = readJson<DemoAccount[]>(DEMO_USERS_KEY, []);
  const found = accounts.find(
    (a) => a.email.toLowerCase() === params.email.toLowerCase() && a.password === params.password
  );
  if (!found) {
    return { error: "Invalid email or password." };
  }
  writeJson(DEMO_CURRENT_USER_KEY, found.id);
  const { password: _, ...profile } = found;
  return { profile };
}

export async function signOutUser(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    await supabase.auth.signOut();
    return;
  }
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(DEMO_CURRENT_USER_KEY);
  }
}

export async function updateUserPreferences(
  userId: string,
  patch: Partial<
    Pick<
      UserProfile,
      | "ui_locale"
      | "active_target_lang"
      | "target_languages"
      | "translation_locales"
      | "auto_immerse_ui"
      | "auto_immerse_threshold"
      | "immerse_opted_out_langs"
      | "preferred_topics"
    >
  >
): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const dbPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.ui_locale !== undefined) dbPatch.ui_locale = patch.ui_locale;
    if (patch.active_target_lang !== undefined) dbPatch.active_target_lang = patch.active_target_lang;
    if (patch.target_languages !== undefined) dbPatch.target_languages = patch.target_languages;
    await supabase.from("profiles").update(dbPatch).eq("id", userId);
    // Also persist extended client preferences locally so they work even before schema migration
    if (typeof window !== "undefined") {
      const extKey = `lingflow_ext_prefs_${userId}`;
      const existing = readJson<Record<string, unknown>>(extKey, {});
      writeJson(extKey, { ...existing, ...patch });
    }
    return;
  }

  const accounts = readJson<DemoAccount[]>(DEMO_USERS_KEY, []);
  const idx = accounts.findIndex((a) => a.id === userId);
  if (idx >= 0) {
    accounts[idx] = { ...accounts[idx], ...patch };
    writeJson(DEMO_USERS_KEY, accounts);
  }
}

export async function completeOnboarding(
  userId: string,
  choice?: {
    active_target_lang?: string;
    target_languages?: string[];
    feeling?: string;
  }
): Promise<void> {
  const langPatch: Partial<Pick<UserProfile, "active_target_lang" | "target_languages">> = {};
  if (choice?.active_target_lang) langPatch.active_target_lang = choice.active_target_lang;
  if (choice?.target_languages) langPatch.target_languages = choice.target_languages;

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    if (Object.keys(langPatch).length > 0) {
      await supabase
        .from("profiles")
        .update({ ...langPatch, updated_at: new Date().toISOString() })
        .eq("id", userId);
    }
    try {
      await supabase
        .from("user_profiles")
        .update({ onboarding_done: true })
        .eq("id", userId);
    } catch {
      // Graceful fallback if user_profiles migration has not run yet
    }
    if (typeof window !== "undefined") {
      const extKey = `lingflow_ext_prefs_${userId}`;
      const existing = readJson<Record<string, unknown>>(extKey, {});
      writeJson(extKey, {
        ...existing,
        ...langPatch,
        onboarding_done: true,
        ...(choice?.feeling ? { onboarding_feeling: choice.feeling } : {}),
      });
    }
    return;
  }

  const accounts = readJson<DemoAccount[]>(DEMO_USERS_KEY, []);
  const idx = accounts.findIndex((a) => a.id === userId);
  if (idx >= 0) {
    accounts[idx] = { ...accounts[idx], ...langPatch, onboarding_done: true };
    writeJson(DEMO_USERS_KEY, accounts);
  }
}

const LESSON_OPENED_KEY_PREFIX = "lektio_lesson_opened_at_v1_";

export function getLastOpenedMap(userId: string): Record<string, number> {
  if (typeof window === "undefined" || !userId) return {};
  return readJson<Record<string, number>>(`${LESSON_OPENED_KEY_PREFIX}${userId}`, {});
}

export function recordLessonOpened(userId: string, lessonId: string): void {
  if (typeof window === "undefined" || !userId || !lessonId) return;
  try {
    const map = getLastOpenedMap(userId);
    map[lessonId] = Date.now();
    writeJson(`${LESSON_OPENED_KEY_PREFIX}${userId}`, map);
  } catch {
    // ignore storage quota errors
  }
}

export async function listLessons(userId: string, languageCode: string): Promise<Lesson[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const PAGE = 1000;
    const all: Lesson[] = [];
    let from = 0;
    while (true) {
      const { data, error } = await supabase
        .from("lessons")
        .select("*")
        .eq("user_id", userId)
        .eq("language_code", languageCode)
        .order("created_at", { ascending: false })
        .range(from, from + PAGE - 1);
      if (error) {
        if (from > 0) {
          console.warn(`[listLessons] pagination stopped at offset ${from}:`, error.message);
        }
        break;
      }
      if (!data || data.length === 0) break;
      for (const row of data as Lesson[]) {
        all.push(isR2Pointer(row.content) ? { ...row, content: "" } : row);
      }
      if (data.length < PAGE) break;
      from += PAGE;
    }
    return all;
  }

  const all = readJson<Lesson[]>(DEMO_LESSONS_KEY, []);
  return all
    .filter((l) => l.user_id === userId && l.language_code === languageCode)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/**
 * Fast Library loader: fetches lightweight headers for ALL lessons (1000s of rows in ~200KB)
 * and full `content` only for the top 40 recent lessons (needed for Library vocab badges).
 * Avoids downloading 30-60MB of chapter text on every page refresh.
 */
export async function listLessonHeadersForLibrary(
  userId: string,
  languageCode: string
): Promise<Lesson[]> {
  if (!isSupabaseConfigured()) {
    return listLessons(userId, languageCode);
  }
  const supabase = getSupabaseBrowserClient()!;
  const PAGE = 1000;
  const headerTask = (async () => {
    // Count first so we can fetch pages with controlled concurrency instead of serial while(true).
    const { count, error: countErr } = await supabase
      .from("lessons")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("language_code", languageCode);

    if (countErr) {
      console.warn("[listLessonHeaders] count failed:", countErr.message);
      return [] as Lesson[];
    }
    const total = count ?? 0;
    if (total === 0) return [] as Lesson[];

    const offsets: number[] = [];
    for (let offset = 0; offset < total; offset += PAGE) {
      offsets.push(offset);
    }

    const all: Lesson[] = [];
    const CONCURRENCY = 5;
    for (let i = 0; i < offsets.length; i += CONCURRENCY) {
      const batch = offsets.slice(i, i + CONCURRENCY);
      const results = await Promise.all(
        batch.map((from) =>
          supabase
            .from("lessons")
            .select("id,user_id,language_code,title,source_url,audio_url,voice_id,word_count,created_at")
            .eq("user_id", userId)
            .eq("language_code", languageCode)
            .order("created_at", { ascending: false })
            .range(from, from + PAGE - 1)
        )
      );
      for (const res of results) {
        if (res.error) {
          console.warn("[listLessonHeaders] batch page failed:", res.error.message);
          continue;
        }
        if (res.data) {
          for (const row of res.data) {
            all.push({ ...(row as Omit<Lesson, "content">), content: "" });
          }
        }
      }
    }
    return all;
  })();

  const topContentTask = supabase
    .from("lessons")
    .select("id,content")
    .eq("user_id", userId)
    .eq("language_code", languageCode)
    .order("created_at", { ascending: false })
    .range(0, 39);

  const [headers, topRes] = await Promise.all([headerTask, topContentTask]);
  if (!topRes.error && Array.isArray(topRes.data)) {
    const contentById = new Map<string, string>();
    for (const row of topRes.data) {
      contentById.set(row.id as string, String(row.content || ""));
    }
    for (const item of headers) {
      const full = contentById.get(item.id);
      if (full !== undefined && !isR2Pointer(full)) item.content = full;
    }
  }
  return headers;
}

/**
 * Ultra-fast first-paint loader for Continue Studying: 1 parallel roundtrip
 * fetching the 40 newest lessons plus up to 24 recently-opened lesson IDs.
 */
export async function listRecentLessonsFast(
  userId: string,
  languageCode: string,
  recentOpenedIds: string[]
): Promise<Lesson[]> {
  if (!isSupabaseConfigured()) {
    return listLessons(userId, languageCode);
  }
  const supabase = getSupabaseBrowserClient()!;
  const cols = "id,user_id,language_code,title,source_url,audio_url,voice_id,word_count,created_at,content";
  const newestTask = supabase
    .from("lessons")
    .select(cols)
    .eq("user_id", userId)
    .eq("language_code", languageCode)
    .order("created_at", { ascending: false })
    .range(0, 39);

  const uniqIds = Array.from(new Set(recentOpenedIds.filter(Boolean))).slice(0, 24);
  const openedTask =
    uniqIds.length > 0
      ? supabase
          .from("lessons")
          .select(cols)
          .eq("user_id", userId)
          .eq("language_code", languageCode)
          .in("id", uniqIds)
      : Promise.resolve({ data: [] as Lesson[], error: null });

  const [newestRes, openedRes] = await Promise.all([newestTask, openedTask]);
  const byId = new Map<string, Lesson>();
  const pushRows = (rows: unknown) => {
    if (!Array.isArray(rows)) return;
    for (const raw of rows as Lesson[]) {
      if (!raw?.id || byId.has(raw.id)) continue;
      byId.set(raw.id, isR2Pointer(raw.content) ? { ...raw, content: "" } : raw);
    }
  };
  if (!openedRes.error) pushRows(openedRes.data);
  if (!newestRes.error) pushRows(newestRes.data);
  return Array.from(byId.values());
}

export async function getLessonById(lessonId: string): Promise<Lesson | null> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const { data } = await supabase.from("lessons").select("*").eq("id", lessonId).single();
    return data ? await hydrateLessonContent(data as Lesson) : null;
  }

  const all = readJson<Lesson[]>(DEMO_LESSONS_KEY, []);
  return all.find((l) => l.id === lessonId) ?? null;
}

export async function createLesson(params: {
  userId: string;
  languageCode: string;
  title: string;
  content: string;
  sourceUrl?: string | null;
  audioUrl?: string | null;
  voiceId?: string | null;
}): Promise<Lesson> {
  const lang = getLanguageConfig(params.languageCode);
  const wordCount = countWords(params.content, lang.bcp47);

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const trimmedContent = params.content.trim();
    const offloadId = crypto.randomUUID();
    const pointers = await offloadContentsToR2([{ id: offloadId, content: trimmedContent }]);
    const storedContent = pointers[offloadId] ?? trimmedContent;
    const { data, error } = await supabase
      .from("lessons")
      .insert({
        user_id: params.userId,
        language_code: params.languageCode,
        title: params.title.trim(),
        content: storedContent,
        source_url: params.sourceUrl ?? null,
        audio_url: params.audioUrl ?? null,
        word_count: wordCount,
        voice_id: params.voiceId || lang.voices[0]?.id || null,
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message || "Failed to create lesson");
    return { ...(data as Lesson), content: trimmedContent };
  }

  const lesson: Lesson = {
    id: crypto.randomUUID(),
    user_id: params.userId,
    language_code: params.languageCode,
    title: params.title.trim(),
    content: params.content.trim(),
    source_url: params.sourceUrl ?? null,
    audio_url: params.audioUrl ?? null,
    word_count: wordCount,
    voice_id: params.voiceId || lang.voices[0]?.id || null,
    created_at: new Date().toISOString(),
  };

  const all = readJson<Lesson[]>(DEMO_LESSONS_KEY, []);
  all.unshift(lesson);
  try {
    writeJson(DEMO_LESSONS_KEY, all);
  } catch {
    // Trim oldest lessons if localStorage quota is exceeded so the newly opened lesson always saves
    const trimmed = all.slice(0, Math.max(1, Math.min(all.length - 1, 30)));
    try {
      writeJson(DEMO_LESSONS_KEY, trimmed);
    } catch {
      writeJson(DEMO_LESSONS_KEY, [lesson]);
    }
  }
  return lesson;
}

interface StoredUserCourse extends CourseRecord {
  user_id: string;
}

export function listSavedCourses(userId: string, languageCode: string): CourseRecord[] {
  const all = readJson<StoredUserCourse[]>(DEMO_COURSES_KEY, []);
  return all
    .filter((c) => c.user_id === userId && c.language_code === languageCode)
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
}

export function getSavedCourse(
  userId: string,
  languageCode: string,
  slug: string
): CourseRecord | null {
  const all = readJson<StoredUserCourse[]>(DEMO_COURSES_KEY, []);
  return (
    all.find(
      (c) => c.user_id === userId && c.language_code === languageCode && c.slug === slug
    ) ?? null
  );
}

function getCourseBodyCacheKey(userId: string, languageCode: string, slug: string): string {
  return `lektio_course_body_v1_${userId}_${languageCode}_${slug}`;
}

function compactCourseForLocalStorage(userId: string, course: CourseRecord): StoredUserCourse {
  const repSet = new Set(pickRepresentativeChapterIndices(course.chapters));
  if (repSet.size === 0) {
    const firstNonEmpty = course.chapters.findIndex((ch) => (ch.content || "").trim().length > 0);
    if (firstNonEmpty >= 0) repSet.add(firstNonEmpty);
  }
  return {
    ...course,
    user_id: userId,
    created_at: course.created_at || new Date().toISOString(),
    chapters: course.chapters.map((ch, idx) => ({
      num: ch.num,
      title: ch.title,
      wordCount: ch.wordCount,
      audioUrl: ch.audioUrl ?? null,
      level: ch.level,
      shortLevel: ch.shortLevel,
      likes: ch.likes,
      content: repSet.has(idx) && ch.content ? ch.content.slice(0, 1200) : "",
    })),
  };
}

export function saveUserCourse(userId: string, course: CourseRecord): CourseRecord {
  const all = readJson<StoredUserCourse[]>(DEMO_COURSES_KEY, []);
  const record: StoredUserCourse = {
    ...course,
    user_id: userId,
    created_at: course.created_at || new Date().toISOString(),
  };

  // Persist full chapter bodies in IndexedDB so localStorage NEVER blows the 5MB quota
  if (typeof window !== "undefined" && record.chapters.some((ch) => ch.content && ch.content.trim())) {
    void setKvCache(
      getCourseBodyCacheKey(userId, course.language_code, course.slug),
      record.chapters
    );
  }

  // Store only lightweight metadata (first-chapter 400-char preview) in localStorage
  const compactRecord = compactCourseForLocalStorage(userId, record);
  const idx = all.findIndex(
    (c) =>
      c.user_id === userId &&
      c.language_code === course.language_code &&
      c.slug === course.slug
  );
  if (idx >= 0) {
    all[idx] = compactRecord;
  } else {
    all.unshift(compactRecord);
  }
  try {
    writeJson(DEMO_COURSES_KEY, all);
  } catch {
    // Never truncate or discard existing user courses on localStorage quota errors
  }
  return record;
}

export function deleteUserCourse(userId: string, languageCode: string, slug: string): void {
  const all = readJson<StoredUserCourse[]>(DEMO_COURSES_KEY, []);
  writeJson(
    DEMO_COURSES_KEY,
    all.filter(
      (c) => !(c.user_id === userId && c.language_code === languageCode && c.slug === slug)
    )
  );
}

/**
 * Reconstruct user-imported courses from cloud Supabase `lessons` rows when switching
 * domains/devices (where localStorage DEMO_COURSES_KEY is empty).
 */
const SEEDED_PRELOADED_BOOK_SLUGS = new Set([
  "gutenberg-21",
  "gutenberg-120",
  "gutenberg-31173",
  "gutenberg-13507",
]);

export function hydrateSavedCoursesFromLessons(
  userId: string,
  languageCode: string,
  lessons: Lesson[]
): CourseRecord[] {
  const builtInSlugs = new Set<string>([
    ...getGradedCoursesForLang(languageCode).map((c) => c.slug),
    ...getPreloadedBooksForLang(languageCode).map((c) => c.slug),
    ...SEEDED_PRELOADED_BOOK_SLUGS,
  ]);
  const isSharedCatalogSlug = (slug: string) =>
    slug.startsWith("pack-") || slug.startsWith("circle-");
  const localCourses = listSavedCourses(userId, languageCode).filter(
    (c) => !builtInSlugs.has(c.slug) && !isSharedCatalogSlug(c.slug)
  );
  const localBySlug = new Map<string, CourseRecord>();
  for (const c of localCourses) {
    localBySlug.set(c.slug, c);
  }

  const grouped = new Map<
    string,
    Array<{ num: string; lesson: Lesson; coverImageUrl?: string }>
  >();
  for (const lesson of lessons) {
    if (lesson.language_code !== languageCode) continue;
    const parsed = parseCourseSourceUrl(lesson.source_url);
    if (!parsed) continue;
    if (builtInSlugs.has(parsed.courseSlug) || isSharedCatalogSlug(parsed.courseSlug)) continue;
    const arr = grouped.get(parsed.courseSlug) || [];
    arr.push({ num: parsed.chapterNum, lesson, coverImageUrl: parsed.coverImageUrl });
    grouped.set(parsed.courseSlug, arr);
  }

  if (grouped.size === 0) {
    const dedupedLocal = new Map<string, CourseRecord>();
    for (const c of localCourses) {
      const key = getCourseDedupeKey(c.title) || c.slug;
      const prev = dedupedLocal.get(key);
      if (
        !prev ||
        c.chapters.length > prev.chapters.length ||
        (c.chapters.length === prev.chapters.length && Boolean(c.coverImageUrl) && !prev.coverImageUrl)
      ) {
        dedupedLocal.set(key, c);
      }
    }
    return Array.from(dedupedLocal.values());
  }

  const updatedLocal = new Map<string, CourseRecord>(localBySlug);
  const reconstructed: CourseRecord[] = [];
  for (const [slug, items] of grouped.entries()) {
    const existingLocal = localBySlug.get(slug);
    // Only keep existing local record when cloud chapter count & boundary titles still match;
    // otherwise rebuild from cloud (e.g., after EPUB front-matter cleanup reduces 49->45 or 60->26 chapters).
    const sortedCloudNums = [...items]
      .sort((a, b) => a.num.localeCompare(b.num, undefined, { numeric: true, sensitivity: "base" }))
      .map((it) => it.num);
    const localNumsMatch =
      existingLocal &&
      items.length === existingLocal.chapters.length &&
      sortedCloudNums.every((n, i) => String(existingLocal.chapters[i]?.num) === n);
    if (localNumsMatch) {
      const existingSampleChars = existingLocal.chapters.reduce(
        (sum, ch) => sum + (ch.content || "").trim().length,
        0
      );
      if (existingSampleChars < 600) {
        const contentByNum = new Map<string, string>();
        for (const it of items) {
          if (it.lesson.content && it.lesson.content.trim()) {
            contentByNum.set(it.num, it.lesson.content);
          }
        }
        if (contentByNum.size > 0) {
          const patchedChapters = existingLocal.chapters.map((ch) => {
            const filled = contentByNum.get(ch.num);
            return filled && !(ch.content || "").trim() ? { ...ch, content: filled } : ch;
          });
          updatedLocal.set(slug, { ...existingLocal, chapters: patchedChapters });
        }
      }
      continue;
    }

    items.sort((a, b) =>
      a.num.localeCompare(b.num, undefined, { numeric: true, sensitivity: "base" })
    );
    const firstCover =
      items.find((it) => it.coverImageUrl)?.coverImageUrl ?? existingLocal?.coverImageUrl ?? null;
    const firstTitle = items[0]?.lesson.title || slug;
    const dashIdx = firstTitle.indexOf(" — ");
    const courseTitle =
      existingLocal?.title ||
      (dashIdx > 0
        ? firstTitle.slice(0, dashIdx).trim()
        : slug
            .replace(/^(?:pack-[a-z]{2}-private-(?:lq-)?|private-(?:lq-)?|lingq-private-|circle-|inbox-)/i, "")
            .replace(/-[a-z0-9]{4,8}$/i, "")
            .replace(/[-_]+/g, " ")
            .trim() || firstTitle);

    const chapters = items.map(({ num, lesson }) => {
      const idx = lesson.title.indexOf(" — ");
      const chTitle = idx > 0 ? lesson.title.slice(idx + 3).trim() : lesson.title;
      return {
        num,
        title: chTitle,
        content: lesson.content,
        audioUrl: lesson.audio_url ?? null,
        wordCount: lesson.word_count,
      };
    });

    const course: CourseRecord = {
      slug,
      language_code: languageCode,
      title: courseTitle,
      author: existingLocal?.author || "Imported Course",
      description: `${chapters.length} chapters synced from cloud library`,
      level: existingLocal?.level || "Intermediate 1",
      shortLevel: existingLocal?.shortLevel || "Int 1",
      sourceType: "original",
      coverImageUrl: firstCover,
      tags: existingLocal?.tags || ["Imported"],
      chapters,
      created_at: existingLocal?.created_at || items[0]?.lesson.created_at || new Date().toISOString(),
    };
    if (existingLocal) {
      updatedLocal.set(slug, course);
    } else {
      reconstructed.push(course);
    }
  }

  // Merge & dedupe by normalized title (prefer more chapters, then having a cover)
  const dedupedMap = new Map<string, CourseRecord>();
  for (const c of [...reconstructed, ...updatedLocal.values()]) {
    const key = getCourseDedupeKey(c.title) || c.slug;
    const prev = dedupedMap.get(key);
    if (
      !prev ||
      c.chapters.length > prev.chapters.length ||
      (c.chapters.length === prev.chapters.length && Boolean(c.coverImageUrl) && !prev.coverImageUrl)
    ) {
      dedupedMap.set(key, c);
    }
  }
  const mergedAll = Array.from(dedupedMap.values());

  // Persist ALL courses in a single compact write (strip heavy chapter bodies so localStorage NEVER blows 5MB quota!)
  try {
    const existingOtherUsers = readJson<StoredUserCourse[]>(DEMO_COURSES_KEY, []).filter(
      (c) => !(c.user_id === userId && c.language_code === languageCode)
    );
    const compactCurrent: StoredUserCourse[] = mergedAll.map((c) =>
      compactCourseForLocalStorage(userId, c)
    );
    writeJson(DEMO_COURSES_KEY, [...compactCurrent, ...existingOtherUsers]);
  } catch {
    // Never truncate the in-memory returned list on storage quota errors
  }

  return mergedAll;
}

/**
 * Fast single-course loader: fetches all full lesson rows belonging to one course slug
 * directly from Supabase (~10-30 rows) without downloading the entire library.
 */
export async function loadCourseLessonsFromCloud(
  userId: string,
  languageCode: string,
  courseSlug: string
): Promise<Lesson[]> {
  if (!isSupabaseConfigured()) {
    const local = await listLessons(userId, languageCode);
    const prefix = `lingflow://course/${courseSlug}/`;
    return local.filter((l) => l.source_url?.startsWith(prefix));
  }
  const supabase = getSupabaseBrowserClient()!;
  const prefix = `lingflow://course/${courseSlug}/`;
  const { data, error } = await supabase
    .from("lessons")
    .select("*")
    .eq("user_id", userId)
    .eq("language_code", languageCode)
    .like("source_url", `${prefix}%`);
  if (error || !data) {
    return [];
  }
  return hydrateLessonContents(data as Lesson[]);
}

/**
 * Hydrate empty chapter bodies for a course (both `saved` and `circle-*` courses)
 * by querying Supabase `lessons` via exact slug, stripped base slug, or book title match.
 */
export async function hydrateCourseChaptersFromCloud(
  userId: string,
  languageCode: string,
  course: CourseRecord
): Promise<{ chapters: CourseChapter[]; matchedLessons: Lesson[] }> {
  const hasMissing = course.chapters.some((ch) => !ch.content || !ch.content.trim());
  if (!hasMissing) return { chapters: course.chapters, matchedLessons: [] };

  let cloudRows = await loadCourseLessonsFromCloud(userId, languageCode, course.slug);

  // Fallback for `circle-*` courses whose original lessons were imported under a different slug
  // (or when only 1 chapter exists under `course.slug` while chapters 02+ live under the original slug/title)
  const expectedUniqueCount = new Set(course.chapters.map((ch) => String(ch.num))).size;
  const seenRowIds = new Set(cloudRows.map((r) => r.id));
  const mergeRows = (rows: Lesson[]) => {
    for (const r of rows) {
      if (!seenRowIds.has(r.id)) {
        seenRowIds.add(r.id);
        cloudRows.push(r);
      }
    }
  };

  if (cloudRows.length < expectedUniqueCount && isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const strippedSlug = course.slug
      .replace(/^circle-/i, "")
      .replace(/-[a-z0-9]{6,10}$/i, "");
    const cleanTitle = course.title
      .replace(/^\d+[\s._-]+/, "")
      .replace(/\([^)]*\)/g, "")
      .trim();

    if (strippedSlug.length >= 4) {
      const { data } = await supabase
        .from("lessons")
        .select("*")
        .eq("user_id", userId)
        .eq("language_code", languageCode)
        .ilike("source_url", `%${strippedSlug}%`)
        .limit(80);
      if (Array.isArray(data) && data.length > 0) {
        mergeRows(data as Lesson[]);
      }
    }

    if (cloudRows.length < expectedUniqueCount && cleanTitle.length >= 3) {
      const prefixToken = cleanTitle.slice(0, 32).replace(/[%_]/g, "");
      const { data } = await supabase
        .from("lessons")
        .select("*")
        .eq("user_id", userId)
        .eq("language_code", languageCode)
        .ilike("title", `%${prefixToken}%`)
        .limit(80);
      if (Array.isArray(data) && data.length > 0) {
        mergeRows(data as Lesson[]);
      }
    }
  }

  if (cloudRows.length === 0) {
    return { chapters: course.chapters, matchedLessons: [] };
  }
  cloudRows = await hydrateLessonContents(cloudRows);

  const bySource = new Map<string, Lesson>();
  const byTitleNorm = new Map<string, Lesson>();
  const byChapterNum = new Map<string, Lesson>();
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ").trim();

  for (const row of cloudRows) {
    if (!row.content || !row.content.trim()) continue;
    if (row.source_url) {
      const baseKey = stripSourceUrlQuery(row.source_url);
      const prev = bySource.get(baseKey);
      if (!prev || (row.word_count || 0) > (prev.word_count || 0)) {
        bySource.set(baseKey, row);
      }
      const numMatch = /\/([^/?#]+)(?:\?.*)?$/.exec(row.source_url);
      if (numMatch?.[1]) {
        const numKey = decodeURIComponent(numMatch[1]);
        const prevNum = byChapterNum.get(numKey);
        if (!prevNum || (row.word_count || 0) > (prevNum.word_count || 0)) {
          byChapterNum.set(numKey, row);
        }
      }
    }
    const nt = norm(row.title || "");
    if (nt) {
      const prevT = byTitleNorm.get(nt);
      if (!prevT || (row.word_count || 0) > (prevT.word_count || 0)) {
        byTitleNorm.set(nt, row);
      }
    }
  }

  const hydratedChapters = course.chapters.map((ch) => {
    if (ch.content && ch.content.trim()) return ch;
    const exactSource = bySource.get(buildCourseSourceUrl(course.slug, ch.num));
    const numHit = byChapterNum.get(String(ch.num));
    const titleHit =
      byTitleNorm.get(norm(ch.title || "")) ||
      byTitleNorm.get(norm(`${course.title} ${ch.title || ""}`));
    const matched = exactSource || numHit || titleHit;
    if (matched && matched.content && matched.content.trim()) {
      return {
        ...ch,
        content: matched.content,
        wordCount: matched.word_count || ch.wordCount,
        audioUrl: matched.audio_url ?? ch.audioUrl ?? null,
      };
    }
    return ch;
  });

  return { chapters: hydratedChapters, matchedLessons: cloudRows };
}

export async function openOrCreateCourseChapter(params: {
  userId: string;
  course: CourseRecord;
  chapterNum: string;
  voiceId?: string | null;
}): Promise<Lesson> {
  const chapter =
    params.course.chapters.find((ch) => ch.num === params.chapterNum) ||
    params.course.chapters[0];
  if (!chapter) {
    throw new Error("Course has no chapters");
  }

  const sourceUrl = buildCourseSourceUrl(params.course.slug, chapter.num);

  // Fast single-row lookup when Supabase is configured (avoids downloading 30-60MB full library).
  // Match ignoring query params (e.g. ?cover=...) and pick the row with the largest word_count.
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const { data } = await supabase
      .from("lessons")
      .select("*")
      .eq("user_id", params.userId)
      .eq("language_code", params.course.language_code)
      .like("source_url", `${sourceUrl}%`)
      .order("word_count", { ascending: false })
      .limit(10);
    if (Array.isArray(data)) {
      const exact = (data as Lesson[]).find(
        (row) => stripSourceUrlQuery(row.source_url) === sourceUrl && row.content?.trim()
      );
      if (exact) return (await hydrateLessonContent(exact)) ?? exact;
    }
  } else {
    const existingLessons = await listLessons(params.userId, params.course.language_code);
    const matches = existingLessons
      .filter((l) => stripSourceUrlQuery(l.source_url) === sourceUrl && l.content?.trim())
      .sort((a, b) => (b.word_count || 0) - (a.word_count || 0));
    if (matches[0]) return matches[0];
  }

  let resolvedContent = chapter.content;
  let resolvedAudio = chapter.audioUrl ?? null;

  // Fallback 1: load full chapter bodies from IndexedDB cache (written by saveUserCourse)
  if ((!resolvedContent || !resolvedContent.trim()) && typeof window !== "undefined") {
    try {
      const cachedChapters = await getKvCache<CourseChapter[]>(
        getCourseBodyCacheKey(params.userId, params.course.language_code, params.course.slug)
      );
      const cachedCh = cachedChapters?.find((c) => c.num === chapter.num);
      if (cachedCh?.content && cachedCh.content.trim()) {
        resolvedContent = cachedCh.content;
        resolvedAudio = cachedCh.audioUrl ?? resolvedAudio;
      }
    } catch {
      // fall through to cloud hydration
    }
  }

  // Fallback 2: hydrate from cloud lessons if chapter content is still empty (e.g., circle-shared books)
  if (!resolvedContent || !resolvedContent.trim()) {
    const hydrated = await hydrateCourseChaptersFromCloud(
      params.userId,
      params.course.language_code,
      params.course
    );
    const hydratedCh = hydrated.chapters.find((c) => c.num === chapter.num);
    if (hydratedCh?.content && hydratedCh.content.trim()) {
      resolvedContent = hydratedCh.content;
      resolvedAudio = hydratedCh.audioUrl ?? resolvedAudio;
    }
  }

  if (!resolvedContent || !resolvedContent.trim()) {
    throw new Error("该章节正文尚未同步到本地或云端（内容为空），请重新导入或刷新后重试。");
  }

  const displayTitle =
    params.course.sourceType === "gutenberg"
      ? `${params.course.title} — ${chapter.title}`
      : chapter.title;

  return createLesson({
    userId: params.userId,
    languageCode: params.course.language_code,
    title: displayTitle,
    content: resolvedContent,
    sourceUrl,
    audioUrl: resolvedAudio,
    voiceId: params.voiceId,
  });
}

const seedingLocks = new Set<string>();

const DEDUP_COOLDOWN_MS = 24 * 60 * 60_000;

/**
 * Removes any duplicate lessons (same source_url or identical title in same language)
 * that may have been created by React StrictMode double-effect invocation.
 * Throttled to run at most once per 24h per (userId, languageCode) to keep Library mounts fast.
 */
export async function deduplicateUserLessons(
  userId: string,
  languageCode: string,
  options?: { force?: boolean }
): Promise<Lesson[]> {
  const rows = await listLessonHeadersForLibrary(userId, languageCode);
  const tsKey = `lektio_dedup_lessons_ts_v1_${userId}_${languageCode}`;
  if (!options?.force && typeof window !== "undefined") {
    try {
      const lastRun = Number(window.localStorage.getItem(tsKey) || "0");
      if (lastRun > 0 && Date.now() - lastRun < DEDUP_COOLDOWN_MS) {
        return rows;
      }
    } catch {
      // ignore storage errors
    }
  }

  const seenKeys = new Set<string>();
  const kept: Lesson[] = [];
  const toDelete: string[] = [];

  for (const l of rows) {
    const key = l.source_url ? `url:${l.source_url}` : `title:${l.title.trim().toLowerCase()}`;
    if (seenKeys.has(key)) {
      toDelete.push(l.id);
    } else {
      seenKeys.add(key);
      kept.push(l);
    }
  }

  if (toDelete.length > 0) {
    if (isSupabaseConfigured()) {
      const supabase = getSupabaseBrowserClient()!;
      const CHUNK = 200;
      for (let i = 0; i < toDelete.length; i += CHUNK) {
        const chunk = toDelete.slice(i, i + CHUNK);
        const { error } = await supabase.from("lessons").delete().in("id", chunk);
        if (error) {
          console.warn("[deduplicateUserLessons] batch delete failed:", error.message);
        }
      }
    } else {
      const delSet = new Set(toDelete);
      const all = readJson<Lesson[]>(DEMO_LESSONS_KEY, []);
      writeJson(
        DEMO_LESSONS_KEY,
        all.filter((l) => !delSet.has(l.id))
      );
    }
  }

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(tsKey, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  }
  return kept;
}

/**
 * Automatically pre-imports a rich starter shelf (Graded Series Ch.1 across levels,
 * Classic Book Ch.1, and Wikipedia articles) the first time a user opens EN or ES,
 * so the Library is immediately ready to click and study with zero manual importing.
 */
export async function ensureStarterLibrarySeeded(
  userId: string,
  languageCode: string
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const shortLang = languageCode.split("-")[0].toLowerCase();
  if (shortLang !== "en" && shortLang !== "es") return false;

  const seedFlagKey = `lingflow_seeded_v2_${userId}_${shortLang}`;
  if (window.localStorage.getItem(seedFlagKey) === "1" || seedingLocks.has(seedFlagKey)) {
    return false;
  }
  // Lock synchronously BEFORE any await to prevent React 19 StrictMode double-seeding
  seedingLocks.add(seedFlagKey);
  window.localStorage.setItem(seedFlagKey, "1");

  const existing = await listLessons(userId, languageCode);
  const existingUrls = new Set(existing.map((l) => l.source_url).filter(Boolean));
  const existingTitles = new Set(existing.map((l) => l.title));

  // Built-in corpus is fetched on demand (kept out of the JS bundle)
  await ensurePreloadedCatalog(shortLang);

  const toCreate: { title: string; content: string; sourceUrl: string; audioUrl?: string | null }[] = [];

  // 1. Seed Chapter 1 of every Graded Series course (EN: Beg1..Adv1; ES: Beg1..Int1)
  const graded = getGradedCoursesForLang(shortLang);
  for (const course of graded) {
    const ch1 = course.chapters[0];
    if (!ch1) continue;
    const sourceUrl = buildCourseSourceUrl(course.slug, ch1.num);
    if (!existingUrls.has(sourceUrl) && !existingTitles.has(ch1.title)) {
      toCreate.push({ title: ch1.title, content: ch1.content, sourceUrl, audioUrl: ch1.audioUrl ?? null });
    }
  }

  // NOTE: Do NOT seed preloaded public-domain books (e.g. Treasure Island, Aesop's Fables)
  // into a new user's private lessons table — they are already browsable from the catalog
  // and must never appear inside "My Imported Courses".

  // 2. Seed 2 preloaded Wikipedia articles
  const preloadedArticles = getPreloadedArticlesForLang(shortLang).slice(0, 2);
  for (const art of preloadedArticles) {
    const sourceUrl = `lingflow://wiki/${art.source}/${encodeURIComponent(art.title)}`;
    const title = `${art.title} (${art.sourceLabel})`;
    if (!existingUrls.has(sourceUrl) && !existingTitles.has(title)) {
      toCreate.push({ title, content: art.content, sourceUrl });
    }
  }

  // Create in reverse order so Beg 1 appears right at the top of Continue Studying
  for (const item of [...toCreate].reverse()) {
    await createLesson({
      userId,
      languageCode,
      title: item.title,
      content: item.content,
      sourceUrl: item.sourceUrl,
      audioUrl: item.audioUrl ?? null,
    });
  }

  window.localStorage.setItem(seedFlagKey, "1");
  return toCreate.length > 0;
}

export async function createSampleLesson(userId: string, languageCode: string): Promise<Lesson> {
  const lang = getLanguageConfig(languageCode);
  return createLesson({
    userId,
    languageCode,
    title: lang.sampleTitle,
    content: lang.sampleContent,
  });
}

export async function deleteLesson(lessonId: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const { data: existing } = await supabase
      .from("lessons")
      .select("content")
      .eq("id", lessonId)
      .maybeSingle();
    const { error } = await supabase.from("lessons").delete().eq("id", lessonId);
    if (error) throw new Error(error.message);
    if (existing?.content && isR2Pointer(existing.content)) {
      void deleteR2ContentByPointer(existing.content);
    }
    return;
  }
  const all = readJson<Lesson[]>(DEMO_LESSONS_KEY, []);
  writeJson(
    DEMO_LESSONS_KEY,
    all.filter((l) => l.id !== lessonId)
  );
}

const VOCAB_MAP_MEM_TTL_MS = 60_000;
const vocabMapMemCache = new Map<
  string,
  { ts: number; lastSyncedAt: string; data: Record<string, VocabItem> }
>();

export async function getVocabMap(
  userId: string,
  languageCode: string,
  options?: { forceRefresh?: boolean }
): Promise<Record<string, VocabItem>> {
  const map: Record<string, VocabItem> = {};
  const cacheKey = `${userId}::${languageCode}`;

  if (isSupabaseConfigured()) {
    const cached = vocabMapMemCache.get(cacheKey);
    if (!options?.forceRefresh && cached) {
      if (Date.now() - cached.ts < VOCAB_MAP_MEM_TTL_MS) {
        return { ...cached.data };
      }
      // Incremental delta sync: fetch only rows updated since lastSyncedAt instead of re-downloading 14k+ rows.
      const supabase = getSupabaseBrowserClient()!;
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return { ...cached.data };

      const deltaRes = await supabase
        .from("user_vocab")
        .select(
          "id,user_id,language_code,term,normalized_term,is_phrase,status,meaning,phonetic,context_sentence,next_review_at,updated_at"
        )
        .eq("user_id", userId)
        .eq("language_code", languageCode)
        .gt("updated_at", cached.lastSyncedAt);

      if (!deltaRes.error && Array.isArray(deltaRes.data)) {
        const nextData = { ...cached.data };
        let newestTs = cached.lastSyncedAt;
        for (const row of deltaRes.data as VocabItem[]) {
          nextData[row.normalized_term] = row;
          if (row.updated_at && row.updated_at > newestTs) {
            newestTs = row.updated_at;
          }
        }
        vocabMapMemCache.set(cacheKey, {
          ts: Date.now(),
          lastSyncedAt: newestTs,
          data: nextData,
        });
        return { ...nextData };
      }
    }

    const supabase = getSupabaseBrowserClient()!;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) return map;

    const PAGE = 1000;
    // Fast count query first so we can fetch all pages concurrently (6x faster for 14k+ vocab!)
    const { count, error: countErr } = await supabase
      .from("user_vocab")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("language_code", languageCode);

    if (countErr) {
      if (countErr.code === "42501" || /permission denied/i.test(countErr.message)) return map;
      throw new Error(countErr.message);
    }
    const total = count ?? 0;
    if (total === 0) return map;

    const pageOffsets: number[] = [];
    for (let offset = 0; offset < total; offset += PAGE) {
      pageOffsets.push(offset);
    }

    // Fetch in concurrent batches of 6
    const CONCURRENCY = 6;
    let newestTs = "";
    for (let i = 0; i < pageOffsets.length; i += CONCURRENCY) {
      const batch = pageOffsets.slice(i, i + CONCURRENCY);
      const results = await Promise.all(
        batch.map((from) =>
          supabase
            .from("user_vocab")
            .select(
              "id,user_id,language_code,term,normalized_term,is_phrase,status,meaning,phonetic,context_sentence,next_review_at,updated_at"
            )
            .eq("user_id", userId)
            .eq("language_code", languageCode)
            .range(from, from + PAGE - 1)
        )
      );
      for (const res of results) {
        if (res.error) {
          if (res.error.code === "42501" || /permission denied/i.test(res.error.message)) return map;
          throw new Error(res.error.message);
        }
        if (res.data) {
          for (const row of res.data as VocabItem[]) {
            map[row.normalized_term] = row;
            if (row.updated_at && row.updated_at > newestTs) {
              newestTs = row.updated_at;
            }
          }
        }
      }
    }
    vocabMapMemCache.set(cacheKey, {
      ts: Date.now(),
      lastSyncedAt: newestTs || new Date().toISOString(),
      data: { ...map },
    });
    return map;
  }

  const all = readJson<VocabItem[]>(DEMO_VOCAB_KEY, []);
  for (const row of all) {
    if (row.user_id === userId && row.language_code === languageCode) {
      map[row.normalized_term] = row;
    }
  }
  return map;
}

// ---------- Instant-paint local snapshot cache (SWR for 0ms reload) ----------
const PROFILE_SNAPSHOT_KEY = "lektio_profile_snapshot_v1";

export function readCachedProfile(): UserProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PROFILE_SNAPSHOT_KEY);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

export function writeCachedProfile(profile: UserProfile | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!profile) window.localStorage.removeItem(PROFILE_SNAPSHOT_KEY);
    else window.localStorage.setItem(PROFILE_SNAPSHOT_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota
  }
}

export interface LibrarySnapshot {
  lessons: Lesson[];
  vocabStatusMap: Record<string, VocabStatus>;
  savedAt: number;
}

export function readLibrarySnapshot(userId: string, langCode: string): LibrarySnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`lektio_lib_snap_v1_${userId}_${langCode}`);
    return raw ? (JSON.parse(raw) as LibrarySnapshot) : null;
  } catch {
    return null;
  }
}

export function promoteLessonInLibrarySnapshot(userId: string, lesson: Lesson): void {
  if (typeof window === "undefined" || !userId || !lesson?.id || !lesson.language_code) return;
  try {
    const key = `lektio_lib_snap_v1_${userId}_${lesson.language_code}`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return;
    const snap = JSON.parse(raw) as LibrarySnapshot;
    if (!snap || !Array.isArray(snap.lessons)) return;
    const compact: Lesson = {
      ...lesson,
      content: (lesson.content || "").slice(0, 2600),
    };
    const nextLessons = [compact, ...snap.lessons.filter((l) => l.id !== lesson.id)].slice(0, 50);
    window.localStorage.setItem(
      key,
      JSON.stringify({ ...snap, lessons: nextLessons, savedAt: Date.now() })
    );
  } catch {
    // ignore quota errors
  }
}

export function writeLibrarySnapshot(
  userId: string,
  langCode: string,
  lessons: Lesson[],
  vocabMap: Record<string, VocabItem>
): void {
  if (typeof window === "undefined") return;
  try {
    // Prioritize recently opened lessons so Continue Studying paints the exact top 50 in 0ms
    const openedMap = getLastOpenedMap(userId);
    const prioritized = [...lessons].sort((a, b) => {
      const ta = openedMap[a.id] ?? 0;
      const tb = openedMap[b.id] ?? 0;
      if (tb !== ta) return tb - ta;
      return b.created_at.localeCompare(a.created_at);
    });
    const compactLessons = prioritized.slice(0, 50).map((l) => ({
      ...l,
      content: l.content.slice(0, 2600),
    }));
    const vocabStatusMap: Record<string, VocabStatus> = {};
    for (const [k, v] of Object.entries(vocabMap)) {
      vocabStatusMap[k] = v.status;
    }
    window.localStorage.setItem(
      `lektio_lib_snap_v1_${userId}_${langCode}`,
      JSON.stringify({ lessons: compactLessons, vocabStatusMap, savedAt: Date.now() })
    );
  } catch {
    // ignore quota errors
  }
}

export interface BulkVocabImportEntry {
  term: string;
  normalized_term?: string;
  is_phrase?: boolean;
  status: VocabStatus;
  meaning?: string;
  phonetic?: string;
  context_sentence?: string;
  next_review_at?: string | null;
}

export async function bulkImportVocabItems(params: {
  userId: string;
  languageCode: string;
  entries: BulkVocabImportEntry[];
  onProgress?: (done: number, total: number) => void;
}): Promise<{ imported: number; failedBatches: number; lastError?: string }> {
  const now = new Date().toISOString();
  // Deduplicate by normalized_term (later entries win only if they carry richer info)
  const dedup = new Map<string, VocabItem>();
  for (const raw of params.entries) {
    const term = raw.term.trim();
    if (!term) continue;
    const norm = normalizeTerm(raw.normalized_term || term);
    if (!norm) continue;
    const existing = dedup.get(norm);
    if (existing && existing.meaning && !raw.meaning) continue;
    dedup.set(norm, {
      user_id: params.userId,
      language_code: params.languageCode,
      term,
      normalized_term: norm,
      is_phrase: Boolean(raw.is_phrase || /\s/.test(term)),
      status: raw.status,
      meaning: (raw.meaning || "").trim(),
      phonetic: (raw.phonetic || "").trim(),
      context_sentence: (raw.context_sentence || "").trim(),
      next_review_at: raw.next_review_at ?? computeNextReviewAt(raw.status),
      updated_at: now,
    });
  }

  const items = Array.from(dedup.values());
  const total = items.length;
  if (total === 0) return { imported: 0, failedBatches: 0 };

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const BATCH = 400;
    let imported = 0;
    let failedBatches = 0;
    let lastError: string | undefined;

    for (let i = 0; i < total; i += BATCH) {
      const slice = items.slice(i, i + BATCH).map((it) => ({
        user_id: it.user_id,
        language_code: it.language_code,
        term: it.term,
        normalized_term: it.normalized_term,
        is_phrase: Boolean(it.is_phrase),
        status: it.status,
        meaning: it.meaning,
        phonetic: it.phonetic,
        context_sentence: it.context_sentence,
        next_review_at: it.next_review_at ?? null,
        updated_at: now,
      }));
      const { error } = await supabase
        .from("user_vocab")
        .upsert(slice, { onConflict: "user_id,language_code,normalized_term" });
      if (error) {
        failedBatches++;
        lastError = error.message;
      } else {
        imported += slice.length;
      }
      params.onProgress?.(Math.min(i + slice.length, total), total);
    }
    return { imported, failedBatches, lastError };
  }

  // Local Demo fallback
  const existingAll = readJson<VocabItem[]>(DEMO_VOCAB_KEY, []);
  const byKey = new Map<string, VocabItem>();
  for (const row of existingAll) {
    byKey.set(`${row.user_id}::${row.language_code}::${row.normalized_term}`, row);
  }
  for (const it of items) {
    byKey.set(`${it.user_id}::${it.language_code}::${it.normalized_term}`, it);
  }
  writeJson(DEMO_VOCAB_KEY, Array.from(byKey.values()));
  params.onProgress?.(total, total);
  return { imported: total, failedBatches: 0 };
}

export async function bulkImportPrivateCourses(params: {
  userId: string;
  courses: CourseRecord[];
  onProgress?: (done: number, total: number) => void;
}): Promise<{ coursesCount: number; lessonsAdded: number; error?: string }> {
  const total = params.courses.length;
  for (let i = 0; i < total; i++) {
    saveUserCourse(params.userId, params.courses[i]);
    params.onProgress?.(i + 1, total);
  }
  // Only store course catalog metadata & chapters locally; individual chapters are
  // created on demand in Supabase `lessons` when opened via `openOrCreateCourseChapter`.
  return { coursesCount: total, lessonsAdded: 0 };
}

function computeNextReviewAt(status: VocabStatus): string | null {
  const now = Date.now();
  const hoursByStatus: Record<number, number> = {
    1: 4,      // 4 hours
    2: 24,     // 1 day
    3: 72,     // 3 days
    4: 168,    // 7 days
  };
  const h = hoursByStatus[status];
  if (!h) return null;
  return new Date(now + h * 3600 * 1000).toISOString();
}

export async function upsertVocabItem(
  userId: string,
  item: Omit<VocabItem, "user_id" | "normalized_term"> & { normalized_term?: string }
): Promise<VocabItem> {
  const normalized = normalizeTerm(item.normalized_term || item.term);
  const fullItem: VocabItem = {
    ...item,
    user_id: userId,
    normalized_term: normalized,
    next_review_at: item.next_review_at ?? computeNextReviewAt(item.status),
    updated_at: new Date().toISOString(),
  };

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const corePayload = {
      user_id: userId,
      language_code: fullItem.language_code,
      term: fullItem.term,
      normalized_term: normalized,
      is_phrase: Boolean(fullItem.is_phrase),
      status: fullItem.status,
      meaning: fullItem.meaning,
      phonetic: fullItem.phonetic,
      context_sentence: fullItem.context_sentence,
      next_review_at: fullItem.next_review_at,
      updated_at: fullItem.updated_at,
    };
    const extendedPayload = {
      ...corePayload,
      ...(fullItem.senses !== undefined ? { senses: fullItem.senses } : {}),
      ...(fullItem.natural_exposure_articles !== undefined
        ? { natural_exposure_articles: fullItem.natural_exposure_articles }
        : {}),
      ...(fullItem.first_seen_at !== undefined ? { first_seen_at: fullItem.first_seen_at } : {}),
      ...(fullItem.graduated_at !== undefined ? { graduated_at: fullItem.graduated_at } : {}),
      ...(fullItem.relapse_count !== undefined ? { relapse_count: fullItem.relapse_count } : {}),
    };
    let { data, error } = await supabase
      .from("user_vocab")
      .upsert(extendedPayload, { onConflict: "user_id,language_code,normalized_term" })
      .select("*")
      .single();
    if (error && /column|schema/i.test(error.message)) {
      const fallback = await supabase
        .from("user_vocab")
        .upsert(corePayload, { onConflict: "user_id,language_code,normalized_term" })
        .select("*")
        .single();
      data = fallback.data;
      error = fallback.error;
    }
    if (error) throw new Error(error.message);
    return data as VocabItem;
  }

  const all = readJson<VocabItem[]>(DEMO_VOCAB_KEY, []);
  const idx = all.findIndex(
    (v) =>
      v.user_id === userId &&
      v.language_code === fullItem.language_code &&
      v.normalized_term === normalized
  );
  if (idx >= 0) {
    all[idx] = { ...all[idx], ...fullItem };
  } else {
    all.push({ ...fullItem, id: crypto.randomUUID() });
  }
  writeJson(DEMO_VOCAB_KEY, all);
  return fullItem;
}

export async function bulkSetWordsStatus(
  userId: string,
  languageCode: string,
  words: { term: string; normalized: string; contextSentence: string }[],
  targetStatus: VocabStatus
): Promise<VocabItem[]> {
  if (words.length === 0) return [];
  const uniqueMap = new Map<string, { term: string; normalized: string; contextSentence: string }>();
  for (const w of words) {
    const norm = normalizeTerm(w.normalized || w.term);
    if (norm && !uniqueMap.has(norm)) {
      uniqueMap.set(norm, { ...w, normalized: norm });
    }
  }
  const unique = Array.from(uniqueMap.values());
  const now = new Date().toISOString();
  const nextReviewAt = computeNextReviewAt(targetStatus);

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const BATCH = 400;
    const savedAll: VocabItem[] = [];

    for (let i = 0; i < unique.length; i += BATCH) {
      const chunk = unique.slice(i, i + BATCH);
      const norms = chunk.map((w) => w.normalized);
      // Preserve existing meaning/phonetic/is_phrase so bulk status change never wipes user notes
      const { data: existingRows } = await supabase
        .from("user_vocab")
        .select("normalized_term,meaning,phonetic,is_phrase,context_sentence")
        .eq("user_id", userId)
        .eq("language_code", languageCode)
        .in("normalized_term", norms);

      const existingMap = new Map<
        string,
        { meaning?: string; phonetic?: string; is_phrase?: boolean; context_sentence?: string }
      >();
      for (const r of existingRows || []) {
        existingMap.set(r.normalized_term, r);
      }

      const rows = chunk.map((w) => {
        const prev = existingMap.get(w.normalized);
        return {
          user_id: userId,
          language_code: languageCode,
          term: w.term,
          normalized_term: w.normalized,
          is_phrase: prev?.is_phrase ?? false,
          status: targetStatus,
          meaning: prev?.meaning ?? "",
          phonetic: prev?.phonetic ?? "",
          context_sentence: prev?.context_sentence || w.contextSentence,
          next_review_at: nextReviewAt,
          updated_at: now,
        };
      });

      const { data, error } = await supabase
        .from("user_vocab")
        .upsert(rows, { onConflict: "user_id,language_code,normalized_term" })
        .select("*");
      if (error) throw new Error(error.message);
      if (data) savedAll.push(...(data as VocabItem[]));
    }
    return savedAll;
  }

  const all = readJson<VocabItem[]>(DEMO_VOCAB_KEY, []);
  const saved: VocabItem[] = [];
  for (const w of unique) {
    const idx = all.findIndex(
      (v) =>
        v.user_id === userId &&
        v.language_code === languageCode &&
        v.normalized_term === w.normalized
    );
    const item: VocabItem = {
      id: idx >= 0 ? all[idx].id : crypto.randomUUID(),
      user_id: userId,
      language_code: languageCode,
      term: w.term,
      normalized_term: w.normalized,
      status: targetStatus,
      meaning: idx >= 0 ? all[idx].meaning : "",
      phonetic: idx >= 0 ? all[idx].phonetic : "",
      context_sentence: w.contextSentence,
      next_review_at: nextReviewAt,
      updated_at: now,
    };
    if (idx >= 0) all[idx] = item;
    else all.push(item);
    saved.push(item);
  }
  writeJson(DEMO_VOCAB_KEY, all);
  return saved;
}

export async function bulkMarkWordsKnown(
  userId: string,
  languageCode: string,
  words: { term: string; normalized: string; contextSentence: string }[]
): Promise<VocabItem[]> {
  return bulkSetWordsStatus(userId, languageCode, words, 5);
}

export async function deleteVocabItem(
  userId: string,
  languageCode: string,
  normalizedTerm: string
): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const { error } = await supabase
      .from("user_vocab")
      .delete()
      .eq("user_id", userId)
      .eq("language_code", languageCode)
      .eq("normalized_term", normalizedTerm);
    if (error) throw new Error(error.message);
    return;
  }
  const all = readJson<VocabItem[]>(DEMO_VOCAB_KEY, []);
  writeJson(
    DEMO_VOCAB_KEY,
    all.filter(
      (v) =>
        !(
          v.user_id === userId &&
          v.language_code === languageCode &&
          v.normalized_term === normalizedTerm
        )
    )
  );
}

/**
 * Safely undo a Quick-Known batch by deleting ONLY the seeded terms that are STILL Known (status = 5).
 * Words the user later clicked into Learning (1-4) or Ignored (-1) are preserved untouched.
 */
export async function bulkDeleteKnownSeedWords(
  userId: string,
  languageCode: string,
  normalizedTerms: string[],
  onProgress?: (done: number, total: number) => void
): Promise<number> {
  const unique = Array.from(new Set(normalizedTerms.map((t) => t.trim()).filter(Boolean)));
  if (unique.length === 0) return 0;

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const CHUNK = 200;
    let done = 0;
    for (let i = 0; i < unique.length; i += CHUNK) {
      const chunk = unique.slice(i, i + CHUNK);
      const { error } = await supabase
        .from("user_vocab")
        .delete()
        .eq("user_id", userId)
        .eq("language_code", languageCode)
        .eq("status", 5)
        .in("normalized_term", chunk);
      if (error) throw new Error(error.message);
      done += chunk.length;
      onProgress?.(done, unique.length);
    }
    return done;
  }

  const termSet = new Set(unique);
  const all = readJson<VocabItem[]>(DEMO_VOCAB_KEY, []);
  const next = all.filter(
    (v) =>
      !(
        v.user_id === userId &&
        v.language_code === languageCode &&
        v.status === 5 &&
        termSet.has(v.normalized_term)
      )
  );
  writeJson(DEMO_VOCAB_KEY, next);
  onProgress?.(unique.length, unique.length);
  return all.length - next.length;
}

/**
 * Safely update only the status/next_review_at of an existing vocab row without
 * touching meaning/phonetic/context_sentence (prevents SWR skeleton snapshots from wiping data).
 */
export async function updateVocabStatusOnly(
  userId: string,
  languageCode: string,
  normalizedTerm: string,
  nextStatus: VocabStatus
): Promise<VocabItem | null> {
  const now = new Date().toISOString();
  const hours = nextStatus === 1 ? 6 : nextStatus === 2 ? 24 : nextStatus === 3 ? 72 : nextStatus === 4 ? 168 : 0;
  const nextReviewAt = hours > 0 ? new Date(Date.now() + hours * 3600_000).toISOString() : null;

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient()!;
    const { data, error } = await supabase
      .from("user_vocab")
      .update({ status: nextStatus, next_review_at: nextReviewAt, updated_at: now })
      .eq("user_id", userId)
      .eq("language_code", languageCode)
      .eq("normalized_term", normalizedTerm)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as VocabItem) ?? null;
  }

  const all = readJson<VocabItem[]>(DEMO_VOCAB_KEY, []);
  const idx = all.findIndex(
    (v) =>
      v.user_id === userId &&
      v.language_code === languageCode &&
      v.normalized_term === normalizedTerm
  );
  if (idx < 0) return null;
  all[idx] = { ...all[idx], status: nextStatus, next_review_at: nextReviewAt, updated_at: now };
  writeJson(DEMO_VOCAB_KEY, all);
  return all[idx];
}
