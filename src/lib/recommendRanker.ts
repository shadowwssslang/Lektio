import { CircleCourseRecord } from "./circles";
import { levelToTargetRating } from "./proficiencyShared";
import { computeCourseQuickStats, computeQuickUnknownStats } from "./quickMetrics";
import { CourseChapter, VocabItem } from "./types";

/**
 * Unified "Fun, Modern & Easy-to-Read" ranking helper used across
 * For You, SmartRecommendView, GuidedCourses, Topics, Books, and Wikipedia shelves.
 *
 * Priorities:
 * 1. Circle-imported modern graded readers / fun stories get a strong boost.
 * 2. Content in the user's comfortable/target unknown-word range (easy & engaging) ranks first.
 * 3. Fun, modern, narrative topics (stories, mystery, fantasy, podcasts, travel, food, culture,
 *    daily life) get boosted; dense/obscure/academic/high-unknown-rate (>16%) items are pushed down.
 */

const FUN_POSITIVE_PATTERN =
  /harry potter|hogwarts|sherlock|holmes|agatha|christie|murder|mystery|detective|adventure|magic|wizard|alice|oz|story|stories|dialogue|conversation|podcast|english we speak|6 minute|luke|travel|coffee|food|ramen|taco|tapas|street|city|kyoto|lisbon|barcelona|tokyo|beginner|graded|bookworm|penguin|everyday|life|love|friend|family|movie|film|music|cat|dog|funny|laugh|humor|short story|diary|letter|secret|island|treasure|space|robot|future|fantasy|thriller|romance/i;

const DRY_OR_OBSCURE_PATTERN =
  /philosophy|metaphysics|treatise|constitution|jurisprudence|parliament|amendment|taxation|macroeconomics|thermodynamics|quantum|electromagnetism|taxonomy|phylogeny|historiography|epistemology|ontology|treaty of|statute|theorem|calculus|algebra|biochemistry|pathology|epidemiology|bureaucracy|legislation|prolegomena|critique of pure/i;

const KID_OR_CHILDISH_PATTERN =
  /nursery|mother goose|bedtime story|toddler|kindergarten|preschool|abc song|little bunny|picture book|fairy tales? for kids|peter rabbit|儿歌|幼儿|绘本|睡前童话/i;

const BLINDSPOT_PATTERNS: Record<string, RegExp> = {
  "蔬果食材": /food|cook|kitchen|recipe|market|fruit|vegetable|meal|dinner|cafe|restaurant|bakery|grocery|食材|料理|美食|蔬菜|水果/i,
  "动物昆虫": /animal|bird|wildlife|zoo|forest|nature|pet|dog|cat|insect|ocean|farm|动物|自然|宠物|森林/i,
  "居家厨具": /home|house|apartment|room|kitchen|furniture|cleaning|morning|daily life|routine|居家|生活|房间|日常/i,
  "心理情绪": /psycholog|mind|emotion|habit|anxiety|empathy|behavior|mental|memory|sleep|心理|情绪|习惯/i,
  "人体医疗": /health|body|medicine|doctor|hospital|symptom|sleep|nutrition|immune|brain|健康|医疗|身体/i,
  "商业财经": /business|money|finance|market|economy|company|startup|work|career|invest|商业|财经|理财/i,
};



export function computeInterestScore(text: string): number {
  let score = 0;
  if (FUN_POSITIVE_PATTERN.test(text)) score += 18;
  if (DRY_OR_OBSCURE_PATTERN.test(text)) score -= 24;
  return score;
}

export interface RankableCandidate {
  title: string;
  subtitle?: string;
  tags?: string[];
  unknownTotalPct: number;
  shortLevel?: string;
  isCircle?: boolean;
  isModernGraded?: boolean;
  isWiki?: boolean;
  isClassicBook?: boolean;
  contentAgeMode?: "adult" | "youth";
  concreteBlindspots?: string[];
  /** Optional Lektio 1000-2000 user rating for cold-start ranking fallback */
  userRating?: number;
  /** Optional count of known words in user's vocab for signal blending */
  vocabKnownCount?: number;
  /** Optional blue (new) word density percentage */
  newPct?: number;
  /** Optional yellow (learning status 1-3) word density percentage */
  learningPct?: number;
  /** Optional recent (<=30d active) yellow word density percentage */
  recentLearningPct?: number;
  /** Optional total count of active learning words (status 1-3) in user's vocab */
  activeLearningPoolSize?: number;
}

