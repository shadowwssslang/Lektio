"use client";

import { useEffect, useMemo, useState } from "react";
import { Pin } from "lucide-react";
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
const H = 192;
const PAD_LEFT = 42;
const PAD_RIGHT = 16;
const PAD_TOP = 38;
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
  shortUnit: string;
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
  shortUnit,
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
  const pillLabel = hovered ? `${hovered.key}  ·  ${hovered.value.toLocaleString()} ${unit}` : "";
  const tipW = Math.min(250, Math.max(128, pillLabel.length * 6.4 + 34));
  const tipH = 28;
  const tipX = hovered
    ? Math.max(PAD_LEFT, Math.min(W - tipW - 4, hovered.x - tipW / 2))
    : 0;
  const tipY = hovered ? Math.max(2, hovered.y - tipH - 14) : 0;

  const yTicks = [
    { frac: 1, val: axisMax },
    { frac: 0.5, val: axisMid },
    { frac: 0, val: 0 },
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[13px] font-semibold text-slate-800">{legendLabel}</span>
        <span className="text-[11px] text-slate-400 tabular-nums">
          {keys.length > 0 ? `${keys[0]} → ${keys[keys.length - 1]}` : ""}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto block select-none touch-pan-y overflow-visible"
        role="img"
        aria-label={legendLabel}
        onPointerMove={handleMove}
        onPointerLeave={() => onHover(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.16" />
            <stop offset="100%" stopColor={color} stopOpacity="0.0" />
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
                stroke={tick.frac === 0 ? "#e2e8f0" : "#f1f5f9"}
                strokeWidth="1"
              />
              <text
                x={PAD_LEFT - 10}
                y={gy + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="#94a3b8"
              >
                {compactValue(tick.val)}
                {shortUnit}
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
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {pts.map((p, i) => {
          const active = hoverIdx === i;
          if (!active) return null;
          return (
            <circle
              key={p.key || i}
              cx={p.x}
              cy={p.y}
              r={4.5}
              fill="#ffffff"
              stroke={color}
              strokeWidth={2.5}
            />
          );
        })}

        {keys.map((k, i) => {
          const isLast = i === n - 1;
          const show = i === 0 || isLast || (i % tickStep === 0 && n - 1 - i >= tickStep * 0.55);
          if (!show) return null;
          const x = Math.max(PAD_LEFT + 14, Math.min(W - PAD_RIGHT - 14, pts[i]?.x ?? 0));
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
              stroke="#cbd5e1"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <rect
              x={tipX}
              y={tipY}
              width={tipW}
              height={tipH}
              rx="8"
              fill="#ffffff"
              stroke="#e2e8f0"
              strokeWidth="1"
            />
            <circle cx={tipX + 12} cy={tipY + tipH / 2} r="3" fill={color} />
            <text
              x={tipX + 21}
              y={tipY + 18}
              fontSize="11"
              fontWeight="600"
              fill="#0f172a"
            >
              {pillLabel}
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
  unit,
  shortUnit,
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
  const barW = Math.max(4, Math.min(26, slotW * 0.44));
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
  const pillLabel = hoveredVal !== null ? `${hoveredKey}  ·  ${hoveredVal.toLocaleString()} ${unit}` : "";
  const tipW = Math.min(250, Math.max(128, pillLabel.length * 6.4 + 34));
  const tipH = 28;
  const tipX = Math.max(PAD_LEFT, Math.min(W - tipW - 4, hoveredCenterX - tipW / 2));
  const tipY = Math.max(2, hoveredTopY - tipH - 14);

  const yTicks = [
    { frac: 1, val: axisMax },
    { frac: 0.5, val: axisMid },
    { frac: 0, val: 0 },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-slate-800">
          {legendLabel}
          {clickableHint && (
            <span className="text-[11px] font-normal text-slate-400">
              {clickableHint}
            </span>
          )}
        </span>
        <span className="text-[11px] text-slate-400 tabular-nums">
          {keys.length > 0 ? `${keys[0]} → ${keys[keys.length - 1]}` : ""}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={`w-full h-auto block select-none touch-pan-y overflow-visible ${onSelect ? "cursor-pointer" : ""}`}
        role="img"
        aria-label={legendLabel}
        onPointerMove={handleMove}
        onPointerLeave={() => onHover(null)}
        onClick={handleClick}
      >
        {yTicks.map((tick) => {
          const gy = PAD_TOP + PLOT_H * (1 - tick.frac);
          return (
            <g key={tick.frac}>
              <line
                x1={PAD_LEFT}
                y1={gy}
                x2={W - PAD_RIGHT}
                y2={gy}
                stroke={tick.frac === 0 ? "#e2e8f0" : "#f1f5f9"}
                strokeWidth="1"
              />
              <text
                x={PAD_LEFT - 10}
                y={gy + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="#94a3b8"
              >
                {compactValue(tick.val)}
                {shortUnit}
              </text>
            </g>
          );
        })}

        {values.map((val, i) => {
          const h = Math.max(val > 0 ? 3 : 0, (val / axisMax) * PLOT_H);
          const x = PAD_LEFT + (i + 0.5) * slotW - barW / 2;
          const y = baseline - h;
          const active = hoverIdx === i;
          const isRecentHalf = i <= Math.floor(n / 2);
          const restColor = isRecentHalf ? "#7DA696" : "#9AA6B6";
          const fill = active ? "#5B8E7A" : restColor;
          const dimmed = hoverIdx !== null && !active;

          return (
            <g key={keys[i] || i}>
              {active && (
                <rect
                  x={PAD_LEFT + (i + 0.5) * slotW - Math.max(barW + 10, slotW * 0.56) / 2}
                  y={PAD_TOP}
                  width={Math.max(barW + 10, slotW * 0.56)}
                  height={PLOT_H}
                  rx="6"
                  fill="#f1f5f9"
                  opacity="0.7"
                />
              )}
              <rect
                x={x}
                y={y}
                width={barW}
                height={h}
                rx={Math.min(4, barW / 2)}
                fill={fill}
                opacity={dimmed ? 0.45 : 0.92}
              />
              {n <= 12 && val > 0 && !active && (
                <text
                  x={x + barW / 2}
                  y={Math.max(16, y - 6)}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight={500}
                  fill="#94a3b8"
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
              x={Math.max(PAD_LEFT + 14, Math.min(W - PAD_RIGHT - 14, cx))}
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
              rx="8"
              fill="#ffffff"
              stroke="#e2e8f0"
              strokeWidth="1"
            />
            <circle cx={tipX + 12} cy={tipY + tipH / 2} r="3" fill="#059669" />
            <text
              x={tipX + 21}
              y={tipY + 18}
              fontSize="11"
              fontWeight="600"
              fill="#0f172a"
            >
              {pillLabel}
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
      title: "学习时长",
      what: "综合投入时长，由阅读折算时长与听力时长相加得到，完整覆盖历史与本站每日记录。",
      why: "无论当天偏精读还是偏泛听，都能用小时数直观看到真实语言沉浸总量。",
      how: `按「阅读字数 ÷ ${effectiveWpm} WPM + 听力分钟数」换算为小时（h）。`,
      bottomLine: "语言习得首先是有效时长积累，每天稳住沉浸时间比单次冲刺更关键。",
    },
    known: {
      title: "已知词",
      what: "精读中已掌握的独立单词总数，含手动标熟（✓）和翻页自动毕业的蓝词（短语单独统计）。",
      why: "保持 4.5%–5.5% 生词率（约 95% 覆盖率）是自然扩词与流畅阅读的黄金区间。",
      how: "阅读器点 ✓ 或完成一页自动标熟；新词按「5 × 词频倍率（1×–4×）」结算硬币。",
      bottomLine: "坚持每天读原版、听播客、收词卡，已知词曲线会稳步爬升。",
    },
    reading: {
      title: "阅读字数",
      what: "累计 Lektio 课程阅读字数，以及手动补录的纸质书或外部阅读字数。",
      why: "大量可理解阅读是扩大词汇量、建立语感最稳妥的引擎。",
      how: "每读 10 词 = +1 硬币，完成课程或补录后实时同步趋势图。",
      bottomLine: "每天稳定读 500–1,000 词，长期复利远胜偶尔突击。",
    },
    listening: {
      title: "听力时长",
      what: "记录 Lektio 内有声书、播客、YouTube 时长及手动补录的外部听力。",
      why: "高频听力建立声音与词义的直接连接，打破「看得懂听不懂」。",
      how: "每小时 +300 硬币（每分钟 +5 硬币），实时同步累计与分期柱图。",
      bottomLine: "先精读再泛听同一章节或播客，留存率最高。",
    },
    lingqs: {
      title: "新建词卡",
      what: "把蓝色生词或地道表达保存为学习中词卡（状态 1–4）的数量。",
      why: "语境高亮让高频生词在后续章节自然复现。",
      how: "每张新词卡奖励「5 × 词频倍率」硬币，并进入 FSRS 科学复习。",
      bottomLine: "优先收集反复出现的实用词与短语，不必见词就存。",
    },
    coins: {
      title: "硬币",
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
    initialMetric || pinnedMetric || "study"
  );
  const [timeRange, setTimeRange] = useState<StatsTimeRange>("180d");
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
  const metricOptions: { id: TrendMetricId; label: string; unit: string; shortUnit: string }[] = [
    { id: "study", label: isZh ? "学习时长" : "Study Time", unit: isZh ? "小时" : "h", shortUnit: "h" },
    { id: "known", label: isZh ? "新增已知词" : "Known Words", unit: isZh ? "词" : "words", shortUnit: "" },
    { id: "reading", label: isZh ? "阅读字数" : "Words of Reading", unit: isZh ? "词" : "words", shortUnit: "" },
    { id: "listening", label: isZh ? "听力时长" : "Listening Time", unit: isZh ? "分钟" : "min", shortUnit: "m" },
    { id: "lingqs", label: isZh ? "新建词卡" : "LingQs Created", unit: isZh ? "词卡" : "cards", shortUnit: "" },
    { id: "coins", label: isZh ? "硬币" : "Coins", unit: isZh ? "币" : "coins", shortUnit: "" },
  ];
  const rangeOptions: { id: StatsTimeRange; label: string }[] = [
    { id: "7d", label: isZh ? "7天" : "7d" },
    { id: "30d", label: isZh ? "30天" : "30d" },
    { id: "90d", label: isZh ? "3个月" : "3m" },
    { id: "180d", label: isZh ? "6个月" : "6m" },
    { id: "all", label: isZh ? "全部" : "All" },
  ];
  const currentMeta = metricOptions.find((m) => m.id === metric) ?? metricOptions[0];
  const rangeLabel = rangeOptions.find((r) => r.id === timeRange)?.label ?? t.trendRange7;
  const methodCopy = getMetricMethodCopy(metric, isZh, effectiveWpm);

  const periodLegend =
    bucketMode === "monthly"
      ? isZh
        ? "每月新增"
        : "Monthly"
      : bucketMode === "weekly"
        ? isZh
          ? "每周新增"
          : "Weekly"
        : isZh
          ? "每日趋势"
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
    <div className="space-y-5">
      {/* Main Borderless Trend Card */}
      <div className="bg-white rounded-2xl p-6 space-y-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_16px_rgba(15,23,42,0.03)]">
        {/* Top Row: Metric Select + Pin on Left, Segmented Range Pills on Right */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label className="relative inline-flex items-center">
              <span className="sr-only">{t.trendTitle}</span>
              <select
                value={metric}
                onChange={(e) => {
                  setMetric(e.target.value as TrendMetricId);
                  setHoverIdx(null);
                }}
                className="h-9 ps-3.5 pe-8 rounded-xl border border-slate-200/80 bg-white text-[13px] font-semibold text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus:outline-none focus:border-emerald-500 cursor-pointer appearance-none"
              >
                {metricOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <svg
                className="pointer-events-none absolute end-2.5 w-3.5 h-3.5 text-slate-400"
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
              className={`h-9 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1 transition cursor-pointer ${
                pinnedMetric === metric
                  ? "bg-emerald-50/70 border-emerald-200 text-emerald-700"
                  : "bg-white border-slate-200/80 text-slate-400 hover:text-slate-700 hover:bg-slate-50"
              }`}
              title={isZh ? "置顶为默认展示指标" : "Pin as default metric"}
            >
              <Pin className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-0.5 p-1 rounded-xl bg-slate-100/80 text-[11.5px]">
            {rangeOptions.map((r) => {
              const active = !isCustomRange && timeRange === r.id;
              return (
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
                  className={`px-3 py-1 rounded-lg transition cursor-pointer whitespace-nowrap ${
                    active
                      ? "bg-white text-emerald-700 font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
                      : "text-slate-500 font-medium hover:text-slate-800"
                  }`}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sub-row: Quiet Period Total + Inline Date Range Zoom */}
        <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
          <div className="flex items-baseline gap-2">
            <span className="text-[26px] font-bold tracking-tight text-slate-900 tabular-nums leading-none">
              {total > 0 ? total.toLocaleString() : "0"}
            </span>
            <span className="text-xs font-medium text-slate-400">
              {currentMeta.unit} · {isCustomRange ? `${customStart} → ${customEnd}` : rangeLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
            <span>{isZh ? "拉开查单日" : "Zoom"}:</span>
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
              className="h-7 px-2 rounded-lg border border-slate-200/70 bg-slate-50/70 text-[11px] text-slate-600 focus:outline-none focus:border-emerald-500 focus:bg-white"
            />
            <span className="text-slate-300">→</span>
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
              className="h-7 px-2 rounded-lg border border-slate-200/70 bg-slate-50/70 text-[11px] text-slate-600 focus:outline-none focus:border-emerald-500 focus:bg-white"
            />
            {isCustomRange && (
              <button
                type="button"
                onClick={resetCustomRange}
                className="h-7 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-700 font-medium transition cursor-pointer"
              >
                {isZh ? "返回预设" : "Reset"}
              </button>
            )}
          </div>
        </div>

        {!hasData && (
          <div className="text-xs text-slate-400">
            {isZh
              ? "当前周期暂无记录：阅读文章、听播客，或点击右上角弹窗中的铅笔图标手动补录即可立即生成曲线。"
              : t.trendEmpty}
          </div>
        )}

        {/* Borderless Charts Directly on White Surface */}
        <div className="space-y-6 pt-2">
          <TrendAreaChart
            legendLabel={isZh ? "累计趋势" : "Cumulative"}
            keys={keys}
            values={cumulativeValues}
            color="#059669"
            gradientId="lektioTrendCumGrad"
            unit={currentMeta.unit}
            shortUnit={currentMeta.shortUnit}
            hoverIdx={hoverIdx}
            onHover={setHoverIdx}
          />
          <div className="border-t border-slate-100 pt-5">
            <TrendBarChart
              legendLabel={periodLegend}
              keys={keys}
              values={periodValues}
              color="#7DA696"
              gradientId="lektioTrendPeriodGrad"
              unit={currentMeta.unit}
              shortUnit={currentMeta.shortUnit}
              hoverIdx={hoverIdx}
              onHover={setHoverIdx}
              onSelect={handleBarSelect}
              clickableHint={
                bucketMode === "monthly"
                  ? isZh
                    ? "· 点击月份看逐日"
                    : "· click month for daily"
                  : bucketMode === "weekly"
                    ? isZh
                      ? "· 点击周柱看逐日"
                      : "· click week for daily"
                    : isZh
                      ? "· 点击锁定单日"
                      : "· click to pin day"
              }
            />
          </div>
        </div>

        {/* Single-Day Multi-Metric Detail Strip */}
        {activeDayKey && (
          <div className="rounded-xl bg-slate-50/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-900 tabular-nums">{activeDayKey}</span>
              <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-md bg-white text-slate-500 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                {selectedDay === activeDayKey
                  ? isZh
                    ? "已锁定单日"
                    : "Pinned"
                  : isZh
                    ? "当日预览"
                    : "Preview"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums text-slate-500">
              <span>
                {isZh ? "学习 " : "Study "}
                <strong className="text-slate-900 font-semibold">
                  {Math.round(
                    (activeDayRow?.words_read ?? 0) / effectiveWpm +
                      (activeDayRow?.listen_minutes ?? 0)
                  )}
                </strong>
                {isZh ? " 分" : "m"}
              </span>
              <span>
                {isZh ? "阅读 " : "Read "}
                <strong className="text-slate-900 font-semibold">
                  {(activeDayRow?.words_read ?? 0).toLocaleString()}
                </strong>
                {isZh ? " 词" : ""}
              </span>
              <span>
                {isZh ? "听力 " : "Listen "}
                <strong className="text-slate-900 font-semibold">
                  {Math.round(activeDayRow?.listen_minutes ?? 0)}
                </strong>
                {isZh ? " 分" : "m"}
              </span>
              <span>
                {isZh ? "新增已知 " : "Known "}
                <strong className="text-emerald-700 font-semibold">
                  +{(activeDayRow?.lexemes_graduated ?? 0).toLocaleString()}
                </strong>
              </span>
              <span>
                {isZh ? "词卡 " : "LingQs "}
                <strong className="text-slate-900 font-semibold">
                  {(activeDayRow?.lingqs_created ?? 0).toLocaleString()}
                </strong>
              </span>
              <span>
                {isZh ? "硬币 " : "Coins "}
                <strong className="text-slate-900 font-semibold">
                  {(activeDayRow?.coins_earned ?? 0).toLocaleString()}
                </strong>
              </span>
              {selectedDay === activeDayKey && (
                <button
                  type="button"
                  onClick={() => setSelectedDay(null)}
                  className="text-[11px] font-medium text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {isZh ? "取消锁定" : "Clear"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Calm Hairline-Divided Method Card */}
      <div className="bg-white rounded-2xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-[15px] font-semibold text-slate-900 tracking-tight">
            {isZh ? "统计口径" : "Methodology"}
          </h3>
          <span className="text-xs font-medium text-slate-400">{methodCopy.title}</span>
        </div>
        <div className="divide-y divide-slate-100 text-[12.5px] leading-relaxed">
          <div className="py-3 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4">
            <span className="text-slate-800 font-medium shrink-0 sm:w-20">
              {isZh ? "统计内容" : "Tracks"}
            </span>
            <p className="text-slate-500">{methodCopy.what}</p>
          </div>
          <div className="py-3 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4">
            <span className="text-slate-800 font-medium shrink-0 sm:w-20">
              {isZh ? "为什么重要" : "Why"}
            </span>
            <p className="text-slate-500">{methodCopy.why}</p>
          </div>
          <div className="py-3 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4">
            <span className="text-slate-800 font-medium shrink-0 sm:w-20">
              {isZh ? "如何计分" : "Scoring"}
            </span>
            <p className="text-slate-500">{methodCopy.how}</p>
          </div>
          <div className="py-3 pb-0 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4">
            <span className="text-slate-800 font-medium shrink-0 sm:w-20">
              {isZh ? "核心原则" : "Principle"}
            </span>
            <p className="text-slate-700 font-medium">{methodCopy.bottomLine}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
