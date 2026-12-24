"use client";

import { useEffect, useMemo, useState } from "react";
import { Pin, TrendingUp } from "lucide-react";
import { UIStrings } from "@/lib/i18n";
import {
  buildDateKeysForRange,
  fetchDailyStats,
  type DailyStatRow,
  type StatsTimeRange,
} from "@/lib/dailyStats";
import type { UILocale } from "@/lib/types";

export type TrendMetricId = "study" | "reading" | "listening" | "lingqs" | "known" | "coins";

const PINNED_METRIC_KEY = "lektio_pinned_stats_metric_v1";

const W = 720;
const H = 186;
const PAD_LEFT = 42;
const PAD_RIGHT = 18;
const PAD_TOP = 26;
const PAD_BOTTOM = 28;
const PLOT_W = W - PAD_LEFT - PAD_RIGHT;
const PLOT_H = H - PAD_TOP - PAD_BOTTOM;

function compactValue(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  if (Number.isInteger(v)) return String(v);
  return v.toFixed(1);
}

function niceAxisMax(rawMax: number): number {
  if (rawMax <= 0) return 10;
  if (rawMax <= 4) return 4;
  if (rawMax <= 8) return 8;
  const exp = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const frac = rawMax / exp;
  const nice = frac <= 1.2 ? 1.2 : frac <= 1.5 ? 1.5 : frac <= 2 ? 2 : frac <= 3 ? 3 : frac <= 5 ? 5 : 10;
  return Math.ceil(nice * exp);
}

interface Pt {
  x: number;
  y: number;
  value: number;
  key: string;
}

