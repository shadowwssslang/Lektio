"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CloudUpload,
  Headphones,
  Info,
  Loader2,
  Search,
  Sparkles,
  Utensils,
  Waves,
  X,
} from "lucide-react";
import { useUiTheme } from "@/lib/uiTheme";
import {
  parseLingqExportText,
  ratingToScaleTier,
  type ContentAgeMode,
  type LingqWashResult,
} from "@/lib/proficiencyShared";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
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
    zhShort: "关",
    enShort: "Off",
    zhName: "关闭微提示",
    enName: "Off",
    zhDesc: "完全关闭行内微提示，保持纯净原文阅读体验，仅在点击查词时弹窗。",
    enDesc: "No inline hints—pure immersion. Definitions appear only when you tap a word.",
  },
  {
    level: 1 as const,
    zhShort: "轻",
    enShort: "Light",
    zhName: "轻量提示",
    enName: "Light Hints",
    zhDesc: "仅为在学词与极低频生词显示微提示，尽量不打断阅读节奏。",
    enDesc: "Hints only for active learning words and rare vocabulary; keeps reading clean.",
  },
  {
    level: 2 as const,
    zhShort: "适中",
    enShort: "Balanced",
    zhName: "适中提示",
    enName: "Balanced Hints",
    zhDesc: "按你的阅读能力分与文本难度动态封顶提示密度，兼顾流畅与理解（推荐）。",
    enDesc: "Dynamically matches hint density to your rating and text difficulty (recommended).",
  },
  {
    level: 3 as const,
    zhShort: "丰富",
    enShort: "Rich",
    zhName: "丰富提示",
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

const SCALE_GUIDE_TIERS = [
  {
    cefr: "A1",
    range: "1000 – 1149",
    min: 1000,
    max: 1150,
    zhTitle: "起步入门",
    enTitle: "Starter",
    zhDesc: "高频日常短句、迷你故事与入门分级读物",
    enDesc: "Everyday phrases, mini stories, and starter graded readers",
  },
  {
    cefr: "A2",
    range: "1150 – 1299",
    min: 1150,
    max: 1300,
    zhTitle: "初级进阶",
    enTitle: "Elementary",
    zhDesc: "生活化对话、慢速播客与简单连载故事",
    enDesc: "Everyday dialogues, slow podcasts, and easy series",
  },
  {
    cefr: "B1",
    range: "1300 – 1499",
    min: 1300,
    max: 1500,
    zhTitle: "中级独立",
    enTitle: "Intermediate",
    zhDesc: "日常播客、轻松 YouTube 频道与入门原版书",
    enDesc: "Conversational podcasts, YouTube vlogs, and bridge novels",
  },
  {
    cefr: "B2",
    range: "1500 – 1699",
    min: 1500,
    max: 1700,
    zhTitle: "中高级流利",
    enTitle: "Upper-Intermediate",
    zhDesc: "原版畅销小说、主流外刊专栏与深度访谈",
    enDesc: "Native novels, mainstream journalism, and in-depth interviews",
  },
  {
    cefr: "C1",
    range: "1700 – 1849",
    min: 1700,
    max: 1850,
    zhTitle: "高级精通",
    enTitle: "Advanced",
    zhDesc: "长篇非虚构、专业播客与复杂叙事文学",
    enDesc: "Long-form nonfiction, expert podcasts, and complex fiction",
  },
  {
    cefr: "C2",
    range: "1850 – 2000",
    min: 1850,
    max: 2001,
    zhTitle: "母语级自如",
    enTitle: "Mastery",
    zhDesc: "经典名著、学术评论与地道文化梗几乎无障碍",
    enDesc: "Literary classics, academic essays, and native nuance",
  },
] as const;

const LISTEN_LINE_COLOR = "#3B82F6";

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
  const [scaleGuideOpen, setScaleGuideOpen] = useState(false);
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

  // Large 136px Hero Ring with outer dotted orbit + gradient arc
  const ringSize = 136;
  const ringCenter = ringSize / 2;
  const ringRadius = 50;
  const outerDotRadius = 60;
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

      const supabase = getSupabaseBrowserClient();
      const { data: sessionData } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
      const token = sessionData?.session?.access_token;
      if (!token) {
        setWashError(useZhLabels ? "请先登录后再进行云端洗词估分。" : "Please sign in to run calibration.");
        return;
      }
      const res = await fetch("/api/proficiency", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: "wash", lang: langCode, words: rawWords }),
      });
      const payload = (await res.json()) as { ok?: boolean; wash?: LingqWashResult; error?: string };
      if (!res.ok || !payload?.ok || !payload.wash) {
        setWashError(
          useZhLabels
            ? `暂无法评估 ${langNativeName} 词库，请稍后重试。`
            : `Unable to calibrate ${langNativeName} vocabulary right now.`
        );
        return;
      }
      setWashPreview(payload.wash);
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
            date: useZhLabels ? "本周" : "Now",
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
  const svgH = 156;
  const padLeft = 40;
  const padRight = 18;
  const padTop = 20;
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

  const sliderPct = (microHintLevel / 3) * 100;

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

      {/* 2x2 BENTO DASHBOARD GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* CARD 1 (Top-Left): 阅读能力评估 — 136px Hero Ring + Calibration Hint + Flow Mode */}
        <div className={`rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors ${theme.heroCard}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <h2 className={`text-base font-bold tracking-tight ${theme.headingText}`}>
                {useZhLabels ? "阅读能力评估" : `${langNativeName} Proficiency`}
              </h2>
              {isColdStart && (
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${theme.accentPill}`}>
                  {useZhLabels ? "初步估分中" : "Calibrating"}
                </span>
              )}
              <button
                type="button"
                onClick={() => setScaleGuideOpen(true)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium transition cursor-pointer ${theme.mutedText} ${theme.hoverAccentText}`}
              >
                <Info className="w-3 h-3" />
                <span>{useZhLabels ? "标尺说明" : "How it works"}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleFlowToggle}
              title={
                useZhLabels
                  ? "心流模式：只管读小说/听播客，正常计入输入量与时长，暂停能力分波动（YouTube 插件也可单独切换心流模式）"
                  : "Flow Mode: Enjoy freely—logs volume while pausing rating updates (YouTube extension also has its own Flow toggle)"
              }
              className={`h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
                flowMode ? theme.primaryBtn : theme.secondaryBtn
              }`}
            >
              <Waves className="w-3.5 h-3.5 shrink-0" />
              <span>
                {useZhLabels
                  ? flowMode
                    ? "心流 · 已开"
                    : "心流模式"
                  : flowMode
                    ? "Flow On"
                    : "Flow Mode"}
              </span>
            </button>
          </div>

          {/* Center 136px Confidence Ring */}
          <div className="flex flex-col items-center justify-center py-1 gap-3">
            <div className="relative flex items-center justify-center" style={{ width: ringSize, height: ringSize }}>
              <svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`} className="-rotate-90">
                <defs>
                  <linearGradient id={`ringGrad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor={theme.ringStroke} />
                    <stop offset="100%" stopColor="#F59E0B" />
                  </linearGradient>
                </defs>
                {/* Outer subtle dotted calibration orbit */}
                <circle
                  cx={ringCenter}
                  cy={ringCenter}
                  r={outerDotRadius}
                  fill="none"
                  stroke={theme.ringStroke}
                  strokeOpacity="0.28"
                  strokeWidth="2.5"
                  strokeDasharray="2 5.5"
                  strokeLinecap="round"
                />
                {/* Inner track */}
                <circle
                  cx={ringCenter}
                  cy={ringCenter}
                  r={ringRadius}
                  fill="none"
                  stroke={theme.ringTrack}
                  strokeWidth="8"
                />
                {/* Active gradient confidence arc */}
                <circle
                  cx={ringCenter}
                  cy={ringCenter}
                  r={ringRadius}
                  fill="none"
                  stroke={`url(#ringGrad-${uid})`}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold mb-1 ${theme.accentPill}`}>
                  {readTier.cefr}
                </span>
                <span className={`text-3xl font-extrabold tabular-nums tracking-tight ${theme.headingText}`}>
                  {state.readingRating}
                </span>
              </div>
            </div>

            <div className="text-center space-y-1.5">
              <div
                className={`text-sm font-bold tabular-nums ${theme.headingText}`}
                title={
                  useZhLabels
                    ? "系统根据你的真实查词频率评估当前分数，读得越多、估得越准"
                    : "Accuracy improves automatically as you read more texts"
                }
              >
                {useZhLabels
                  ? `${isColdStart ? "初步估分" : "阅读能力"} · 评估准确度 ${confPct}%`
                  : `${isColdStart ? "Initial Estimate" : "Reading"} · ${confPct}% Accuracy`}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                {isColdStart ? (
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold ${theme.subCard} ${theme.bodyText}`}>
                    <Sparkles className={`w-3 h-3 shrink-0 ${theme.accentText}`} />
                    {useZhLabels
                      ? `再读约 ${remainingCalibrationReads} 篇日常文章，分数会更准`
                      : `~${remainingCalibrationReads} more reads for a sharper score`}
                  </span>
                ) : (
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold tabular-nums ${theme.subCard} ${theme.bodyText}`}>
                    {useZhLabels
                      ? `听力 ${state.listeningRating} (${listenTier.cefr}) · 在学 ${activeLearningCount.toLocaleString()} · 毕业 ${graduatedCount.toLocaleString()}`
                      : `Listen ${state.listeningRating} (${listenTier.cefr}) · Active ${activeLearningCount.toLocaleString()} · Graduated ${graduatedCount.toLocaleString()}`}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Bottom inline micro-ledger */}
          <div className={`pt-2.5 border-t flex items-center justify-between text-[11px] tabular-nums ${theme.divider} ${theme.mutedText}`}>
            <span>
              {useZhLabels ? "在学词" : "Active"}{" "}
              <strong className={theme.headingText}>{activeLearningCount.toLocaleString()}</strong>
            </span>
            <span>
              {useZhLabels ? "毕业词" : "Graduated"}{" "}
              <strong className={theme.headingText}>{graduatedCount.toLocaleString()}</strong>
            </span>
            <span>
              {useZhLabels ? "听力" : "Listen"}{" "}
              <strong className={theme.headingText}>
                {state.listeningRating} ({listenTier.cefr})
              </strong>
            </span>
          </div>
        </div>

        {/* CARD 2 (Top-Right): 双轨能力趋势 — Dual Badges + Smooth Bezier + Latest Callout */}
        <div className={`rounded-2xl p-5 flex flex-col justify-between gap-3 ${theme.card}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className={`text-base font-bold tracking-tight ${theme.headingText}`}>
                {useZhLabels ? "双轨能力趋势" : "Dual-Track Trend"}
              </h3>
              <p className={`text-xs mt-0.5 ${theme.mutedText}`}>
                {useZhLabels ? "最近 6 周发展轨迹" : "1000–2000 reading & listening trajectory"}
              </p>
            </div>
            <span className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold tabular-nums ${theme.subCard} ${theme.bodyText}`}>
              {timeframeLabel}
            </span>
          </div>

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

            <div className={`px-2.5 py-1 rounded-xl text-[11px] font-bold tabular-nums shadow-xs ${theme.accentPill}`}>
              {useZhLabels ? "本周最新" : "Latest"} · {state.readingRating} / {state.listeningRating}
            </div>
          </div>

          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-40 overflow-visible">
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

            <path d={listenAreaPath} fill={`url(#listenGrad-${uid})`} />
            <path d={readAreaPath} fill={`url(#readGrad-${uid})`} />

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

            {listenPts.map((pt, i) => (
              <circle
                key={`lp-${i}`}
                cx={pt.x}
                cy={pt.y}
                r={i === listenPts.length - 1 ? 4.2 : 2.5}
                fill={LISTEN_LINE_COLOR}
                stroke="white"
                strokeWidth="1.3"
              />
            ))}
            {readPts.map((pt, i) => (
              <circle
                key={`rp-${i}`}
                cx={pt.x}
                cy={pt.y}
                r={i === readPts.length - 1 ? 4.8 : 2.8}
                fill={theme.ringStroke}
                stroke="white"
                strokeWidth="1.5"
              />
            ))}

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

        {/* CARD 3 (Bottom-Left): 成人具体词盲区 + 推荐 1 篇生活短文 CTA */}
        <div className={`rounded-2xl p-5 flex flex-col justify-between gap-4 ${theme.card}`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className={`text-base font-bold tracking-tight ${theme.headingText}`}>
                {useZhLabels ? "成人具体词盲区" : "Adult Concrete Blindspots"}
              </h3>
              <p className={`text-xs mt-0.5 ${theme.mutedText}`}>
                {useZhLabels ? "高频生活场景 · 需重点补齐" : "Everyday concrete domains to activate"}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {(["adult", "youth"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => handleAgeModeChange(mode)}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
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

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {domainMatrix.map((d) => (
                <span
                  key={d.label}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold ${
                    d.isGap
                      ? "bg-amber-100/90 text-amber-900 border border-amber-300/80 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700/60"
                      : `${theme.subCard} ${theme.bodyText}`
                  }`}
                >
                  {d.isGap ? (
                    <Search className="w-3.5 h-3.5 shrink-0 opacity-80" />
                  ) : (
                    <Utensils className="w-3.5 h-3.5 shrink-0 opacity-60" />
                  )}
                  <span>
                    {d.label} · {d.isGap ? (useZhLabels ? "待补齐" : "Gap") : useZhLabels ? "良好" : "Good"}
                  </span>
                </span>
              ))}
            </div>

            <p className={`text-xs text-center ${theme.mutedText}`}>
              {concreteBlindspots.length > 0
                ? useZhLabels
                  ? `发现 ${concreteBlindspots.length} 个生活短板领域，建议通过真实生活语境自然激活`
                  : `${concreteBlindspots.length} concrete gap(s) detected—best activated in real-life stories`
                : useZhLabels
                  ? "日常具体词覆盖均衡，继续保持 5% 甜区泛读即可"
                  : "Concrete everyday vocabulary looks balanced—keep reading in your 5% sweet spot"}
            </p>
          </div>

          <button
            type="button"
            onClick={onRecommendLifeLesson}
            disabled={!onRecommendLifeLesson}
            className={`w-full h-11 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer ${theme.primaryBtn}`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>
              {concreteBlindspots.length > 0
                ? useZhLabels
                  ? `推荐 1 篇「${concreteBlindspots[0]}」生活短文`
                  : `Read a "${concreteBlindspots[0]}" Story`
                : useZhLabels
                  ? "推荐 1 篇生活短文"
                  : "Explore a 5% Sweet-Spot Story"}
            </span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>

        {/* CARD 4 (Bottom-Right): 阅读微提示设置（4 档交互滑轨）+ 导入 LingQ 词库一次性洗词 */}
        <div className={`rounded-2xl p-5 flex flex-col justify-between gap-4 ${theme.card}`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className={`text-base font-bold tracking-tight ${theme.headingText}`}>
                {useZhLabels ? "阅读微提示设置" : "Micro-Hint Settings"}
              </h3>
              <p className={`text-xs mt-0.5 ${theme.mutedText}`}>
                {useZhLabels ? "智能标注辅助 · 已毕业词自动隐藏" : "Adaptive inline hints · mastered words hidden"}
              </p>
            </div>
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${theme.accentPill}`}>
              {useZhLabels ? activeHintOption.zhName : activeHintOption.enName}
            </span>
          </div>

          {/* 4-Stop Interactive Slider Track */}
          <div className="space-y-2.5">
            <div className="relative pt-3 pb-1 px-2">
              {/* Background Track */}
              <div className={`h-1.5 w-full rounded-full ${theme.barTrack}`} />
              {/* Active Filled Track */}
              <div
                className="h-1.5 rounded-full absolute top-3 left-2 transition-all duration-200"
                style={{
                  width: `calc(${sliderPct}% - ${sliderPct > 0 ? 16 * (sliderPct / 100) : 0}px)`,
                  backgroundColor: theme.ringStroke,
                }}
              />
              {/* 4 Clickable Stops */}
              <div className="relative flex items-center justify-between -mt-[11px]">
                {MICRO_HINT_OPTIONS.map((opt) => {
                  const isActive = microHintLevel === opt.level;
                  const isPassed = opt.level <= microHintLevel;
                  return (
                    <button
                      key={opt.level}
                      type="button"
                      onClick={() => handleMicroHintChange(opt.level)}
                      className="group flex flex-col items-center gap-1.5 cursor-pointer focus:outline-none"
                    >
                      <span
                        className={`rounded-full transition-all flex items-center justify-center ${
                          isActive ? "w-5 h-5 ring-4 ring-emerald-500/20 scale-110" : "w-3.5 h-3.5"
                        }`}
                        style={{
                          backgroundColor: isPassed ? theme.ringStroke : undefined,
                          border: isActive ? "2.5px solid white" : undefined,
                        }}
                      >
                        {!isPassed && (
                          <span className="w-3 h-3 rounded-full bg-slate-300 dark:bg-slate-600 group-hover:bg-slate-400 transition" />
                        )}
                      </span>
                      <span
                        className={`text-xs transition ${
                          isActive ? `font-bold ${theme.accentText}` : `font-medium ${theme.mutedText}`
                        }`}
                      >
                        {useZhLabels ? opt.zhShort : opt.enShort}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={`rounded-xl px-3 py-2 text-[11px] leading-relaxed flex items-start gap-2 ${theme.subCard}`}>
              <Info className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${theme.accentText}`} />
              <span className={theme.bodyText}>
                {useZhLabels ? activeHintOption.zhDesc : activeHintOption.enDesc}
              </span>
            </div>
          </div>

          {/* Full-Width LingQ One-Time Wash CTA */}
          <div className="space-y-1.5">
            <button
              type="button"
              disabled={washLoading}
              onClick={() => washFileInputRef.current?.click()}
              className="w-full h-11 px-4 rounded-xl bg-amber-300/90 hover:bg-amber-300 text-amber-950 border border-amber-400/70 text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer shadow-xs disabled:opacity-50"
            >
              {washLoading ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <CloudUpload className="w-4 h-4 shrink-0" />
              )}
              <span>
                {useZhLabels
                  ? "导入 LingQ 词库（一次性清洗估分）"
                  : "Wash LingQ Export (One-Time Calibration)"}
              </span>
            </button>
            <p className={`text-[11px] text-center ${theme.mutedText}`}>
              {useZhLabels
                ? `自动剔除脏词与重复项，一键同步 ${state.readingRating} 分基准`
                : `Auto-removes noise & duplicates to calibrate your ${state.readingRating} baseline`}
            </p>
          </div>
        </div>
      </div>

      {/* Lektio 1000–2000 Scale & Methodology Explainer Modal */}
      {scaleGuideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
          onClick={() => setScaleGuideOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={useZhLabels ? "Lektio 1000–2000 能力标尺说明" : "Lektio 1000–2000 Scale Guide"}
        >
          <div
            className={`w-full max-w-2xl max-h-[85vh] rounded-2xl shadow-2xl border ${theme.divider} ${theme.heroCard} flex flex-col overflow-hidden`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`px-5 py-4 border-b ${theme.divider} flex items-center justify-between gap-3`}>
              <div>
                <h3 className={`text-base font-bold ${theme.headingText}`}>
                  {useZhLabels ? "Lektio 1000–2000 能力标尺说明" : "Lektio 1000–2000 Scale Guide"}
                </h3>
                <p className={`text-xs mt-0.5 ${theme.mutedText}`}>
                  {useZhLabels
                    ? "同一套分数同时衡量你的语言能力与文章难度，跨语种通用"
                    : "One unified scale for both your proficiency and text difficulty across every language"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScaleGuideOpen(false)}
                aria-label={useZhLabels ? "关闭" : "Close"}
                className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition ${theme.subCard} ${theme.mutedText} ${theme.hoverAccentText}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs leading-relaxed">
              {/* Section 1: 6-tier CEFR mapping */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className={`text-sm font-bold ${theme.headingText}`}>
                    {useZhLabels ? "1. 分数段与等级对照" : "1. Score Bands & CEFR Levels"}
                  </h4>
                  <span className={`text-[11px] font-semibold tabular-nums ${theme.accentText}`}>
                    {useZhLabels
                      ? `当前：${state.readingRating}（${readTier.cefr}）`
                      : `Current: ${state.readingRating} (${readTier.cefr})`}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SCALE_GUIDE_TIERS.map((tier) => {
                    const isCurrent = state.readingRating >= tier.min && state.readingRating < tier.max;
                    return (
                      <div
                        key={tier.cefr}
                        className={`rounded-xl p-3 border transition ${
                          isCurrent
                            ? `border-emerald-500/80 bg-emerald-50/50 dark:bg-emerald-950/35`
                            : `${theme.divider} ${theme.subCard}`
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-bold ${
                                isCurrent ? "bg-emerald-600 text-white" : theme.accentPill
                              }`}
                            >
                              {tier.cefr}
                            </span>
                            <span className={`font-bold ${theme.headingText}`}>
                              {useZhLabels ? tier.zhTitle : tier.enTitle}
                            </span>
                          </div>
                          <span className={`text-[11px] font-semibold tabular-nums ${theme.mutedText}`}>
                            {tier.range}
                          </span>
                        </div>
                        <p className={`mt-1.5 text-[11px] ${theme.mutedText}`}>
                          {useZhLabels ? tier.zhDesc : tier.enDesc}
                        </p>
                        {isCurrent && (
                          <p className={`mt-1 text-[10.5px] font-semibold ${theme.accentText}`}>
                            {useZhLabels
                              ? `你当前在这里 · ${state.readingRating} 分`
                              : `You are here · ${state.readingRating}`}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Section 2: How the score is calculated */}
              <div className="space-y-2">
                <h4 className={`text-sm font-bold ${theme.headingText}`}>
                  {useZhLabels ? "2. 分数是怎么算出来的？" : "2. How Is Your Score Calculated?"}
                </h4>
                <ul className={`space-y-1.5 list-disc pl-4 ${theme.bodyText}`}>
                  <li>
                    {useZhLabels
                      ? "按真实阅读与听力表现动态更新：每读完一篇课文或听完一段播客/YouTube，系统会对比「内容难度」与你的「查词比例、阅读流畅度」，像国际象棋等级分一样平滑微调。"
                      : "Dynamic updates from real immersion: after each lesson, podcast, or YouTube session, Lektio compares content difficulty against your lookup rate and reading flow to adjust your rating smoothly."}
                  </li>
                  <li>
                    {useZhLabels
                      ? "读得越多越准：刚起步时样本少，「评估准确度」较低，分数会快速向你的真实水平靠拢；读满 5–10 篇后趋于稳定，人名、地名等专有名词会自动排除干扰。"
                      : "Higher accuracy over time: early sessions calibrate quickly with wider steps; after 5–10 sessions your score stabilizes, and proper nouns or noisy tokens are filtered out."}
                  </li>
                  <li>
                    {useZhLabels
                      ? "阅读与听力双轨独立：两项分数互不干扰；开启「心流模式」时可随时暂停分数波动，只记录阅读字数与听力时长。"
                      : "Separate reading & listening tracks: both scores evolve independently, and Flow Mode lets you freeze rating changes anytime while still logging volume."}
                  </li>
                </ul>
              </div>

              {/* Section 3: Why 1000-2000 instead of Known Words */}
              <div className="space-y-2">
                <h4 className={`text-sm font-bold ${theme.headingText}`}>
                  {useZhLabels
                    ? "3. 为什么选 1000–2000 标尺，而不是数「已知词数」？"
                    : "3. Why a 1000–2000 Scale Instead of Known Words?"}
                </h4>
                <div className={`rounded-xl p-3.5 space-y-1.5 ${theme.subCard} ${theme.bodyText}`}>
                  <p>
                    {useZhLabels
                      ? "• 一把尺子同时量「人」和「内容」：类似英文蓝思值（Lexile），你的能力和每篇文章/视频都落在同一把 1000–2000 标尺上，选接近自己分数的材料，就是最顺手的 i+1 舒适区。"
                      : "• One ruler for both you and your content: like Lexile, both your skill and every text/video share the 1000–2000 scale, making it effortless to pick i+1 sweet-spot material."}
                  </p>
                  <p>
                    {useZhLabels
                      ? "• 跨语种可比、拒绝数字注水：不同语种的词形变化和分词规则差异极大，「滑过即已知」还会把人名、拼写变体算进词量；统一标尺在英语、西语、日语、德语里含义完全一致。"
                      : "• Cross-language & noise-resistant: raw word counts inflate with inflections, names, and skimmed pages and cannot compare across languages; a unified 1000–2000 scale means the same thing in every language."}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
