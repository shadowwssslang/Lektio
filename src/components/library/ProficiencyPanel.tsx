"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Headphones,
  Info,
  Loader2,
  Sparkles,
  Upload,
  Waves,
  X,
} from "lucide-react";
import { useUiTheme } from "@/lib/uiTheme";
import {
  LEKTIO_SCALE_TIERS,
  loadZipfTableBrowser,
  parseLingqExportText,
  ratingToScaleTier,
  washLingqWordList,
  type ContentAgeMode,
  type LingqWashResult,
} from "@/lib/proficiencyEngine";
import {
  applyLingqWashToProficiency,
  hydrateProficiencyFromSupabase,
  loadProficiencyRecord,
  subscribeProficiencyChanges,
  updateProficiencyPreferences,
  type StoredProficiencyRecord,
} from "@/lib/proficiencyStore";

interface ProficiencyPanelProps {
  userId?: string;
  langCode: string;
  langNativeName: string;
  useZhLabels: boolean;
  activeLearningCount: number;
  graduatedCount: number;
  onRecommendLifeLesson?: () => void;
}

const MICRO_HINT_OPTIONS = [
  {
    level: 0 as const,
    zhLabel: "1 关闭",
    enLabel: "1 Off",
    zhName: "关闭微提示",
    enName: "Off",
    zhDesc: "完全关闭行内微提示，保持纯净原文阅读体验，仅在点击查词时弹窗。",
    enDesc: "No inline hints—pure immersion. Definitions appear only when you tap a word.",
  },
  {
    level: 1 as const,
    zhLabel: "2 轻量",
    enLabel: "2 Light",
    zhName: "轻量提示",
    enName: "Light Hints",
    zhDesc: "仅为在学词与极低频生词显示微提示，尽量不打断阅读。",
    enDesc: "Hints only for active learning words and very rare vocabulary; keeps reading clean.",
  },
  {
    level: 2 as const,
    zhLabel: "3 均衡",
    enLabel: "3 Balanced",
    zhName: "均衡提示",
    enName: "Balanced Hints",
    zhDesc: "按你的阅读能力分与当前文本难度动态封顶提示密度，兼顾流畅度与理解度（推荐）。",
    enDesc: "Dynamically matches hint density to your rating and text difficulty (recommended).",
  },
  {
    level: 3 as const,
    zhLabel: "4 详细",
    enLabel: "4 Rich",
    zhName: "详细提示",
    enName: "Rich Hints",
    zhDesc: "覆盖更广的中低频生词与在学词，适合精读或跨级挑战更高难度的材料。",
    enDesc: "Broader coverage for mid-to-low frequency words—ideal for stretching into harder texts.",
  },
];

const CORE_CONCRETE_DOMAINS = [
  { zh: "居家厨具", en: "Kitchen & Home" },
  { zh: "动物昆虫", en: "Animals & Insects" },
  { zh: "蔬果食材", en: "Produce & Food" },
];

const LISTEN_LINE_COLOR = "#3B82F6";