function smoothPath(pts: Pt[]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  const clampY = (y: number) => Math.max(PAD_TOP - 4, Math.min(PAD_TOP + PLOT_H, y));
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = clampY(p1.y + (p2.y - p0.y) / 6);
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = clampY(p2.y - (p3.y - p1.y) / 6);
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

function formatAxisTick(key: string): string {
  if (/^\d{4}-\d{2}$/.test(key)) return key.slice(2).replace("-", "/");
  if (/^\d{4}-\d{2}-\d{2}$/.test(key)) return key.slice(5).replace("-", "/");
  return key;
}

interface ChartCommonProps {
  legendLabel: string;
  keys: string[];
  values: number[];
  color: string;
  gradientId: string;
  unit: string;
  hoverIdx: number | null;
  onHover: (idx: number | null) => void;
  onSelect?: (idx: number) => void;
  clickableHint?: string;
}

function TrendAreaChart({
  legendLabel,
  keys,
  values,
  color,
  gradientId,
  unit,
  hoverIdx,
  onHover,
}: ChartCommonProps) {
  const n = values.length;
  const rawMax = Math.max(0, ...values);
  const axisMax = niceAxisMax(rawMax);
  const axisMid = Math.round((axisMax / 2) * 10) / 10;
  const baseline = PAD_TOP + PLOT_H;
  const stepX = n > 1 ? PLOT_W / (n - 1) : 0;

  const pts: Pt[] = values.map((value, i) => ({
    x: n > 1 ? PAD_LEFT + i * stepX : PAD_LEFT + PLOT_W / 2,
    y: PAD_TOP + PLOT_H - (value / axisMax) * PLOT_H,
    value,
    key: keys[i] || "",
  }));

  const lineD = smoothPath(pts);
  const areaD =
    pts.length > 0
      ? `${lineD} L ${pts[pts.length - 1].x.toFixed(2)} ${baseline.toFixed(2)} L ${pts[0].x.toFixed(2)} ${baseline.toFixed(2)} Z`
      : "";

  const tickStep = n <= 7 ? 1 : Math.max(1, Math.ceil((n - 1) / 6));

  function handleMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || n === 0) return;
    const vx = ((e.clientX - rect.left) / rect.width) * W;
    const idx = n > 1 ? Math.round((vx - PAD_LEFT) / stepX) : 0;
    onHover(Math.max(0, Math.min(n - 1, idx)));
  }

  const hovered = hoverIdx !== null && hoverIdx >= 0 && hoverIdx < n ? pts[hoverIdx] : null;
  const hoverDate = hovered?.key || "";
  const hoverText = hovered ? `${hovered.value.toLocaleString()} ${unit}` : "";
  const tipW = Math.min(
    220,
    Math.max(116, Math.max(hoverDate.length * 6.5 + 24, (hoverText.length + 3) * 6.8 + 24))
  );
  const tipH = 44;
  const tipX = hovered
    ? Math.max(PAD_LEFT, Math.min(W - tipW - 4, hovered.x - tipW / 2))
    : 0;
  const tipY = hovered ? Math.max(2, hovered.y - tipH - 12) : 0;

  const yTicks = [
    { frac: 1, val: axisMax },
    { frac: 0.5, val: axisMid },
    { frac: 0, val: 0 },
  ];

  return (
    <div className="rounded-xl border border-stone-200/70 bg-stone-50/40 px-3 pt-3 pb-2">
      <div className="flex items-center justify-between px-1 pb-1">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
          {legendLabel}
        </span>
        <span className="text-[11px] font-semibold text-stone-400 tabular-nums">
          {keys[0]} → {keys[keys.length - 1]}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto block select-none touch-pan-y"
        role="img"
        aria-label={legendLabel}
        onPointerMove={handleMove}
        onPointerLeave={() => onHover(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {yTicks.map((tick) => {
          const gy = PAD_TOP + PLOT_H * (1 - tick.frac);
          return (
            <g key={tick.frac}>
              <line
                x1={PAD_LEFT}
                y1={gy}
                x2={W - PAD_RIGHT}
                y2={gy}
                stroke={tick.frac === 0 ? "#cbd5e1" : "#e7e5e4"}
                strokeDasharray={tick.frac === 0 ? undefined : "3 4"}
                strokeWidth="1"
              />
              <text
                x={PAD_LEFT - 8}
                y={gy + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="#94a3b8"
              >
                {compactValue(tick.val)}
              </text>
            </g>
          );
        })}

        {areaD && <path d={areaD} fill={`url(#${gradientId})`} />}
        {lineD && (
          <path
            d={lineD}
            fill="none"
            stroke={color}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {pts.map((p, i) => {
          const active = hoverIdx === i;
          if (!active && n > 14) return null;
          return (
            <circle
              key={p.key || i}
              cx={p.x}
              cy={p.y}
              r={active ? 4.8 : 2.8}
              fill="#ffffff"
              stroke={color}
              strokeWidth={active ? 2.5 : 1.8}
            />
          );
        })}

        {keys.map((k, i) => {
          const isLast = i === n - 1;
          const show = i === 0 || isLast || (i % tickStep === 0 && n - 1 - i >= tickStep * 0.55);
          if (!show) return null;
          const x = Math.max(PAD_LEFT + 12, Math.min(W - PAD_RIGHT - 12, pts[i]?.x ?? 0));
          return (
            <text
              key={`x-${k}`}
              x={x}
              y={H - 7}
              textAnchor="middle"
              fontSize="10"
              fill={hoverIdx === i ? "#0f172a" : "#94a3b8"}
              fontWeight={hoverIdx === i ? 600 : 400}
            >
              {formatAxisTick(k)}
            </text>
          );
        })}

        {hovered && (
          <g pointerEvents="none">
            <line
              x1={hovered.x}
              y1={PAD_TOP - 4}
              x2={hovered.x}
              y2={baseline}
              stroke="#94a3b8"
              strokeWidth="1"
              strokeDasharray="3 3"
              opacity="0.7"
            />
            <rect
              x={tipX}
              y={tipY}
              width={tipW}
              height={tipH}
              rx="10"
              fill="#ffffff"
              stroke="#e2e8f0"
              strokeWidth="1"
            />
            <text x={tipX + 12} y={tipY + 17} fontSize="10" fill="#64748b">
              {hoverDate}
            </text>
            <text
              x={tipX + 12}
              y={tipY + 34}
              fontSize="12"
              fontWeight="700"
              fill={color}
            >
              {hoverText}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

function TrendBarChart({
  legendLabel,
  keys,
  values,
  color,
  gradientId,
  unit,
  hoverIdx,
  onHover,
  onSelect,
  clickableHint,
}: ChartCommonProps) {
  const n = values.length;
  const rawMax = Math.max(0, ...values);
  const axisMax = niceAxisMax(rawMax);
  const axisMid = Math.round((axisMax / 2) * 10) / 10;
  const baseline = PAD_TOP + PLOT_H;
  const slotW = n > 0 ? PLOT_W / n : PLOT_W;
  const barW = Math.max(4, Math.min(34, slotW * 0.62));
  const tickStep = n <= 8 ? 1 : Math.max(1, Math.ceil(n / 7));

  function handleMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || n === 0) return;
    const vx = ((e.clientX - rect.left) / rect.width) * W;
    const idx = Math.floor((vx - PAD_LEFT) / slotW);
    onHover(Math.max(0, Math.min(n - 1, idx)));
  }

  function handleClick(e: React.MouseEvent<SVGSVGElement>) {
    if (!onSelect || n === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const vx = ((e.clientX - rect.left) / rect.width) * W;
    const idx = Math.floor((vx - PAD_LEFT) / slotW);
    if (idx >= 0 && idx < n) {
      onSelect(idx);
    }
  }

  const hoveredVal = hoverIdx !== null && hoverIdx >= 0 && hoverIdx < n ? values[hoverIdx] : null;
  const hoveredKey = hoverIdx !== null && hoverIdx >= 0 && hoverIdx < n ? keys[hoverIdx] : "";
  const hoveredCenterX = hoverIdx !== null ? PAD_LEFT + (hoverIdx + 0.5) * slotW : 0;
  const hoveredTopY =
    hoveredVal !== null ? PAD_TOP + PLOT_H - (hoveredVal / axisMax) * PLOT_H : 0;
  const hoverText = hoveredVal !== null ? `${hoveredVal.toLocaleString()} ${unit}` : "";
  const tipW = Math.min(
    220,
    Math.max(116, Math.max(hoveredKey.length * 6.5 + 24, (hoverText.length + 3) * 6.8 + 24))
  );
  const tipH = 44;
  const tipX = Math.max(PAD_LEFT, Math.min(W - tipW - 4, hoveredCenterX - tipW / 2));
  const tipY = Math.max(2, hoveredTopY - tipH - 10);

  const yTicks = [
    { frac: 1, val: axisMax },
    { frac: 0.5, val: axisMid },
    { frac: 0, val: 0 },
  ];

  return (
    <div className="rounded-xl border border-stone-200/70 bg-stone-50/40 px-3 pt-3 pb-2">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
          <span className="w-2.5 h-2.5 rounded-[3px]" style={{ backgroundColor: color }} />
          {legendLabel}
          {clickableHint && (
            <span className="text-[10px] font-normal text-stone-400 ms-1">
              · {clickableHint}
            </span>
          )}
        </span>
        <span className="text-[11px] font-semibold text-stone-400 tabular-nums">
          {keys.length > 0 ? `${keys[0]} → ${keys[keys.length - 1]}` : ""}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={`w-full h-auto block select-none touch-pan-y ${onSelect ? "cursor-pointer" : ""}`}
        role="img"
        aria-label={legendLabel}
        onPointerMove={handleMove}
        onPointerLeave={() => onHover(null)}
        onClick={handleClick}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.92" />
            <stop offset="100%" stopColor={color} stopOpacity="0.58" />
          </linearGradient>
        </defs>

        {yTicks.map((tick) => {
          const gy = PAD_TOP + PLOT_H * (1 - tick.frac);
          return (
            <g key={tick.frac}>
              <line
                x1={PAD_LEFT}
                y1={gy}
                x2={W - PAD_RIGHT}
                y2={gy}
                stroke={tick.frac === 0 ? "#cbd5e1" : "#e7e5e4"}
                strokeDasharray={tick.frac === 0 ? undefined : "3 4"}
                strokeWidth="1"
              />
              <text
                x={PAD_LEFT - 8}
                y={gy + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="#94a3b8"
              >
                {compactValue(tick.val)}
              </text>
            </g>
          );
        })}

        {values.map((val, i) => {
          const h = Math.max(val > 0 ? 3 : 0, (val / axisMax) * PLOT_H);
          const x = PAD_LEFT + (i + 0.5) * slotW - barW / 2;
          const y = baseline - h;
          const active = hoverIdx === i;
          const dimmed = hoverIdx !== null && !active;
          return (
            <g key={keys[i] || i}>
              <rect
                x={x}
                y={y}
                width={barW}
                height={h}
                rx={Math.min(4, barW / 2)}
                fill={active ? color : `url(#${gradientId})`}
                opacity={dimmed ? 0.42 : 1}
              />
              {n <= 12 && val > 0 && (
                <text
                  x={x + barW / 2}
                  y={Math.max(14, y - 6)}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight={active ? 700 : 500}
                  fill={active ? color : "#64748b"}
                >
                  {compactValue(val)}
                </text>
              )}
            </g>
          );
        })}

        {keys.map((k, i) => {
          const isLast = i === n - 1;
          const show = i === 0 || isLast || (i % tickStep === 0 && n - 1 - i >= tickStep * 0.55);
          if (!show) return null;
          const cx = PAD_LEFT + (i + 0.5) * slotW;
          return (
            <text
              key={`bx-${k}`}
              x={Math.max(PAD_LEFT + 12, Math.min(W - PAD_RIGHT - 12, cx))}
              y={H - 7}
              textAnchor="middle"
              fontSize="10"
              fill={hoverIdx === i ? "#0f172a" : "#94a3b8"}
              fontWeight={hoverIdx === i ? 600 : 400}
            >
              {formatAxisTick(k)}
            </text>
          );
        })}

        {hoverIdx !== null && hoveredVal !== null && (
          <g pointerEvents="none">
            <rect
              x={tipX}
              y={tipY}
              width={tipW}
              height={tipH}
              rx="10"
              fill="#ffffff"
              stroke="#e2e8f0"
              strokeWidth="1"
            />
            <text x={tipX + 12} y={tipY + 17} fontSize="10" fill="#64748b">
              {hoveredKey}
            </text>
            <text
              x={tipX + 12}
              y={tipY + 34}
              fontSize="12"
              fontWeight="700"
              fill={color}
            >
              {hoverText}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

interface MetricMethodCopy {
  title: string;
  what: string;
  why: string;
  how: string;
  bottomLine: string;
}

function getMetricMethodCopy(
  metric: TrendMetricId,
  isZh: boolean,
  effectiveWpm: number
): MetricMethodCopy {
  if (!isZh) {
    const map: Record<TrendMetricId, MetricMethodCopy> = {
      study: {
        title: "Study Time",
        what: "Total estimated study time combining reading time (converted from words read) and listening time.",
        why: "Shows your true daily time investment regardless of whether you read more or listen more.",
        how: `Calculated as Reading Words ÷ ${effectiveWpm} WPM + Listening Minutes (in hours).`,
        bottomLine: "Track total time in the language — steady daily minutes compound into fluency.",
      },
      known: {
        title: "Known Words",
        what: "Every single word you understand while reading — marked Known (✓) or auto-graduated blue words (phrases excluded).",
        why: "95%+ coverage (~4.5%–5.5% unknown) unlocks effortless extensive reading and natural listening.",
        how: "Mark Known in the reader or finish a page to graduate untouched blue words automatically.",
        bottomLine: "Read, listen, and save LingQs steadily — your curve climbs naturally.",
      },
      reading: {
        title: "Words of Reading",
        what: "Total words read across Lektio lessons plus offline reading logged manually.",
        why: "High-volume comprehensible reading is the fastest driver of vocabulary and grammar intuition.",
        how: "1 Coin per 10 words read; manual logs sync straight into daily and cumulative charts.",
        bottomLine: "Consistent daily volume compounds faster than occasional marathons.",
      },
      listening: {
        title: "Hours of Listening",
        what: "Audio minutes listened in Lektio (books, podcasts, YouTube) plus manual external logs.",
        why: "Repeated listening builds phonological memory and real-time spoken comprehension.",
        how: "300 Coins per hour (5 Coins per minute), synced into both charts.",
        bottomLine: "Pair audio with texts you already read to multiply retention.",
      },
      lingqs: {
        title: "LingQs Created",
        what: "New vocabulary cards saved into your active learning queue (Status 1–4).",
        why: "Highlighting uncertain words turns encounters into spaced-repetition touchpoints.",
        how: "5 × frequency multiplier Coins per new LingQ, feeding your FSRS review deck.",
        bottomLine: "Collect useful words in context rather than memorizing isolated lists.",
      },
      coins: {
        title: "Coins",
        what: "Unified activity score: reading (1/10 words), listening (300/hr), new/known (5×freq), level-up (1×freq).",
        why: "Keeps daily habits balanced across reading, listening, and review.",
        how: "Hit your daily goal to keep the streak alive, or spend 50 Coins to repair a missed day.",
        bottomLine: "Steady daily Coins beat single-day sprints.",
      },
    };
    return map[metric];
  }

  const mapZh: Record<TrendMetricId, MetricMethodCopy> = {
    study: {
      title: "学习时长（Study Time）",
      what: "综合投入时长，由阅读折算时长与听力时长相加得到，完整覆盖历史与本站每日记录。",
      why: "无论当天偏精读还是偏泛听，都能用「小时」直观看到真实语言沉浸总量。",
      how: `按「阅读字数 ÷ ${effectiveWpm} WPM + 听力分钟数」换算为小时（h）。`,
      bottomLine: "语言习得首先是有效时长积累，每天稳住沉浸时间比单次冲刺更关键。",
    },
    known: {
      title: "已知词（Known Words）",
      what: "精读中已掌握的独立单词总数，含手动标熟（✓）和翻页自动毕业的蓝词（短语单独统计）。",
      why: "保持 4.5%–5.5% 生词率（约 95% 覆盖率）是自然扩词与流畅阅读的黄金区间。",
      how: "阅读器点 ✓ 或完成一页自动标熟；新词按「5 × 词频倍率（1×–4×）」结算硬币。",
      bottomLine: "坚持每天读原版、听播客、收词卡，已知词曲线会稳步爬升。",
    },
    reading: {
      title: "阅读字数（Words of Reading）",
      what: "累计 Lektio 课程阅读字数，以及手动补录的纸质书/外部阅读字数。",
      why: "大量可理解阅读是扩大词汇量、建立语感最稳妥的引擎。",
      how: "每读 10 词 = +1 硬币，完成课程或补录后实时同步趋势图。",
      bottomLine: "每天稳定读 500–1,000 词，长期复利远胜偶尔突击。",
    },
    listening: {
      title: "听力时长（Hours of Listening）",
      what: "记录 Lektio 内有声书、播客、YouTube 时长及手动补录的外部听力。",
      why: "高频听力建立声音与词义的直接连接，打破「看得懂听不懂」。",
      how: "每小时 +300 硬币（每分钟 +5 硬币），实时同步累计与分期柱图。",
      bottomLine: "先精读再泛听同一章节或播客，留存率最高。",
    },
    lingqs: {
      title: "新建词卡（LingQs Created）",
      what: "把蓝色生词或地道表达保存为学习中词卡（状态 1–4）的数量。",
      why: "语境高亮让高频生词在后续章节自然复现。",
      how: "每张新词卡奖励「5 × 词频倍率」硬币，并进入 FSRS 科学复习。",
      bottomLine: "优先收集反复出现的实用词与短语，不必见词就存。",
    },
    coins: {
      title: "硬币（Coins）",
      what: "阅读（10 词=1 币）+ 听力（1h=300 币）+ 新建/标熟（5×词频）+ 升级（1×词频）。",
      why: "把读、听、查词、复习换算成同一把尺子，偏听或偏读都有正反馈。",
      how: "达标即点亮打卡；忙时可用 50 币补签保持弹性连胜。",
      bottomLine: "用每日硬币稳住节奏，比单次冲刺更重要。",
    },
  };
  return mapZh[metric];
}

export function LearningTrendCharts({
  userId,
  langCode,
  t,
  uiLocale,
  initialMetric,
  refreshKey = 0,
  wpm,
}: {
  userId: string;
  langCode: string;
  t: UIStrings;
  uiLocale?: UILocale;
  initialMetric?: TrendMetricId;
  refreshKey?: number;
  wpm?: number;
}) {
  const isZh = !uiLocale || uiLocale.startsWith("zh");
  const effectiveWpm = wpm && wpm > 0 ? wpm : 72;
  const [pinnedMetric, setPinnedMetric] = useState<TrendMetricId | null>(() => {
    if (typeof window === "undefined") return null;
    const saved = window.localStorage.getItem(PINNED_METRIC_KEY) as TrendMetricId | null;
    return saved || null;
  });
  const [metric, setMetric] = useState<TrendMetricId>(
    initialMetric || pinnedMetric || "known"
  );
  const [timeRange, setTimeRange] = useState<StatsTimeRange>("7d");
  const [customStart, setCustomStart] = useState<string>("");
  const [customEnd, setCustomEnd] = useState<string>("");
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [rows, setRows] = useState<Record<string, DailyStatRow>>({});
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const isCustomRange = Boolean(
    /^\d{4}-\d{2}-\d{2}$/.test(customStart) && /^\d{4}-\d{2}-\d{2}$/.test(customEnd)
  );

  useEffect(() => {
    if (initialMetric) {
      setMetric(initialMetric);
      setHoverIdx(null);
    }
  }, [initialMetric]);

  useEffect(() => {
    let active = true;
    fetchDailyStats(userId, langCode, 0).then((map) => {
      if (active) setRows(map);
    });
    return () => {
      active = false;
    };
  }, [userId, langCode, refreshKey]);

  const { earliestDate, latestDate } = useMemo(() => {
    const valid = Object.keys(rows)
      .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))
      .sort();
    const today = new Date().toISOString().slice(0, 10);
    return {
      earliestDate: valid[0] || today,
      latestDate: valid[valid.length - 1] || today,
    };
  }, [rows]);

  const { keys, periodValues, cumulativeValues, total, bucketMode } = useMemo(() => {
    let dateKeys: string[];
    if (isCustomRange) {
      const a = customStart <= customEnd ? customStart : customEnd;
      const b = customStart <= customEnd ? customEnd : customStart;
      const [sy, sm, sd] = a.split("-").map(Number);
      const [ey, em, ed] = b.split("-").map(Number);
      const start = new Date(sy, (sm || 1) - 1, sd || 1);
      const end = new Date(ey, (em || 1) - 1, ed || 1);
      const out: string[] = [];
      for (let d = new Date(start); d <= end && out.length < 1825; d.setDate(d.getDate() + 1)) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        out.push(`${y}-${m}-${day}`);
      }
      dateKeys = out.length > 0 ? out : [a];
    } else {
      dateKeys = buildDateKeysForRange(timeRange, Object.keys(rows));
    }

    const getDayVal = (k: string): number => {
      const r = rows[k];
      if (!r) return 0;
      if (metric === "study") {
        const readMin = (Number(r.words_read) || 0) / effectiveWpm;
        const listenMin = Number(r.listen_minutes) || 0;
        return Math.max(0, Math.round(((readMin + listenMin) / 60) * 100) / 100);
      }
      const field: keyof DailyStatRow =
        metric === "reading"
          ? "words_read"
          : metric === "listening"
            ? "listen_minutes"
            : metric === "lingqs"
              ? "lingqs_created"
              : metric === "known"
                ? "lexemes_graduated"
                : "coins_earned";
      return Math.max(0, Number(r[field]) || 0);
    };

    const mode: "daily" | "weekly" | "monthly" = isCustomRange
      ? dateKeys.length > 120
        ? "monthly"
        : dateKeys.length > 45
          ? "weekly"
          : "daily"
      : timeRange === "all" || timeRange === "180d" || dateKeys.length > 120
        ? "monthly"
        : timeRange === "90d"
          ? "weekly"
          : "daily";

    const bucketMap = new Map<string, number>();
    if (mode === "monthly") {
      for (const k of dateKeys) {
        const ym = k.slice(0, 7);
        bucketMap.set(ym, (bucketMap.get(ym) ?? 0) + getDayVal(k));
      }
    } else if (mode === "weekly") {
      for (let i = 0; i < dateKeys.length; i += 7) {
        const slice = dateKeys.slice(i, i + 7);
        const label = slice[0];
        let sum = 0;
        for (const k of slice) sum += getDayVal(k);
        bucketMap.set(label, Math.round(sum * 10) / 10);
      }
    } else {
      for (const k of dateKeys) {
        bucketMap.set(k, Math.round(getDayVal(k) * 10) / 10);
      }
    }

    const outKeys = Array.from(bucketMap.keys());
    const outPeriod: number[] = [];
    const outCum: number[] = [];
    let running = 0;
    for (const k of outKeys) {
      const v = Math.round((bucketMap.get(k) ?? 0) * 10) / 10;
      running = Math.round((running + v) * 10) / 10;
      outPeriod.push(v);
      outCum.push(running);
    }
    return {
      keys: outKeys,
      periodValues: outPeriod,
      cumulativeValues: outCum,
      total: running,
      bucketMode: mode,
    };
  }, [rows, metric, timeRange, isCustomRange, customStart, customEnd, effectiveWpm]);

  function handleBarSelect(idx: number) {
    const k = keys[idx];
    if (!k) return;
    setHoverIdx(null);
    if (bucketMode === "monthly" && /^\d{4}-\d{2}$/.test(k)) {
      const [y, m] = k.split("-").map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      setCustomStart(`${k}-01`);
      setCustomEnd(`${k}-${String(lastDay).padStart(2, "0")}`);
      setSelectedDay(null);
      return;
    }
    if (bucketMode === "weekly" && /^\d{4}-\d{2}-\d{2}$/.test(k)) {
      const [y, m, d] = k.split("-").map(Number);
      const end = new Date(y, (m || 1) - 1, (d || 1) + 6);
      const ey = end.getFullYear();
      const em = String(end.getMonth() + 1).padStart(2, "0");
      const ed = String(end.getDate()).padStart(2, "0");
      setCustomStart(k);
      setCustomEnd(`${ey}-${em}-${ed}`);
      setSelectedDay(null);
      return;
    }
    if (bucketMode === "daily" && /^\d{4}-\d{2}-\d{2}$/.test(k)) {
      setSelectedDay((prev) => (prev === k ? null : k));
    }
  }

  function resetCustomRange() {
    setCustomStart("");
    setCustomEnd("");
    setSelectedDay(null);
    setHoverIdx(null);
  }

  const activeDayKey =
    selectedDay ||
    (bucketMode === "daily" && hoverIdx !== null && keys[hoverIdx] ? keys[hoverIdx] : null);
  const activeDayRow = activeDayKey ? rows[activeDayKey] : undefined;

  const hasData = periodValues.some((v) => v > 0);
  const metricOptions: { id: TrendMetricId; label: string; unit: string }[] = [
    { id: "study", label: isZh ? "学习时长" : "Study Time", unit: isZh ? "小时" : "h" },
    { id: "known", label: isZh ? "新增已知词" : "Known Words", unit: isZh ? "词" : "words" },
    { id: "reading", label: isZh ? "阅读字数" : "Words of Reading", unit: isZh ? "词" : "words" },
    { id: "listening", label: isZh ? "听力时长" : "Listening Time", unit: isZh ? "分钟" : "min" },
    { id: "lingqs", label: isZh ? "新建词卡" : "LingQs Created", unit: isZh ? "词卡" : "cards" },
    { id: "coins", label: isZh ? "硬币" : "Coins", unit: isZh ? "币" : "coins" },
  ];
  const rangeOptions: { id: StatsTimeRange; label: string }[] = [
    { id: "today", label: isZh ? "今日" : "Today" },
    { id: "7d", label: isZh ? "近 7 天" : "7d" },
    { id: "30d", label: isZh ? "近 30 天" : "30d" },
    { id: "month", label: isZh ? "本月" : "Month" },
    { id: "90d", label: isZh ? "近 3 个月" : "3m" },
    { id: "180d", label: isZh ? "近 6 个月" : "6m" },
    { id: "all", label: isZh ? "全部时间" : "All" },
  ];
  const currentMeta = metricOptions.find((m) => m.id === metric) ?? metricOptions[0];
  const rangeLabel = rangeOptions.find((r) => r.id === timeRange)?.label ?? t.trendRange7;
  const methodCopy = getMetricMethodCopy(metric, isZh, effectiveWpm);

  const periodLegend =
    bucketMode === "monthly"
      ? isZh
        ? "每月新增 (Monthly)"
        : "Monthly"
      : bucketMode === "weekly"
        ? isZh
          ? "每周新增 (Weekly)"
          : "Weekly"
        : isZh
          ? "每日趋势 (Daily)"
          : "Daily";

  function togglePin() {
    const next = pinnedMetric === metric ? null : metric;
    setPinnedMetric(next);
    if (typeof window !== "undefined") {
      if (next) window.localStorage.setItem(PINNED_METRIC_KEY, next);
      else window.localStorage.removeItem(PINNED_METRIC_KEY);
    }
  }

  return (
    <div className="space-y-4">
      {/* Main Trend Card */}
      <div className="bg-white border border-stone-200/85 rounded-2xl p-5 space-y-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            <h2 className="font-serif text-lg font-bold text-slate-900">
              {isZh ? "指标趋势详情" : t.trendTitle}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <label className="relative inline-flex items-center">
              <span className="sr-only">{t.trendTitle}</span>
              <select
                value={metric}
                onChange={(e) => {
                  setMetric(e.target.value as TrendMetricId);
                  setHoverIdx(null);
                }}
                className="h-9 ps-3 pe-8 rounded-xl border border-stone-200/90 bg-stone-50 text-xs font-bold text-slate-900 focus:outline-none focus:border-emerald-500 cursor-pointer appearance-none"
              >
                {metricOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <svg
                className="pointer-events-none absolute end-2.5 w-3.5 h-3.5 text-stone-500"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </label>

            <button
              type="button"
              onClick={togglePin}
              className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer ${
                pinnedMetric === metric
                  ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                  : "bg-white border-stone-200 text-stone-600 hover:bg-stone-50"
              }`}
              title={isZh ? "置顶为默认展示指标" : "Pin as default metric"}
            >
              <Pin className="w-3.5 h-3.5" />
              <span>{pinnedMetric === metric ? (isZh ? "已置顶" : "Pinned") : isZh ? "置顶" : "Pin"}</span>
            </button>
          </div>
        </div>

        {/* Summary Banner */}
        <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/65 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-emerald-800/80 tracking-wide">
              {isCustomRange ? `${customStart} → ${customEnd}` : rangeLabel} · {currentMeta.label}
            </div>
            <div className="flex items-baseline gap-1.5 mt-0.5 leading-none">
              <span className="font-serif text-[26px] font-bold text-slate-900 tabular-nums">
                {total > 0 ? `+${total.toLocaleString()}` : "0"}
              </span>
              <span className="text-xs font-semibold text-emerald-700">
                {currentMeta.unit}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-0.5 p-0.5 rounded-xl bg-white border border-emerald-200/70 text-[11px] font-semibold">
            {rangeOptions.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setTimeRange(r.id);
                  setCustomStart("");
                  setCustomEnd("");
                  setSelectedDay(null);
                  setHoverIdx(null);
                }}
                className={`px-2.5 py-1.5 rounded-lg transition cursor-pointer whitespace-nowrap ${
                  !isCustomRange && timeRange === r.id
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "text-stone-500 hover:text-slate-900"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Date Range & Drill-down Jump Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5 text-stone-500">
            <span className="font-medium text-slate-600">
              {isZh ? "拉开看某天/某段：" : "Zoom to date:"}
            </span>
            <input
              type="date"
              value={customStart}
              min={earliestDate}
              max={latestDate}
              onChange={(e) => {
                const v = e.target.value;
                setCustomStart(v);
                if (!customEnd) setCustomEnd(v);
                setSelectedDay(null);
                setHoverIdx(null);
              }}
              aria-label={isZh ? "开始日期" : "Start date"}
              className="h-7 px-2 rounded-lg border border-stone-200 bg-white text-[11px] text-slate-700 focus:outline-none focus:border-emerald-500"
            />
            <span className="text-stone-400">→</span>
            <input
              type="date"
              value={customEnd}
              min={earliestDate}
              max={latestDate}
              onChange={(e) => {
                const v = e.target.value;
                setCustomEnd(v);
                if (!customStart) setCustomStart(v);
                setSelectedDay(null);
                setHoverIdx(null);
              }}
              aria-label={isZh ? "结束日期" : "End date"}
              className="h-7 px-2 rounded-lg border border-stone-200 bg-white text-[11px] text-slate-700 focus:outline-none focus:border-emerald-500"
            />
            {isCustomRange && (
              <button
                type="button"
                onClick={resetCustomRange}
                className="h-7 px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold transition cursor-pointer"
              >
                {isZh ? "返回预设" : "Reset"}
              </button>
            )}
          </div>
          {bucketMode !== "daily" && (
            <span className="text-[10.5px] text-stone-400">
              {isZh
                ? "点击下方任意柱子即可下钻到逐日明细"
                : "Click any bar below to zoom into daily details"}
            </span>
          )}
        </div>

        {!hasData && (
          <div className="text-[11px] text-stone-500">
            {isZh
              ? "当前周期暂无记录：阅读文章、听播客，或点击右上角弹窗中的铅笔图标手动补录即可立即生成曲线。"
              : t.trendEmpty}
          </div>
        )}

        <div className="space-y-3">
          <TrendAreaChart
            legendLabel={isZh ? "累计趋势 (Cumulative)" : "Cumulative"}
            keys={keys}
            values={cumulativeValues}
            color="#059669"
            gradientId="lektioTrendCumGrad"
            unit={currentMeta.unit}
            hoverIdx={hoverIdx}
            onHover={setHoverIdx}
          />
          <TrendBarChart
            legendLabel={periodLegend}
            keys={keys}
            values={periodValues}
            color="#0284c7"
            gradientId="lektioTrendPeriodGrad"
            unit={currentMeta.unit}
            hoverIdx={hoverIdx}
            onHover={setHoverIdx}
            onSelect={handleBarSelect}
            clickableHint={
              bucketMode === "monthly"
                ? isZh
                  ? "点击月份看每天"
                  : "click month for daily"
                : bucketMode === "weekly"
                  ? isZh
                    ? "点击周柱看每天"
                    : "click week for daily"
                  : isZh
                    ? "点击锁定单日明细"
                    : "click to pin day"
            }
          />
        </div>

        {/* Single-Day Multi-Metric Detail Strip */}
        {activeDayKey && (
          <div className="rounded-xl border border-sky-200/80 bg-sky-50/55 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-900 tabular-nums">{activeDayKey}</span>
              <span className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded bg-white border border-sky-200 text-sky-700">
                {selectedDay === activeDayKey
                  ? isZh
                    ? "已锁定单日"
                    : "Pinned"
                  : isZh
                    ? "当日预览"
                    : "Preview"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums text-slate-700">
              <span>
                {isZh ? "学习 " : "Study "}
                <strong className="text-slate-900">
                  {Math.round(
                    (activeDayRow?.words_read ?? 0) / effectiveWpm +
                      (activeDayRow?.listen_minutes ?? 0)
                  )}
                </strong>
                {isZh ? " 分" : "m"}
              </span>
              <span>
                {isZh ? "阅读 " : "Read "}
                <strong className="text-slate-900">
                  {(activeDayRow?.words_read ?? 0).toLocaleString()}
                </strong>
                {isZh ? " 词" : ""}
              </span>
              <span>
                {isZh ? "听力 " : "Listen "}
                <strong className="text-slate-900">
                  {Math.round(activeDayRow?.listen_minutes ?? 0)}
                </strong>
                {isZh ? " 分" : "m"}
              </span>
              <span>
                {isZh ? "新增已知 " : "Known "}
                <strong className="text-emerald-700">
                  +{(activeDayRow?.lexemes_graduated ?? 0).toLocaleString()}
                </strong>
              </span>
              <span>
                {isZh ? "词卡 " : "LingQs "}
                <strong className="text-slate-900">
                  {(activeDayRow?.lingqs_created ?? 0).toLocaleString()}
                </strong>
              </span>
              <span>
                {isZh ? "硬币 " : "Coins "}
                <strong className="text-amber-600">
                  {(activeDayRow?.coins_earned ?? 0).toLocaleString()}
                </strong>
              </span>
              {selectedDay === activeDayKey && (
                <button
                  type="button"
                  onClick={() => setSelectedDay(null)}
                  className="text-[11px] font-semibold text-stone-400 hover:text-slate-700 cursor-pointer"
                >
                  {isZh ? "取消锁定" : "Clear"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Compact 2x2 Method Card */}
      <div className="bg-white border border-stone-200/85 rounded-2xl p-5 shadow-2xs">
        <div className="flex items-center justify-between mb-3.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {isZh ? "LEKTIO 统计口径" : "THE LEKTIO METHOD"}
          </span>
          <span className="text-xs font-bold text-slate-900">{methodCopy.title}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 leading-relaxed">
          <div className="rounded-xl bg-stone-50/75 border border-stone-200/60 p-3">
            <div className="text-[11px] font-bold text-slate-800 mb-1">
              {isZh ? "统计内容" : "What it tracks"}
            </div>
            <p>{methodCopy.what}</p>
          </div>
          <div className="rounded-xl bg-stone-50/75 border border-stone-200/60 p-3">
            <div className="text-[11px] font-bold text-slate-800 mb-1">
              {isZh ? "为什么重要" : "Why it matters"}
            </div>
            <p>{methodCopy.why}</p>
          </div>
          <div className="rounded-xl bg-stone-50/75 border border-stone-200/60 p-3">
            <div className="text-[11px] font-bold text-slate-800 mb-1">
              {isZh ? "如何计分" : "How it changes"}
            </div>
            <p>{methodCopy.how}</p>
          </div>
          <div className="rounded-xl bg-emerald-50/60 border border-emerald-200/60 p-3">
            <div className="text-[11px] font-bold text-emerald-900 mb-1">
              {isZh ? "核心原则" : "The bottom line"}
            </div>
            <p className="text-emerald-900/90 font-medium">{methodCopy.bottomLine}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
