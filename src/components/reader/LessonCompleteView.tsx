"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  Coins,
  EyeOff,
  Gauge,
  Headphones,
  Home,
  PlusCircle,
  Sparkles,
} from "lucide-react";
import { CountryFlag, getEditorialCover } from "@/components/CountryFlag";
import { getAggregatedDailyStats } from "@/lib/dailyStats";
import { UserActivityStats } from "@/lib/gamification";
import { ratingToScaleTier } from "@/lib/proficiencyShared";
import { loadProficiencyRecord } from "@/lib/proficiencyStore";
import { CourseChapter, UILocale } from "@/lib/types";

export type BlueWordFinishAction = "known" | "lingq1" | "ignore";

export interface LessonCompleteSummary {
  action: BlueWordFinishAction;
  settledCount: number;
  knownAdded: number;
  lingqsCreated: number;
  wordsRead: number;
  listenSeconds: number;
  studySeconds: number;
  coinsEarned: number;
  /** Number of due FSRS review words automatically pushed forward via unassisted reading */
  inTheWildCredited?: number;
}

interface LessonCompleteViewProps {
  userId: string;
  langCode: string;
  uiLocale: UILocale;
  lessonTitle: string;
  courseTitle?: string;
  courseSlug?: string;
  coverImageUrl?: string | null;
  summary: LessonCompleteSummary;
  knownCount: number;
  activity: UserActivityStats;
  nextChapter: CourseChapter | null;
  switchingChapter?: boolean;
  onBackToLesson: () => void;
  onOpenNextChapter: () => void;
  onBackToLibrary: () => void;
}

const LEVEL_LADDER = [
  { label: "Beginner 1", zh: "初级 1", min: 0, max: 500 },
  { label: "Beginner 2", zh: "初级 2", min: 500, max: 2000 },
  { label: "Intermediate 1", zh: "中级 1", min: 2000, max: 6000 },
  { label: "Intermediate 2", zh: "中级 2", min: 6000, max: 12000 },
  { label: "Advanced 1", zh: "高级 1", min: 12000, max: 25000 },
  { label: "Advanced 2", zh: "高级 2", min: 25000, max: 45000 },
];

function getLevelProgress(knownCount: number) {
  const cur =
    LEVEL_LADDER.find((l) => knownCount >= l.min && knownCount < l.max) ||
    LEVEL_LADDER[LEVEL_LADDER.length - 1];
  const idx = LEVEL_LADDER.indexOf(cur);
  const next = LEVEL_LADDER[Math.min(idx + 1, LEVEL_LADDER.length - 1)];
  const span = Math.max(1, cur.max - cur.min);
  const pct = Math.min(100, Math.max(0, Math.round(((knownCount - cur.min) / span) * 100)));
  const remaining = Math.max(0, cur.max - knownCount);
  return { cur, next, pct, remaining };
}

function buildLast7Days(activeDates: string[], isZh: boolean) {
  const activeSet = new Set(activeDates || []);
  const enDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const zhDays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const days: { key: string; label: string; isToday: boolean; active: boolean }[] = [];
  const now = new Date();
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const key = `${y}-${m}-${day}`;
    const dow = d.getDay();
    days.push({
      key,
      label: isZh ? zhDays[dow] : enDays[dow],
      isToday: i === 0,
      active: activeSet.has(key),
    });
  }
  return days;
}

function formatDurationCompact(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m === 0) return `${rem}s`;
  return `${m}m ${String(rem).padStart(2, "0")}s`;
}