/** Builds a smooth Catmull-Rom-style cubic bezier SVG path through points */
function buildSmoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  if (pts.length === 2) {
    const midX = (pts[0].x + pts[1].x) / 2;
    return `M ${pts[0].x} ${pts[0].y} C ${midX} ${pts[0].y}, ${midX} ${pts[1].y}, ${pts[1].x} ${pts[1].y}`;
  }
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export default function ProficiencyPanel({
  userId,
  langCode,
  langNativeName,
  useZhLabels,
  activeLearningCount,
  graduatedCount,
  onRecommendLifeLesson,
}: ProficiencyPanelProps) {
  const { theme } = useUiTheme();
  const uid = useId().replace(/:/g, "");
  const [record, setRecord] = useState<StoredProficiencyRecord>(() =>
    loadProficiencyRecord(userId, langCode)
  );
  const [washLoading, setWashLoading] = useState(false);
  const [washPreview, setWashPreview] = useState<LingqWashResult | null>(null);
  const [washError, setWashError] = useState<string | null>(null);
  const washFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sync = () => setRecord(loadProficiencyRecord(userId, langCode));
    sync();
    void hydrateProficiencyFromSupabase(userId, langCode);
    return subscribeProficiencyChanges(sync);
  }, [userId, langCode]);

  const { state, history, concreteBlindspots, microHintLevel, flowMode } = record;
  const readTier = ratingToScaleTier(state.readingRating);
  const listenTier = ratingToScaleTier(state.listeningRating);
  const confPct = Math.round(state.readingConfidence * 100);
  const isColdStart = state.readingConfidence < 0.65;
  const remainingCalibrationReads = Math.max(
    1,
    Math.ceil(((0.7 - Math.min(0.69, state.readingConfidence)) / 0.1) * 1.2)
  );
  const activeHintOption =
    MICRO_HINT_OPTIONS.find((o) => o.level === microHintLevel) ?? MICRO_HINT_OPTIONS[2];

  // SVG Confidence Ring geometry (92px hero ring)
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - Math.max(0.08, state.readingConfidence));

  function handleFlowToggle() {
    const next = updateProficiencyPreferences(userId, langCode, { flowMode: !flowMode });
    setRecord(next);
  }

  function handleMicroHintChange(level: 0 | 1 | 2 | 3) {
    const next = updateProficiencyPreferences(userId, langCode, { microHintLevel: level });
    setRecord(next);
  }

  function handleAgeModeChange(mode: ContentAgeMode) {
    const next = updateProficiencyPreferences(userId, langCode, { contentAgeMode: mode });
    setRecord(next);
  }

  async function handleLingqWashFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setWashLoading(true);
    setWashError(null);
    setWashPreview(null);
    try {
      const text = await file.text();
      let rawWords: string[] = [];
      const trimmed = text.trim();
      if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          rawWords = parsed
            .map((item) =>
              typeof item === "string"
                ? item
                : String(item?.term || item?.word || item?.normalized_term || "")
            )
            .filter(Boolean);
        } else if (Array.isArray(parsed?.words)) {
          rawWords = parsed.words.map((w: unknown) => String(w || "")).filter(Boolean);
        }
      }
      if (rawWords.length === 0) {
        rawWords = parseLingqExportText(text);
      }
      if (rawWords.length === 0) {
        setWashError(useZhLabels ? "未在文件中识别到词条。" : "No vocabulary entries found.");
        return;
      }

      const zipfTable = await loadZipfTableBrowser(langCode);
      if (!zipfTable) {
        setWashError(
          useZhLabels
            ? `暂未找到 ${langNativeName} 的离线词频表。`
            : `Offline frequency table unavailable for ${langNativeName}.`
        );
        return;
      }

      const washed = washLingqWordList(rawWords, langCode, zipfTable);
      setWashPreview(washed);
    } catch {
      setWashError(
        useZhLabels
          ? "文件解析失败，请确认是 LingQ 导出的 .txt / .csv / .json。"
          : "Failed to parse LingQ export file."
      );
    } finally {
      setWashLoading(false);
    }
  }

  function confirmApplyWash() {
    if (!washPreview) return;
    const next = applyLingqWashToProficiency(userId, langCode, washPreview);
    setRecord(next);
    setWashPreview(null);
  }

  // Dual-Track Smooth Trend Chart geometry
  const chartPoints =
    history.length >= 2
      ? history.slice(-14)
      : [
          {
            date: history[0]?.date || (useZhLabels ? "起点" : "Start"),
            readingRating: Math.max(1000, state.readingRating - 18),
            listeningRating: Math.max(1000, state.listeningRating - 14),
          },
          {
            date: useZhLabels ? "今日" : "Today",
            readingRating: state.readingRating,
            listeningRating: state.listeningRating,
          },
        ];

  const firstPt = chartPoints[0];
  const lastPt = chartPoints[chartPoints.length - 1];
  const readDelta = history.length >= 2 ? lastPt.readingRating - firstPt.readingRating : 0;
  const listenDelta = history.length >= 2 ? lastPt.listeningRating - firstPt.listeningRating : 0;

  const minVal = Math.max(
    1000,
    Math.floor((Math.min(...chartPoints.flatMap((p) => [p.readingRating, p.listeningRating])) - 60) / 50) * 50
  );
  const maxVal = Math.min(
    2000,
    Math.ceil((Math.max(...chartPoints.flatMap((p) => [p.readingRating, p.listeningRating])) + 60) / 50) * 50
  );
  const valSpan = Math.max(100, maxVal - minVal);
  const midVal = Math.round((minVal + maxVal) / 2);

  const svgW = 460;
  const svgH = 148;
  const padLeft = 40;
  const padRight = 18;
  const padTop = 16;
  const padBottom = 24;
  const chartBottomY = svgH - padBottom;

  const toX = (idx: number) =>
    padLeft + (idx / Math.max(1, chartPoints.length - 1)) * (svgW - padLeft - padRight);
  const toY = (val: number) =>
    chartBottomY - ((val - minVal) / valSpan) * (chartBottomY - padTop);

  const readPts = chartPoints.map((p, i) => ({ x: toX(i), y: toY(p.readingRating) }));
  const listenPts = chartPoints.map((p, i) => ({ x: toX(i), y: toY(p.listeningRating) }));
  const readPath = buildSmoothPath(readPts);
  const listenPath = buildSmoothPath(listenPts);
  const readAreaPath = `${readPath} L ${readPts[readPts.length - 1].x.toFixed(1)} ${chartBottomY} L ${readPts[0].x.toFixed(1)} ${chartBottomY} Z`;
  const listenAreaPath = `${listenPath} L ${listenPts[listenPts.length - 1].x.toFixed(1)} ${chartBottomY} L ${listenPts[0].x.toFixed(1)} ${chartBottomY} Z`;

  const timeframeLabel =
    history.length >= 2
      ? `${history[0].date.slice(5)} → ${history[history.length - 1].date.slice(5)}`
      : useZhLabels
        ? "最近 6 周"
        : "Last 6 Weeks";

  // Build concrete domain matrix combining detected blindspots + healthy baseline domains
  const domainMatrix = (() => {
    const blindSet = new Set(concreteBlindspots);
    const items: Array<{ label: string; isGap: boolean }> = [];
    for (const gap of concreteBlindspots) {
      items.push({ label: gap, isGap: true });
    }
    for (const d of CORE_CONCRETE_DOMAINS) {
      const label = useZhLabels ? d.zh : d.en;
      if (!blindSet.has(d.zh) && !blindSet.has(d.en) && items.length < 3) {
        items.push({ label, isGap: false });
      }
    }
    return items;
  })();

  const scalePct = Math.max(3, Math.min(100, ((state.readingRating - 1000) / 1000) * 100));

  return (
    <div data-tour="proficiency-panel" className="space-y-4">
      {/* Hidden input for Phase 4 one-time LingQ wash-and-discard */}
      <input
        ref={washFileInputRef}
        type="file"
        accept=".txt,.csv,.json"
        onChange={handleLingqWashFile}
        className="hidden"
      />

      {/* TIER 1: Hero Proficiency Banner (Figma Page 3 + Calibration Progress Pill) */}
      <div className={`rounded-2xl px-5 py-5 transition-colors ${theme.heroCard}`}>
        <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr_auto] items-center gap-5">
          {/* Left: 92px Confidence Ring + Title + Inline Stats */}
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative w-[92px] h-[92px] shrink-0 flex items-center justify-center">
              <svg className="w-[92px] h-[92px] -rotate-90" viewBox="0 0 92 92">
                <circle
                  cx="46"
                  cy="46"
                  r={ringRadius}
                  fill="none"
                  stroke={theme.ringTrack}
                  strokeWidth="6.5"
                />
                <circle
                  cx="46"
                  cy="46"
                  r={ringRadius}
                  fill="none"
                  stroke={theme.ringStroke}
                  strokeWidth="6.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
                <span className={`text-xl font-extrabold tabular-nums tracking-tight ${theme.headingText}`}>
                  {state.readingRating}
                </span>
                <span className={`text-xs font-bold mt-0.5 ${theme.accentText}`}>
                  {readTier.cefr}
                </span>
              </div>
            </div>

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className={`text-lg font-bold tracking-tight ${theme.headingText}`}>
                  {useZhLabels ? `${langNativeName}综合能力` : `${langNativeName} Proficiency`}
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums ${theme.accentPill}`}
                >
                  {useZhLabels ? `置信度 ${confPct}%` : `Confidence ${confPct}%`}
                  {isColdStart ? (useZhLabels ? " · 冷启动校准中" : " · Calibrating") : ""}
                </span>
              </div>

              {/* Inline 4-Metric Ledger */}
              <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums ${theme.mutedText}`}>
                <span>
                  {useZhLabels ? "阅读" : "Read"}{" "}
                  <strong className={theme.headingText}>
                    {state.readingRating} ({readTier.cefr})
                  </strong>
                </span>
                <span className="opacity-35">·</span>
                <span>
                  {useZhLabels ? "听力" : "Listen"}{" "}
                  <strong className={theme.headingText}>
                    {state.listeningRating} ({listenTier.cefr})
                  </strong>
                </span>
                <span className="opacity-35">·</span>
                <span>
                  {useZhLabels ? "在学词" : "Active"}{" "}
                  <strong className={theme.headingText}>{activeLearningCount.toLocaleString()}</strong>
                </span>
                <span className="opacity-35">·</span>
                <span>
                  {useZhLabels ? "毕业词" : "Mastered"}{" "}
                  <strong className={theme.headingText}>{graduatedCount.toLocaleString()}</strong>
                </span>
              </div>

              {isColdStart && (
                <div className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full ${theme.subCard} ${theme.bodyText}`}>
                  <Sparkles className={`w-3 h-3 shrink-0 ${theme.accentText}`} />
                  <span>
                    {useZhLabels
                      ? `还需约 ${remainingCalibrationReads} 篇日常阅读完成精确校准`
                      : `~${remainingCalibrationReads} more reading sessions to calibrate`}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Middle: Compact 1000-2000 Scale + Active Blindspot Summary */}
          <div className="min-w-0 lg:px-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className={`font-semibold ${theme.mutedText}`}>
                {useZhLabels ? "能力标尺" : "Lektio Scale"}
              </span>
              <span className={`font-bold tabular-nums ${theme.accentText}`}>
                {readTier.cefr} · {state.readingRating}
              </span>
            </div>
            <div className={`h-2.5 w-full rounded-full overflow-hidden ${theme.barTrack}`}>
              <div
                className={`h-full rounded-full transition-all duration-500 ${theme.barFill}`}
                style={{ width: `${scalePct}%` }}
              />
            </div>
            <div className={`flex items-center justify-between text-[11px] tabular-nums ${theme.mutedText}`}>
              {LEKTIO_SCALE_TIERS.map((tier) => {
                const isCurrent = tier.cefr === readTier.cefr;
                return (
                  <span
                    key={tier.cefr}
                    className={isCurrent ? `font-bold ${theme.accentText}` : "opacity-80"}
                  >
                    {tier.cefr}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Right: Stacked Flow Mode + LingQ Wash Actions */}
          <div className="flex flex-row lg:flex-col items-stretch gap-2 lg:min-w-[156px]">
            <button
              type="button"
              onClick={handleFlowToggle}
              title={
                useZhLabels
                  ? "心流模式：只管看视频/读小说，正常计入输入量与时长，暂停能力分波动"
                  : "Flow Mode: Enjoy freely—logs reading/listening volume while pausing rating updates"
              }
              className={`flex-1 lg:flex-none h-10 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                flowMode ? theme.primaryBtn : theme.primaryBtn
              }`}
            >
              <Waves className="w-3.5 h-3.5 shrink-0" />
              <span>
                {useZhLabels
                  ? flowMode
                    ? "心流模式 · 已开"
                    : "心流模式 →"
                  : flowMode
                    ? "Flow · Active"
                    : "Flow Mode →"}
              </span>
            </button>

            <button
              type="button"
              disabled={washLoading}
              onClick={() => washFileInputRef.current?.click()}
              className={`flex-1 lg:flex-none h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${theme.secondaryBtn}`}
            >
              {washLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Upload className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{useZhLabels ? "LingQ 洗词 →" : "Wash LingQ →"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Wash Error */}
      {washError && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 flex items-center justify-between">
          <span>{washError}</span>
          <button type="button" onClick={() => setWashError(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Phase 4 One-Time LingQ Wash Preview Banner */}
      {washPreview && (
        <div className={`rounded-2xl p-4 space-y-3 ${theme.card}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Sparkles className={`w-4 h-4 ${theme.accentText}`} />
              <span className={theme.headingText}>
                {useZhLabels
                  ? "LingQ 词库一次性清洗预览（洗完即弃，不保留旧计数）"
                  : "LingQ One-Time Wash Preview"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setWashPreview(null)}
              className={`p-1 rounded-lg cursor-pointer ${theme.mutedText}`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs tabular-nums">
            <div className={`rounded-xl p-2.5 ${theme.subCard}`}>
              <div className={theme.mutedText}>{useZhLabels ? "有效清洗词" : "Clean Words"}</div>
              <div className={`text-sm font-bold ${theme.headingText}`}>
                {washPreview.cleanCount.toLocaleString()}
              </div>
            </div>
            <div className={`rounded-xl p-2.5 ${theme.subCard}`}>
              <div className={theme.mutedText}>{useZhLabels ? "原始总词条" : "Raw Entries"}</div>
              <div className={`text-sm font-bold ${theme.headingText}`}>
                {washPreview.rawCount.toLocaleString()}
              </div>
            </div>
            <div className={`rounded-xl p-2.5 ${theme.subCard}`}>
              <div className={theme.mutedText}>{useZhLabels ? "剔除脏词" : "Dropped"}</div>
              <div className={`text-sm font-bold ${theme.headingText}`}>
                {washPreview.droppedCount.toLocaleString()}
              </div>
            </div>
            <div className={`rounded-xl p-2.5 ${theme.subCard}`}>
              <div className={theme.mutedText}>{useZhLabels ? "估算阅读分" : "Est. Rating"}</div>
              <div className={`text-sm font-bold ${theme.accentText}`}>
                {washPreview.estimatedRating} ({washPreview.estimatedCefr})
              </div>
            </div>
            <div className={`rounded-xl p-2.5 col-span-2 sm:col-span-1 ${theme.subCard}`}>
              <div className={theme.mutedText}>{useZhLabels ? "Top 3k 覆盖" : "Top 3k"}</div>
              <div className={`text-sm font-bold ${theme.headingText}`}>
                {Math.round(washPreview.bandCoverage.top3k * 100)}%
              </div>
            </div>
          </div>

          {washPreview.concreteBlindspots.length > 0 && (
            <div className={`text-xs ${theme.mutedText}`}>
              {useZhLabels ? "检出成人具体词盲区：" : "Detected blindspots: "}
              <strong className={theme.headingText}>
                {washPreview.concreteBlindspots.join("、")}
              </strong>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setWashPreview(null)}
              className={`h-8 px-3 rounded-xl text-xs font-semibold cursor-pointer ${theme.secondaryBtn}`}
            >
              {useZhLabels ? "取消" : "Cancel"}
            </button>
            <button
              type="button"
              onClick={confirmApplyWash}
              className={`h-8 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${theme.primaryBtn}`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {useZhLabels
                ? `应用初始能力分 ${washPreview.estimatedRating}`
                : `Apply ${washPreview.estimatedRating}`}
            </button>
          </div>
        </div>
      )}

      {/* TIER 2: Always-Visible 2-Column Split (Left: Dual-Track Smooth Trend | Right: Micro-Hint + Blindspots) */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_1fr] gap-4">
        {/* Left Card: Dual-Track Smooth Curve Chart */}
        <div className={`rounded-2xl p-5 flex flex-col justify-between gap-3 ${theme.card}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className={`text-base font-bold tracking-tight ${theme.headingText}`}>
                {useZhLabels ? "双轨能力趋势" : "Reading & Listening Trend"}
              </h3>
              <p className={`text-xs mt-0.5 ${theme.mutedText}`}>
                {useZhLabels ? "阅读与听力 1000–2000 统一发展轨迹" : "Unified 1000–2000 progression"}
              </p>
            </div>
            <span className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold tabular-nums ${theme.subCard} ${theme.bodyText}`}>
              {timeframeLabel}
            </span>
          </div>

          {/* Live Dual Pill Badges (Figure 2 Style) */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl font-semibold ${theme.subCard} ${theme.headingText}`}>
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: theme.ringStroke }}
                />
                <BookOpen className="w-3 h-3 opacity-70" />
                {useZhLabels ? "阅读" : "Read"} {state.readingRating}
                {readDelta !== 0 && (
                  <span className={`text-[11px] font-bold ${theme.accentText}`}>
                    {readDelta > 0 ? `+${readDelta}` : readDelta}
                  </span>
                )}
              </span>
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl font-semibold ${theme.subCard} ${theme.headingText}`}>
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: LISTEN_LINE_COLOR }}
                />
                <Headphones className="w-3 h-3 opacity-70" />
                {useZhLabels ? "听力" : "Listen"} {state.listeningRating}
                {listenDelta !== 0 && (
                  <span className="text-[11px] font-bold text-blue-500">
                    {listenDelta > 0 ? `+${listenDelta}` : listenDelta}
                  </span>
                )}
              </span>
            </div>

            <span className={`text-[11px] font-bold tabular-nums px-2.5 py-1 rounded-xl ${theme.accentPill}`}>
              {useZhLabels ? "当前" : "Now"} {state.readingRating} / {state.listeningRating}
            </span>
          </div>

          {/* Smooth Cubic Bezier SVG with Soft Area Gradient */}
          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-36 overflow-visible">
            <defs>
              <linearGradient id={`readGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={theme.ringStroke} stopOpacity="0.22" />
                <stop offset="100%" stopColor={theme.ringStroke} stopOpacity="0.01" />
              </linearGradient>
              <linearGradient id={`listenGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={LISTEN_LINE_COLOR} stopOpacity="0.14" />
                <stop offset="100%" stopColor={LISTEN_LINE_COLOR} stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal Gridlines + Y-axis labels */}
            {[maxVal, midVal, minVal].map((tick) => {
              const y = toY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={svgW - padRight}
                    y2={y}
                    stroke="currentColor"
                    strokeOpacity="0.12"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padLeft - 6}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fill="currentColor"
                    opacity="0.55"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {/* Area Fills */}
            <path d={listenAreaPath} fill={`url(#listenGrad-${uid})`} />
            <path d={readAreaPath} fill={`url(#readGrad-${uid})`} />

            {/* Smooth Curves */}
            <path
              d={listenPath}
              fill="none"
              stroke={LISTEN_LINE_COLOR}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d={readPath}
              fill="none"
              stroke={theme.ringStroke}
              strokeWidth="2.8"
              strokeLinecap="round"
            />

            {/* Endpoint Dots */}
            {listenPts.map((pt, i) => (
              <circle
                key={`lp-${i}`}
                cx={pt.x}
                cy={pt.y}
                r={i === listenPts.length - 1 ? 4 : 2.5}
                fill={LISTEN_LINE_COLOR}
                stroke="white"
                strokeWidth="1.2"
              />
            ))}
            {readPts.map((pt, i) => (
              <circle
                key={`rp-${i}`}
                cx={pt.x}
                cy={pt.y}
                r={i === readPts.length - 1 ? 4.5 : 2.8}
                fill={theme.ringStroke}
                stroke="white"
                strokeWidth="1.4"
              />
            ))}

            {/* X-axis Date Labels */}
            {chartPoints.map((pt, i) => {
              const showTick =
                chartPoints.length <= 6 ||
                i === 0 ||
                i === chartPoints.length - 1 ||
                i % Math.ceil(chartPoints.length / 5) === 0;
              if (!showTick) return null;
              return (
                <text
                  key={`xl-${i}`}
                  x={toX(i)}
                  y={svgH - 4}
                  textAnchor={i === 0 ? "start" : i === chartPoints.length - 1 ? "end" : "middle"}
                  fontSize="10"
                  fill="currentColor"
                  opacity="0.55"
                >
                  {pt.date.length > 5 ? pt.date.slice(5) : pt.date}
                </text>
              );
            })}
          </svg>
        </div>

        {/* Right Card: 4-Step Micro-Hint Density + Adult Concrete Blindspots */}
        <div className={`rounded-2xl p-5 flex flex-col justify-between gap-4 ${theme.card}`}>
          {/* Micro-Hint Density Selector (Figure 1) */}
          <div className="space-y-2.5">
            <div>
              <h3 className={`text-base font-bold tracking-tight ${theme.headingText}`}>
                {useZhLabels ? "微提示密度" : "Micro-Hint Density"}
              </h3>
              <p className={`text-xs mt-0.5 ${theme.mutedText}`}>
                {useZhLabels
                  ? "选择阅读过程中出现词义提示的频率"
                  : "Control how often inline hints appear while reading"}
              </p>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {MICRO_HINT_OPTIONS.map((opt) => (
                <button
                  key={opt.level}
                  type="button"
                  onClick={() => handleMicroHintChange(opt.level)}
                  className={`h-9 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    microHintLevel === opt.level ? theme.chipActive : theme.chipInactive
                  }`}
                >
                  {useZhLabels ? opt.zhLabel : opt.enLabel}
                </button>
              ))}
            </div>

            <div className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed space-y-0.5 ${theme.subCard}`}>
              <div className={`font-bold flex items-center gap-1.5 ${theme.headingText}`}>
                <Info className={`w-3.5 h-3.5 shrink-0 ${theme.accentText}`} />
                <span>
                  {useZhLabels ? `当前：${activeHintOption.zhName}` : `Current: ${activeHintOption.enName}`}
                </span>
              </div>
              <p className={`text-[11px] leading-relaxed ${theme.bodyText}`}>
                {useZhLabels ? activeHintOption.zhDesc : activeHintOption.enDesc}
              </p>
            </div>
          </div>

          {/* Adult Concrete Blindspots + Quick CTA (Figure 2) */}
          <div className={`pt-3.5 border-t space-y-2.5 ${theme.divider}`}>
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-bold ${theme.headingText}`}>
                {useZhLabels ? "成人具体词盲区" : "Concrete Word Blindspots"}
              </span>
              <div className="flex items-center gap-1">
                {(["adult", "youth"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handleAgeModeChange(mode)}
                    className={`h-6 px-2 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                      state.contentAgeMode === mode ? theme.chipActive : theme.chipInactive
                    }`}
                  >
                    {mode === "adult"
                      ? useZhLabels
                        ? "成人语境"
                        : "Adult"
                      : useZhLabels
                        ? "青少年"
                        : "Youth"}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {domainMatrix.map((d) => (
                <span
                  key={d.label}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                    d.isGap ? theme.accentPill : `${theme.subCard} ${theme.mutedText}`
                  }`}
                >
                  {d.label} · {d.isGap ? (useZhLabels ? "待补齐" : "Gap") : useZhLabels ? "良好" : "Good"}
                </span>
              ))}
            </div>

            {onRecommendLifeLesson && (
              <button
                type="button"
                onClick={onRecommendLifeLesson}
                className={`w-full h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${theme.primaryBtn}`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {concreteBlindspots.length > 0
                    ? useZhLabels
                      ? `去书库补齐「${concreteBlindspots[0]}」短文`
                      : `Read "${concreteBlindspots[0]}" Lessons`
                    : useZhLabels
                      ? "推荐 1 篇 5% 甜区生活短文"
                      : "Explore 5% Sweet-Spot Reads"}
                </span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
