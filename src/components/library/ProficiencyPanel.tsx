"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Headphones,
  BookOpen,
  Sparkles,
  Upload,
  Waves,
  Loader2,
  X,
  Info,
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
}

const MICRO_HINT_OPTIONS = [
  {
    level: 0 as const,
    zhLabel: "1 关闭",
    enLabel: "1 Off",
    zhDesc: "完全关闭行内微提示，保持纯净原文阅读体验，仅在点击查词时弹窗。",
    enDesc: "No inline hints—pure immersion. Definitions appear only when you tap a word.",
  },
  {
    level: 1 as const,
    zhLabel: "2 轻量",
    enLabel: "2 Light",
    zhDesc: "仅对你在学词与极低频生词显示微提示，已毕业掌握词自动隐藏。",
    enDesc: "Hints only for active learning words and very rare vocabulary; mastered words stay clean.",
  },
  {
    level: 2 as const,
    zhLabel: "3 均衡",
    enLabel: "3 Balanced",
    zhDesc: "按你的阅读能力分与当前文本难度动态封顶提示密度，兼顾流畅度与理解度（推荐）。",
    enDesc: "Dynamically matches hint density to your rating and text difficulty (recommended).",
  },
  {
    level: 3 as const,
    zhLabel: "4 详细",
    enLabel: "4 Rich",
    zhDesc: "覆盖更广的中低频生词与在学词，适合精读或跨级挑战更高难度的材料。",
    enDesc: "Broader coverage for mid-to-low frequency words—ideal for stretching into harder texts.",
  },
];

const LISTEN_LINE_COLOR = "#64748B";