export function LessonCompleteView({
  userId,
  langCode,
  uiLocale,
  lessonTitle,
  courseTitle,
  courseSlug,
  coverImageUrl,
  summary,
  knownCount,
  activity,
  nextChapter,
  switchingChapter = false,
  onBackToLesson,
  onOpenNextChapter,
  onBackToLibrary,
}: LessonCompleteViewProps) {
  const isZh = uiLocale === "zh-CN" || uiLocale === "zh-TW";
  const levelInfo = getLevelProgress(knownCount);
  const weekStats = getAggregatedDailyStats(userId, langCode, "7d");
  const last7Days = buildLast7Days(activity.activeDates || [], isZh);

  const wpm =
    summary.wordsRead > 0 && summary.studySeconds >= 10
      ? Math.min(600, Math.max(15, Math.round((summary.wordsRead / summary.studySeconds) * 60)))
      : null;

  const dailyGoal = Math.max(1, activity.dailyGoal || 100);
  const todayCoinPct = Math.min(100, Math.round((activity.todayCoins / dailyGoal) * 100));

  const coverFallback = getEditorialCover(`complete-${lessonTitle}-${langCode}`);

  const completionTag = isZh ? "学习记录已同步" : "Progress synced";

  const weeklyWordGoal = 3500;
  const weeklyListenGoalMin = 105; // 1.75h
  const weeklyLingqGoal = 70;

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-stone-900 pb-16">
      {/* Minimal Sticky Top Bar */}
      <header className="sticky top-0 z-20 bg-[#FAF8F3]/95 backdrop-blur-md border-b border-stone-200/80">
        <div className="w-full px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onBackToLibrary}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700 hover:text-stone-950 transition cursor-pointer shrink-0"
            >
              <Home className="w-4 h-4" />
              <span>{isZh ? "返回主页" : "Home"}</span>
            </button>
            <span className="h-3.5 w-px bg-stone-200" aria-hidden="true" />
            <button
              type="button"
              onClick={onBackToLesson}
              className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-stone-900 transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isZh ? "返回课文" : "Back"}</span>
            </button>
          </div>

          <div className="text-center min-w-0">
            <div className="text-[11px] font-medium text-stone-400">Lektio</div>
            <div className="text-sm font-bold text-stone-900 truncate">{lessonTitle}</div>
          </div>

          {nextChapter ? (
            <button
              type="button"
              disabled={switchingChapter}
              onClick={onOpenNextChapter}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1F6F54] hover:bg-[#185a43] text-white text-xs font-semibold transition cursor-pointer shrink-0 disabled:opacity-60"
            >
              <span>{isZh ? "开始下一课" : "Next Lesson"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onBackToLibrary}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1F6F54] hover:bg-[#185a43] text-white text-xs font-semibold transition cursor-pointer shrink-0"
            >
              <span>{isZh ? "返回书库" : "Library"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 space-y-5">
        {/* Card 1: Lesson Complete Hero + 6 Real Metrics */}
        <section className="rounded-2xl bg-white border border-stone-200/80 p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-emerald-100 text-[#1F6F54] flex items-center justify-center">
                <Award className="w-4 h-4" />
              </span>
              <h1 className="text-lg font-bold tracking-tight text-stone-900">
                {isZh ? "完成本课！" : "Lesson Complete!"}
              </h1>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-[#1F6F54] border border-emerald-200/70">
              <Check className="w-3.5 h-3.5" />
              <span>{completionTag}</span>
            </span>
          </div>

          {(summary.inTheWildCredited ?? 0) > 0 && (
            <div className="mb-4 rounded-xl bg-emerald-50/80 border border-emerald-200/70 px-4 py-2.5 flex items-center gap-2.5 text-xs text-emerald-900">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                {isZh
                  ? `野生偶遇自动抵债：本课顺畅读懂了 ${summary.inTheWildCredited} 个到期在学词，已自动顺延它们的 FSRS 复习计划，省去重复刷卡。`
                  : `In-the-Wild Credit: You naturally read ${summary.inTheWildCredited} due words without looking them up—their FSRS review schedule was pushed forward automatically.`}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
            {/* Cover thumbnail */}
            <div className="sm:col-span-4 flex flex-col items-center sm:items-start gap-2">
              <div
                className={`w-36 sm:w-full aspect-[3/4] max-h-48 rounded-xl overflow-hidden border border-stone-200/80 shadow-xs relative ${coverFallback.bg}`}
              >
                {coverImageUrl ? (
                  <img
                    src={coverImageUrl}
                    alt={lessonTitle}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full p-4 flex flex-col justify-end bg-gradient-to-t from-black/50 via-transparent to-transparent">
                    <span className="text-xs font-bold text-white line-clamp-3 leading-snug">
                      {lessonTitle}
                    </span>
                  </div>
                )}
              </div>
              {courseTitle && (
                <div className="text-xs text-stone-500 line-clamp-1">{courseTitle}</div>
              )}
            </div>

            {/* 2x3 Metric Grid */}
            <div className="sm:col-span-8 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#FAF8F3] border border-stone-200/60 p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-stone-500">
                  <BookOpen className="w-3.5 h-3.5 text-[#1F6F54]" />
                  <span>{isZh ? "自然毕业词" : "Graduated Words"}</span>
                </div>
                <div className="mt-1 text-xl font-bold text-stone-900 tabular-nums">
                  +{summary.knownAdded}
                </div>
              </div>

              <div className="rounded-xl bg-[#FAF8F3] border border-stone-200/60 p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-stone-500">
                  <PlusCircle className="w-3.5 h-3.5 text-amber-600" />
                  <span>{isZh ? "新建生词" : "LingQs Created"}</span>
                </div>
                <div className="mt-1 text-xl font-bold text-stone-900 tabular-nums">
                  +{summary.lingqsCreated}
                </div>
              </div>

              <div className="rounded-xl bg-[#FAF8F3] border border-stone-200/60 p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-stone-500">
                  <Headphones className="w-3.5 h-3.5 text-sky-600" />
                  <span>{isZh ? "本次听力" : "Listened"}</span>
                </div>
                <div className="mt-1 text-xl font-bold text-stone-900 tabular-nums">
                  {formatDurationCompact(summary.listenSeconds)}
                </div>
              </div>

              <div className="rounded-xl bg-[#FAF8F3] border border-stone-200/60 p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-stone-500">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{isZh ? "本课词数" : "Words Read"}</span>
                </div>
                <div className="mt-1 text-xl font-bold text-stone-900 tabular-nums">
                  {summary.wordsRead.toLocaleString()} {isZh ? "词" : "w"}
                </div>
              </div>

              <div className="rounded-xl bg-[#FAF8F3] border border-stone-200/60 p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-stone-500">
                  <Gauge className="w-3.5 h-3.5 text-stone-600" />
                  <span>{isZh ? "阅读速度" : "Reading Speed"}</span>
                </div>
                <div className="mt-1 text-xl font-bold text-stone-900 tabular-nums">
                  {wpm ? `${wpm} wpm` : "—"}
                </div>
              </div>

              <div className="rounded-xl bg-[#FAF8F3] border border-stone-200/60 p-3.5">
                <div className="flex items-center gap-1.5 text-xs text-stone-500">
                  <Coins className="w-3.5 h-3.5 text-amber-500" />
                  <span>{isZh ? "本次金币" : "Coins Earned"}</span>
                </div>
                <div className="mt-1 text-xl font-bold text-[#1F6F54] tabular-nums">
                  +{summary.coinsEarned}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Card 2: Today's Coins & 7-Day Streak (Brand Badge Checkmarks, Zero Flame Icons) */}
        <section className="rounded-2xl bg-white border border-stone-200/80 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-stone-900">
              {isZh ? "今日进度与连胜" : "Today's Progress & Streak"}
            </h2>
            <span className="text-xs font-semibold text-stone-500 tabular-nums">
              {activity.todayCoins} / {dailyGoal} {isZh ? "金币" : "Coins"}
            </span>
          </div>

          <div className="h-2.5 rounded-full bg-stone-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#1F6F54] transition-all duration-500"
              style={{ width: `${todayCoinPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            {last7Days.map((d) => (
              <div key={d.key} className="flex flex-col items-center gap-1.5">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center border transition ${
                    d.active
                      ? "bg-[#1F6F54] border-[#1F6F54] text-white"
                      : d.isToday
                        ? "bg-emerald-50 border-[#1F6F54] text-[#1F6F54]"
                        : "bg-stone-50 border-stone-200 text-stone-300"
                  }`}
                >
                  <Check className="w-4 h-4" />
                </div>
                <span
                  className={`text-[11px] ${
                    d.isToday ? "font-bold text-stone-900" : "text-stone-400"
                  }`}
                >
                  {d.label}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Card 3: Overall Known Words Level + 7-Day Activity */}
        <section className="rounded-2xl bg-white border border-stone-200/80 p-5 sm:p-6 shadow-xs space-y-5">
          {(() => {
            const prof = loadProficiencyRecord(userId, langCode).state;
            const tier = ratingToScaleTier(prof.readingRating);
            const scalePct = Math.max(3, Math.min(100, ((prof.readingRating - 1000) / 1000) * 100));
            return (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CountryFlag langCode={langCode} size={22} />
                    <div>
                      <div className="text-2xl font-bold text-stone-900 tabular-nums leading-none">
                        {prof.readingRating}
                        <span className="ml-1.5 text-xs font-bold text-[#1F6F54]">
                          {tier.cefr}
                        </span>
                        <span className="ml-1.5 text-xs font-medium text-stone-500">
                          {isZh ? "阅读能力分" : "Reading Rating"}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="text-xs text-stone-500 tabular-nums">
                    {tier.nextTier
                      ? isZh
                        ? `迈向 ${tier.nextTier.cefr} · 还差 ${tier.remainingToNext} 分`
                        : `${tier.remainingToNext} pts to ${tier.nextTier.cefr}`
                      : isZh
                        ? "C2 大师阶段"
                        : "C2 Mastery"}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#1F6F54]"
                      style={{ width: `${scalePct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-stone-400 tabular-nums">
                    <span>1000 · A1</span>
                    <span>2000 · C2</span>
                  </div>
                </div>
              </>
            );
          })()}

          <div className="pt-2 border-t border-stone-100 space-y-3">
            <div className="text-xs font-semibold text-stone-500">
              {isZh ? "近 7 天累计" : "7-Day Activity"}
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-stone-700 font-medium">{isZh ? "阅读词数" : "Words Read"}</span>
                <span className="text-stone-600 tabular-nums font-semibold">
                  {weekStats.words_read.toLocaleString()} {isZh ? "词" : "words"}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-stone-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#1F6F54]"
                  style={{ width: `${Math.min(100, Math.round((weekStats.words_read / weeklyWordGoal) * 100))}%` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-stone-700 font-medium">{isZh ? "听力时长" : "Listening"}</span>
                <span className="text-stone-600 tabular-nums font-semibold">
                  {Math.round(weekStats.listen_minutes)} {isZh ? "分钟" : "min"}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-stone-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-sky-600"
                  style={{ width: `${Math.min(100, Math.round((weekStats.listen_minutes / weeklyListenGoalMin) * 100))}%` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-stone-700 font-medium">{isZh ? "新建生词" : "LingQs Created"}</span>
                <span className="text-stone-600 tabular-nums font-semibold">
                  {weekStats.lingqs_created.toLocaleString()} {isZh ? "词" : "LingQs"}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-stone-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-500"
                  style={{ width: `${Math.min(100, Math.round((weekStats.lingqs_created / weeklyLingqGoal) * 100))}%` }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Card 4: Next Lesson CTA / Back to Library */}
        <section className="rounded-2xl bg-white border border-stone-200/80 p-5 sm:p-6 shadow-xs space-y-4">
          {nextChapter ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-stone-400">
                    {isZh ? "下一课" : "Next Lesson"}
                  </div>
                  <div className="text-base font-bold text-stone-900 truncate mt-0.5">
                    {nextChapter.title}
                  </div>
                  {courseTitle && (
                    <div className="text-xs text-stone-500 truncate">{courseTitle}</div>
                  )}
                </div>
                {courseSlug && (
                  <Link
                    href={`/courses/${courseSlug}?lang=${langCode}`}
                    className="text-xs font-semibold text-stone-500 hover:text-stone-900 underline decoration-dotted shrink-0"
                  >
                    {isZh ? "全部章节" : "All Chapters"}
                  </Link>
                )}
              </div>

              <button
                type="button"
                disabled={switchingChapter}
                onClick={onOpenNextChapter}
                className="w-full py-3 rounded-xl bg-[#1F6F54] hover:bg-[#185a43] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
              >
                <span>{isZh ? "开始下一课" : "Start Next Lesson"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          ) : (
            <div className="text-center space-y-3">
              <p className="text-sm font-medium text-stone-600">
                {isZh ? "本课程已读完，去书库挑下一本继续吧！" : "You finished this lesson! Pick your next read in the library."}
              </p>
              <button
                type="button"
                onClick={onBackToLibrary}
                className="w-full py-3 rounded-xl bg-[#1F6F54] hover:bg-[#185a43] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <span>{isZh ? "返回书库" : "Back to Library"}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {nextChapter && (
            <div className="text-center">
              <button
                type="button"
                onClick={onBackToLibrary}
                className="text-xs font-semibold text-stone-500 hover:text-stone-900 transition cursor-pointer"
              >
                {isZh ? "返回书库" : "Back to Library"}
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