/**
 * Higher score = shown earlier.
 * Used when a user has a target difficulty zone (e.g. For You / SmartRecommendView).
 */
export function computeForYouScore(
  item: RankableCandidate,
  minPct: number,
  maxPct: number
): number {
  // For open-ended high buckets like 5.5%+ (maxPct=100), anchor ideal center near minPct+3
  // instead of (5.5+100)/2 = 52.75%, which previously ranked 30%-unknown broken books #1!
  const isOpenHighBucket = maxPct >= 25;
  const effectiveCap = isOpenHighBucket ? Math.min(maxPct, minPct + 6) : maxPct;
  const midPct = (minPct + effectiveCap) / 2;
  const pct = item.unknownTotalPct;
  const hay = `${item.title} ${item.subtitle || ""} ${(item.tags || []).join(" ")}`;

  let score = 100;

  // 1. Target zone match & gentle ease preference (with cold-start rating fallback)
  const hasRating = typeof item.userRating === "number" && item.userRating >= 1000;
  const knownCount = typeof item.vocabKnownCount === "number" ? item.vocabKnownCount : 999;
  const useColdStartRating = hasRating && (knownCount < 150 || pct >= 90);

  if (useColdStartRating && item.userRating) {
    const bookRating = levelToTargetRating(item.shortLevel);
    const dist = Math.abs(bookRating - item.userRating);
    if (dist <= 100) {
      score += 55 - dist * 0.15;
    } else if (dist <= 220) {
      score += 24 - (dist - 100) * 0.2;
    } else {
      score -= (dist - 220) * 0.12;
    }
  } else {
    const inZone = pct >= minPct && pct <= maxPct;
    if (inZone) {
      if (isOpenHighBucket && pct > effectiveCap) {
        score += 30 - (pct - effectiveCap) * 3.5;
        if (pct >= 15) score -= 25;
        if (pct >= 22) score -= 40;
      } else {
        score += 45 - Math.abs(pct - midPct) * 2;
      }
    } else if (pct < minPct) {
      score += 22 - (minPct - pct) * 2.5;
    } else {
      const over = pct - maxPct;
      score -= over * 4.5;
      if (pct >= 15) score -= 25;
      if (pct >= 22) score -= 35;
    }
    // Gentle secondary blend with rating proximity once user has >= 150 known words
    if (hasRating && item.userRating && item.shortLevel) {
      const dist = Math.abs(levelToTargetRating(item.shortLevel) - item.userRating);
      if (dist <= 120) score += 10;
    }
  }

  // 2. Strong priority for Circle-imported graded readers & modern stories
  if (item.isCircle) {
    score += 36;
  } else if (item.isModernGraded) {
    score += 18;
  }

  // 3. Push dry Wikipedia / heavy classics down unless super easy & fun
  if (item.isWiki) score -= 22;
  if (item.isClassicBook) score -= 12;

  // 4. Fun vs. obscure/dry topic adjustment
  score += computeInterestScore(hay);

  // 5. Lektio 2.0 Adult vs Youth mode & Concrete Blindspot targeting
  if (item.contentAgeMode !== "youth" && KID_OR_CHILDISH_PATTERN.test(hay)) {
    score -= 32;
  }
  if (item.concreteBlindspots && item.concreteBlindspots.length > 0) {
    for (const domain of item.concreteBlindspots) {
      const pat = BLINDSPOT_PATTERNS[domain];
      if (pat && pat.test(hay)) {
        score += 18;
        break;
      }
    }
  }

  // 6. Dynamic blue/yellow ratio tuning under cognitive-load ceiling
  if (
    !useColdStartRating &&
    typeof item.learningPct === "number" &&
    pct <= Math.max(maxPct, effectiveCap) + 2
  ) {
    const pool = item.activeLearningPoolSize ?? 0;
    const learnPct = Math.max(0, item.learningPct);
    const recentPct = Math.max(0, item.recentLearningPct ?? 0);
    const bluePct = Math.max(0, item.newPct ?? Math.max(0, pct - learnPct));

    if (pool < 300) {
      // Light inventory expansion phase: do not penalize blue words
      score += Math.min(6, learnPct * 1.5) + Math.min(4, recentPct * 2);
    } else if (pool <= 1500) {
      // Balanced phase
      score += Math.min(14, learnPct * 3.0) + Math.min(8, recentPct * 4.0);
      if (bluePct > 4.5) {
        score -= Math.min(8, (bluePct - 4.5) * 1.5);
      }
    } else {
      // Heavy backlog digestion phase
      score += Math.min(22, learnPct * 4.5) + Math.min(12, recentPct * 6.0);
      if (bluePct > 2.5) {
        score -= Math.min(16, (bluePct - 2.5) * 3.5);
      }
    }
  }

  return score;
}