export default function ProficiencyPanel({
  userId,
  langCode,
  langNativeName,
  useZhLabels,
  activeLearningCount,
  graduatedCount,
}: ProficiencyPanelProps) {
  const { theme } = useUiTheme();
  const [record, setRecord] = useState<StoredProficiencyRecord>(() =>
    loadProficiencyRecord(userId, langCode)
  );
  const [expanded, setExpanded] = useState(false);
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
  const isColdStart = state.readingConfidence < 0.5;
  const activeHintOption =
    MICRO_HINT_OPTIONS.find((o) => o.level === microHintLevel) ?? MICRO_HINT_OPTIONS[2];

  // SVG Confidence Ring geometry
  const ringRadius = 30;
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
      setExpanded(true);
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

  // Dual solid-line chart with horizontal gridlines & timeframe label
  const chartPoints =
    history.length >= 2
      ? history
      : [
          {
            date: history[0]?.date || "Start",
            readingRating: state.readingRating,
            listeningRating: state.listeningRating,
          },
          {
            date: "Now",
            readingRating: state.readingRating,
            listeningRating: state.listeningRating,
          },
        ];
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
  const svgW = 340;
  const svgH = 92;
  const padLeft = 34;
  const padRight = 10;
  const padTop = 10;
  const padBottom = 14;
  const toX = (idx: number) =>
    padLeft + (idx / Math.max(1, chartPoints.length - 1)) * (svgW - padLeft - padRight);
  const toY = (val: number) =>
    svgH - padBottom - ((val - minVal) / valSpan) * (svgH - padTop - padBottom);
  const readLine = chartPoints.map((p, i) => `${toX(i)},${toY(p.readingRating)}`).join(" ");
  const listenLine = chartPoints.map((p, i) => `${toX(i)},${toY(p.listeningRating)}`).join(" ");
  const timeframeLabel =
    history.length >= 2
      ? `${history[0].date.slice(5)} → ${history[history.length - 1].date.slice(5)}`
      : useZhLabels
        ? "近 30 天趋势"
        : "Last 30 Days";

  return (
    <div
      data-tour="proficiency-panel"
      className={`rounded-2xl px-4 py-4 space-y-3.5 transition-colors ${theme.heroCard}`}
    >
      {/* Hidden input for Phase 4 one-time LingQ wash-and-discard */}
      <input
        ref={washFileInputRef}
        type="file"
        accept=".txt,.csv,.json"
        onChange={handleLingqWashFile}
        className="hidden"
      />

      {/* (a) 3-Column Horizontal Hero: Confidence Ring (L) | Scale + Blindspots (M) | Stacked Controls (R) */}
      <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr_auto] items-center gap-4">
        {/* Column 1: Confidence Ring */}
        <div className="flex items-center gap-3.5">
          <div className="relative w-[76px] h-[76px] shrink-0 flex items-center justify-center">
            <svg className="w-[76px] h-[76px] -rotate-90" viewBox="0 0 76 76">
              <circle
                cx="38"
                cy="38"
                r={ringRadius}
                fill="none"
                stroke={theme.ringTrack}
                strokeWidth="6"
              />
              <circle
                cx="38"
                cy="38"
                r={ringRadius}
                fill="none"
                stroke={theme.ringStroke}
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringDashOffset}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
              <span className={`text-base font-extrabold tabular-nums ${theme.headingText}`}>
                {state.readingRating}
              </span>
              <span className={`text-[11px] font-bold mt-0.5 ${theme.accentText}`}>
                {readTier.cefr}
              </span>
            </div>
          </div>

          <div className="lg:hidden space-y-1">
            <div className={`text-sm font-bold ${theme.headingText}`}>
              {useZhLabels ? `${langNativeName} 综合能力` : `${langNativeName} Proficiency`}
            </div>
            <span
              className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${theme.accentPill}`}
            >
              {useZhLabels ? `置信度 ${confPct}%` : `Confidence ${confPct}%`}
              {isColdStart ? (useZhLabels ? " · 冷启动" : " · Calibrating") : ""}
            </span>
          </div>
        </div>

        {/* Column 2: Compact 1000->2000 Scale + Blindspot Pills stacked */}
        <div className="min-w-0 space-y-2.5">
          <div className="hidden lg:flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={`text-sm font-bold ${theme.headingText}`}>
                {useZhLabels ? `${langNativeName} 综合能力` : `${langNativeName} Proficiency`}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${theme.accentPill}`}
              >
                {useZhLabels ? `置信度 ${confPct}%` : `Confidence ${confPct}%`}
                {isColdStart ? (useZhLabels ? " · 冷启动校准中" : " · Calibrating") : ""}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className={`h-7 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer ${theme.secondaryBtn}`}
            >
              {useZhLabels ? (expanded ? "收起详情" : "趋势与微提示") : expanded ? "Hide" : "Trends & Hints"}
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
              />
            </button>
          </div>

          {/* Unified 1000-2000 Scale Progress Bar */}
          <div className="space-y-1.5">
            <div className={`h-2 w-full rounded-full overflow-hidden ${theme.barTrack}`}>
              <div
                className={`h-full rounded-full transition-all ${theme.barFill}`}
                style={{
                  width: `${Math.max(3, Math.min(100, ((state.readingRating - 1000) / 1000) * 100))}%`,
                }}
              />
            </div>
            <div className={`grid grid-cols-6 gap-1 text-[10px] tabular-nums ${theme.mutedText}`}>
              {LEKTIO_SCALE_TIERS.map((tier) => {
                const isCurrent = tier.cefr === readTier.cefr;
                return (
                  <div
                    key={tier.cefr}
                    className={isCurrent ? `font-bold ${theme.accentText}` : ""}
                  >
                    <span>{tier.cefr}</span>{" "}
                    <span className="opacity-75">{tier.min}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Adult Concrete Blindspot Pills (stacked inside middle column when detected) */}
          {concreteBlindspots.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className={`font-semibold ${theme.mutedText}`}>
                {useZhLabels ? "具体词盲区：" : "Blindspots:"}
              </span>
              {concreteBlindspots.map((domain) => (
                <span
                  key={domain}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${theme.accentPill}`}
                >
                  {domain} · {useZhLabels ? "待补齐" : "Gap"}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Column 3: Stacked Primary Flow Mode + Secondary LingQ Wash */}
        <div className="flex flex-row lg:flex-col items-stretch gap-2 lg:min-w-[152px]">
          <button
            type="button"
            onClick={handleFlowToggle}
            title={
              useZhLabels
                ? "心流模式：只管看视频/读小说，正常计入输入量与时长，暂停能力分波动"
                : "Flow Mode: Enjoy freely—logs reading/listening volume while pausing rating updates"
            }
            className={`flex-1 lg:flex-none h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
              flowMode ? theme.primaryBtn : theme.chipActive
            }`}
          >
            <Waves className="w-3.5 h-3.5 shrink-0" />
            <span>
              {useZhLabels
                ? flowMode
                  ? "心流模式 · 已开"
                  : "开启心流模式"
                : flowMode
                  ? "Flow · Active"
                  : "Flow Mode"}
            </span>
          </button>

          <button
            type="button"
            disabled={washLoading}
            onClick={() => washFileInputRef.current?.click()}
            className={`flex-1 lg:flex-none h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${theme.secondaryBtn}`}
          >
            {washLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Upload className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{useZhLabels ? "LingQ 洗词估分" : "Wash LingQ"}</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className={`lg:hidden h-9 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer ${theme.secondaryBtn}`}
          >
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
            />
          </button>
        </div>
      </div>

      {/* (d) Compact 5-Column Ledger Alignment */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs tabular-nums">
        <div className={`rounded-xl px-3 py-2 flex flex-col justify-between ${theme.subCard}`}>
          <span className={`text-[11px] inline-flex items-center gap-1 ${theme.mutedText}`}>
            <BookOpen className="w-3 h-3" />
            {useZhLabels ? "阅读能力" : "Reading"}
          </span>
          <span className={`text-sm font-bold mt-0.5 ${theme.headingText}`}>
            {state.readingRating}{" "}
            <span className={`text-[11px] font-semibold ${theme.accentText}`}>{readTier.cefr}</span>
          </span>
        </div>

        <div className={`rounded-xl px-3 py-2 flex flex-col justify-between ${theme.subCard}`}>
          <span className={`text-[11px] inline-flex items-center gap-1 ${theme.mutedText}`}>
            <Headphones className="w-3 h-3" />
            {useZhLabels ? "听力能力" : "Listening"}
          </span>
          <span className={`text-sm font-bold mt-0.5 ${theme.headingText}`}>
            {state.listeningRating}{" "}
            <span className="text-[11px] font-semibold text-slate-500">{listenTier.cefr}</span>
          </span>
        </div>

        <div className={`rounded-xl px-3 py-2 flex flex-col justify-between ${theme.subCard}`}>
          <span className={`text-[11px] ${theme.mutedText}`}>
            {useZhLabels ? "评估置信度" : "Confidence"}
          </span>
          <span className={`text-sm font-bold mt-0.5 ${theme.headingText}`}>
            {confPct}%
          </span>
        </div>

        <div className={`rounded-xl px-3 py-2 flex flex-col justify-between ${theme.subCard}`}>
          <span className={`text-[11px] ${theme.mutedText}`}>
            {useZhLabels ? "在学词" : "Active"}
          </span>
          <span className={`text-sm font-bold mt-0.5 ${theme.headingText}`}>
            {activeLearningCount.toLocaleString()}
          </span>
        </div>

        <div className={`rounded-xl px-3 py-2 flex flex-col justify-between col-span-2 sm:col-span-1 ${theme.subCard}`}>
          <span className={`text-[11px] ${theme.mutedText}`}>
            {useZhLabels ? "已毕业词" : "Mastered"}
          </span>
          <span className={`text-sm font-bold mt-0.5 ${theme.headingText}`}>
            {graduatedCount.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Wash Error */}
      {washError && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 flex items-center justify-between">
          <span>{washError}</span>
          <button type="button" onClick={() => setWashError(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Phase 4 One-Time LingQ Wash Preview Banner */}
      {washPreview && (
        <div className={`rounded-xl p-3.5 space-y-2.5 ${theme.card}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Sparkles className="w-4 h-4" />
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

      {/* Expandable Detail Drawer: Dual Solid Trend Curve + 4-Step Micro-Hint Callout + Age Mode */}
      {expanded && (
        <div className={`pt-3 border-t ${theme.divider} grid grid-cols-1 md:grid-cols-2 gap-3`}>
          {/* (c) Dual Solid Lines Chart (Primary Theme Read vs Slate-Blue #64748B Listen) + Gridlines + Timeframe */}
          <div className={`rounded-xl p-3 space-y-2 ${theme.subCard}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className={`font-semibold ${theme.headingText}`}>
                  {useZhLabels ? "阅读 vs 听力双轨趋势" : "Reading vs Listening"}
                </span>
                <span className={`text-[11px] tabular-nums ${theme.mutedText}`}>
                  {timeframeLabel}
                </span>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-semibold">
                <span className={`inline-flex items-center gap-1.5 ${theme.headingText}`}>
                  <span
                    className="w-2.5 h-0.5 rounded-full inline-block"
                    style={{ backgroundColor: theme.ringStroke }}
                  />
                  {useZhLabels ? "阅读" : "Read"}
                </span>
                <span className={`inline-flex items-center gap-1.5 ${theme.mutedText}`}>
                  <span
                    className="w-2.5 h-0.5 rounded-full inline-block"
                    style={{ backgroundColor: LISTEN_LINE_COLOR }}
                  />
                  {useZhLabels ? "听力" : "Listen"}
                </span>
              </div>
            </div>

            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-24 overflow-visible">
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
                      strokeOpacity="0.14"
                      strokeWidth="1"
                      strokeDasharray="2 3"
                    />
                    <text
                      x={padLeft - 5}
                      y={y + 3}
                      textAnchor="end"
                      fontSize="9"
                      fill="currentColor"
                      opacity="0.55"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {/* Solid Listening Line (#64748B) */}
              <polyline
                fill="none"
                stroke={LISTEN_LINE_COLOR}
                strokeWidth="2.2"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={listenLine}
              />
              {/* Solid Reading Line (Primary Theme Stroke) */}
              <polyline
                fill="none"
                stroke={theme.ringStroke}
                strokeWidth="2.6"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={readLine}
              />
            </svg>
          </div>

          {/* (b) 4-Step Micro-Hint Selector + Dynamic Explanation Callout Box + Content Age Mode */}
          <div className={`rounded-xl p-3 space-y-2.5 ${theme.subCard}`}>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className={`font-semibold ${theme.headingText}`}>
                  {useZhLabels ? "阅读微提示密度" : "Micro-Hint Density"}
                </span>
                <span className={`text-[11px] ${theme.mutedText}`}>
                  {useZhLabels ? "已毕业词自动隐藏" : "Mastered words suppressed"}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {MICRO_HINT_OPTIONS.map((opt) => (
                  <button
                    key={opt.level}
                    type="button"
                    onClick={() => handleMicroHintChange(opt.level)}
                    className={`h-8 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      microHintLevel === opt.level ? theme.chipActive : theme.chipInactive
                    }`}
                  >
                    {useZhLabels ? opt.zhLabel : opt.enLabel}
                  </button>
                ))}
              </div>

              {/* Dynamic Explanation Callout Box */}
              <div
                className={`rounded-xl px-3 py-2 text-[11px] leading-relaxed flex items-start gap-2 ${theme.card}`}
              >
                <Info className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${theme.accentText}`} />
                <span className={theme.bodyText}>
                  {useZhLabels ? activeHintOption.zhDesc : activeHintOption.enDesc}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
              <span className={`font-semibold ${theme.headingText}`}>
                {useZhLabels ? "推荐内容语境" : "Content Mode"}
              </span>
              <div className="flex items-center gap-1.5">
                {(["adult", "youth"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handleAgeModeChange(mode)}
                    className={`h-7 px-2.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      state.contentAgeMode === mode ? theme.chipActive : theme.chipInactive
                    }`}
                  >
                    {mode === "adult"
                      ? useZhLabels
                        ? "成人（避开低幼绘本）"
                        : "Adult"
                      : useZhLabels
                        ? "青少年"
                        : "Youth"}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
