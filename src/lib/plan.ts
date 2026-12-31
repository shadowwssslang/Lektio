import type { PlanTier } from "./types";

export type CodePlanKey = "M1" | "Q1" | "H1" | "Y1" | "LT";

export interface CodePlanSpec {
  key: CodePlanKey;
  tier: "pro" | "lifetime";
  durationDays: 30 | 90 | 180 | 365 | null;
  priceCny: number;
  labelZh: string;
  labelEn: string;
}

export const CODE_PLANS: Record<CodePlanKey, CodePlanSpec> = {
  M1: {
    key: "M1",
    tier: "pro",
    durationDays: 30,
    priceCny: 19,
    labelZh: "月卡（30 天）",
    labelEn: "Monthly (30d)",
  },
  Q1: {
    key: "Q1",
    tier: "pro",
    durationDays: 90,
    priceCny: 49,
    labelZh: "季卡（90 天）",
    labelEn: "Quarterly (90d)",
  },
  H1: {
    key: "H1",
    tier: "pro",
    durationDays: 180,
    priceCny: 89,
    labelZh: "半年卡（180 天）",
    labelEn: "Half-Year (180d)",
  },
  Y1: {
    key: "Y1",
    tier: "pro",
    durationDays: 365,
    priceCny: 149,
    labelZh: "年卡（365 天）",
    labelEn: "Annual (365d)",
  },
  LT: {
    key: "LT",
    tier: "lifetime",
    durationDays: null,
    priceCny: 299,
    labelZh: "永久会员",
    labelEn: "Lifetime",
  },
};

export const CODE_PLAN_LIST: CodePlanSpec[] = [
  CODE_PLANS.M1,
  CODE_PLANS.Q1,
  CODE_PLANS.H1,
  CODE_PLANS.Y1,
  CODE_PLANS.LT,
];

/** Early-bird cap for lifetime memberships (excludes admin role). */
export const LIFETIME_EARLY_BIRD_CAP = 50;
/** Daily free contextual AI lookup allowance. */
export const FREE_DAILY_AI_LOOKUP_LIMIT = 10;
/** Cumulative free personal imports (URL / YouTube / EPUB). */
export const FREE_IMPORT_LIMIT = 5;
/** Official seed user QQ group for feedback, book sharing & fast payment review. */
export const COMMUNITY_QQ_GROUP_ID = "1135301591";
export const COMMUNITY_QQ_GROUP_URL = "https://qm.qq.com/q/ikol6ZzPHi";
/** Official Chrome Web Store listing for Lektio Companion (Chrome / Edge). */
export const CHROME_EXTENSION_STORE_URL =
  "https://chromewebstore.google.com/detail/bidaacgknelnejcceomihkhfkipjindh";

/** Pro-only UI themes (Mint, Coral, Indigo remain free for everyone) */
export const PRO_ONLY_THEMES = new Set<string>(["midnight"]);

export function isProOnlyTheme(themeId: string): boolean {
  return PRO_ONLY_THEMES.has(themeId);
}

/**
 * Single source of truth for effective membership plan (client + server).
 * Automatically falls back to "free" the moment planExpiresAt passes, with zero manual downgrade.
 */
export function resolveEffectivePlan(
  planTier?: string | null,
  planExpiresAt?: string | null,
  role?: string | null,
  nowMs: number = Date.now()
): PlanTier {
  if (role === "admin" || planTier === "lifetime") return "lifetime";
  if (planTier === "pro") {
    if (planExpiresAt) {
      const expMs = Date.parse(planExpiresAt);
      if (Number.isFinite(expMs) && expMs <= nowMs) {
        return "free";
      }
    }
    return "pro";
  }
  return "free";
}

export function isEffectivePaidPlan(
  planTier?: string | null,
  planExpiresAt?: string | null,
  role?: string | null,
  nowMs: number = Date.now()
): boolean {
  return resolveEffectivePlan(planTier, planExpiresAt, role, nowMs) !== "free";
}

export function getRemainingPlanDays(
  planExpiresAt?: string | null,
  nowMs: number = Date.now()
): number | null {
  if (!planExpiresAt) return null;
  const expMs = Date.parse(planExpiresAt);
  if (!Number.isFinite(expMs)) return null;
  if (expMs <= nowMs) return 0;
  return Math.max(1, Math.ceil((expMs - nowMs) / 86_400_000));
}

export function formatPlanDate(iso?: string | null, isZh = true): string {
  if (!iso) return isZh ? "永久有效" : "Never expires";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return isZh ? "—" : "—";
  return d.toLocaleDateString(isZh ? "zh-CN" : "en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

export function inferPlanKeyFromRow(
  tier?: string | null,
  durationDays?: number | null
): CodePlanKey {
  if (tier === "lifetime") return "LT";
  if (durationDays === 365) return "Y1";
  if (durationDays === 180) return "H1";
  if (durationDays === 90) return "Q1";
  return "M1";
}

/**
 * Single source of truth (client + server) for counting distinct user-imported items:
 * excludes built-in system courses/wiki/topics, and groups multi-chapter private EPUB/courses
 * as 1 imported book rather than N chapters.
 */
export function countDistinctUserImports(
  rows: ReadonlyArray<{ id?: string; source_url?: string | null }>
): number {
  const keys = new Set<string>();
  let idx = 0;
  for (const row of rows) {
    const url = String(row.source_url || "").trim();
    if (
      url.startsWith("lingflow://course/") &&
      !url.startsWith("lingflow://course/private-")
    ) {
      continue;
    }
    if (url.startsWith("lingflow://wiki/") || url.startsWith("lingflow://topic/")) {
      continue;
    }
    const privateMatch = url.match(/^lingflow:\/\/(?:private\/|course\/private-)([^/?#]+)/i);
    if (privateMatch?.[1]) {
      keys.add(`course:${privateMatch[1].toLowerCase()}`);
    } else if (url) {
      keys.add(`url:${url}`);
    } else {
      keys.add(`lesson:${row.id || idx}`);
    }
    idx += 1;
  }
  return keys.size;
}