/**
 * Higher score = shown earlier.
 * Used in general shelves (Topics, Books, Wikipedia, Imported, Guided) so that
 * simpler, fun, approachable items ALWAYS float to the top and hard/obscure ones sink.
 */
export function computeShelfEaseAndFunScore(params: {
  title: string;
  summary?: string;
  tags?: string[];
  contentSample?: string;
  chapters?: CourseChapter[];
  vocabMap?: Record<string, VocabItem>;
  bcp47?: string;
  isCircle?: boolean;
  shortLevel?: string;
}): number {
  let score = 100;
  const hay = `${params.title} ${params.summary || ""} ${(params.tags || []).join(" ")}`;

  if (params.isCircle) score += 32;
  score += computeInterestScore(hay);

  // Level preference: Beg 1 / Beg 2 / Int 1 preferred over Adv 1 / Adv 2
  const lvl = (params.shortLevel || "").toLowerCase();
  if (lvl.includes("beg")) score += 14;
  else if (lvl.includes("int 1")) score += 10;
  else if (lvl.includes("int 2")) score += 2;
  else if (lvl.includes("adv")) score -= 16;

  // Live unknown-word rate from user's vocabulary (prefer multi-chapter story sampling)
  if (params.vocabMap && params.bcp47) {
    const st = params.chapters?.length
      ? computeCourseQuickStats(params.chapters, params.vocabMap, params.bcp47)
      : params.contentSample
        ? computeQuickUnknownStats(params.contentSample, params.vocabMap, params.bcp47)
        : null;
    if (st) {
      const pct = st.unknownTotalPct;
      if (pct <= 8) {
        score += 24 - Math.abs(pct - 4.5) * 1.5;
      } else if (pct <= 14) {
        score += 10 - (pct - 8) * 2;
      } else {
        score -= (pct - 12) * 3.2;
      }
    }
  }

  return score;
}

/**
 * Sort circle courses so the easiest & most fun modern graded readers come first.
 */
export function sortCircleCoursesFunFirst(
  courses: CircleCourseRecord[],
  vocabMap: Record<string, VocabItem>,
  bcp47: string
): CircleCourseRecord[] {
  return [...courses].sort((a, b) => {
    const sa = computeShelfEaseAndFunScore({
      title: a.title,
      summary: a.description,
      tags: a.tags,
      chapters: a.chapters,
      vocabMap,
      bcp47,
      isCircle: true,
      shortLevel: a.shortLevel,
    });
    const sb = computeShelfEaseAndFunScore({
      title: b.title,
      summary: b.description,
      tags: b.tags,
      chapters: b.chapters,
      vocabMap,
      bcp47,
      isCircle: true,
      shortLevel: b.shortLevel,
    });
    return sb - sa;
  });
}
