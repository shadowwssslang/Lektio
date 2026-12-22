"use client";

import { useEffect, useMemo, useState } from "react";
import { Pin, TrendingUp } from "lucide-react";
import { UIStrings } from "@/lib/i18n";
import { buildDateKeys, fetchDailyStats, type DailyStatRow } from "@/lib/dailyStats";
import type { UILocale } from "@/lib/types";

export type TrendMetricId = "reading" | "listening" | "lingqs" | "known" | "learned" | "coins";
type RangeDays = 7 | 30 | 90;

const PINNED_METRIC_KEY = "lektio_pinned_stats_metric_v1";

const W = 720;
const H = 176;
const PAD_LEFT = 36;
const PAD_RIGHT = 18;
const PAD_TOP = 24;
const PAD_BOTTOM = 26;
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

interface AreaChartProps {
  legendLabel: string;
  keys: string[];
  values: number[];
  color: string;
  gradientId: string;
  unit: string;
  hoverIdx: number | null;
  onHover: (idx: number | null) => void;
  rangeDays: number;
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
  rangeDays,
}: AreaChartProps) {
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

  const labelStep = n <= 7 ? 1 : Math.max(1, Math.ceil(n / 6));
  const xStep = n <= 7 ? 1 : Math.max(1, Math.ceil(n / 6));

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
    230,
    Math.max(116, Math.max(hoverDate.length * 6.2 + 22, (hoverText.length + 6) * 6.4 + 22))
  );
  const tipH = 42;
  const tipX = hovered
    ? Math.max(PAD_LEFT, Math.min(W - tipW - 4, hovered.x - tipW / 2))
    : 0;
  const tipY = hovered ? Math.max(2, hovered.y - tipH - 10) : 0;

  const yTicks = [
    { frac: 1, val: axisMax },
    { frac: 0.5, val: axisMid },
    { frac: 0, val: 0 },
  ];

  return (
    <div className="space-y-1">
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
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="60%" stopColor={color} stopOpacity="0.1" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Left Y-axis ticks & dashed horizontal guides (LingQ-style) */}
        {yTicks.map((tick) => {
          const gy = PAD_TOP + PLOT_H * (1 - tick.frac);
          return (
            <g key={tick.frac}>
              <line
                x1={PAD_LEFT}
                y1={gy}
                x2={W - PAD_RIGHT}
                y2={gy}
                stroke="#e2e8f0"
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
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {pts.map((p, i) => {
          const active = hoverIdx === i;
          return (
            <circle
              key={p.key || i}
              cx={p.x}
              cy={p.y}
              r={active ? 4.5 : n > 45 ? 1.5 : 2.6}
              fill={active ? "#ffffff" : color}
              stroke={color}
              strokeWidth={active ? 2.4 : 0}
            />
          );
        })}

        {pts.map((p, i) => {
          const show = n <= 7 || i % labelStep === 0 || i === n - 1 || hoverIdx === i;
          if (!show) return null;
          const isHovered = hoverIdx === i;
          return (
            <text
              key={`v-${p.key || i}`}
              x={Math.max(PAD_LEFT + 6, Math.min(W - PAD_RIGHT - 6, p.x))}
              y={Math.max(12, p.y - 8)}
              textAnchor="middle"
              fontSize="10"
              fontWeight={isHovered ? 700 : 500}
              fill={isHovered ? color : "#64748b"}
            >
              {compactValue(p.value)}
            </text>
          );
        })}

        {keys.map((k, i) => {
          if (i % xStep !== 0 && i !== n - 1) return null;
          const x = Math.max(PAD_LEFT + 10, Math.min(W - PAD_RIGHT - 10, pts[i]?.x ?? 0));
          return (
            <text
              key={`x-${k}`}
              x={x}
              y={H - 6}
              textAnchor="middle"
              fontSize="10"
              fill="#64748b"
            >
              {k.slice(5).replace("-", "/")}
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
              opacity="0.6"
            />
            <rect
              x={tipX}
              y={tipY}
              width={tipW}
              height={tipH}
              rx="9"
              fill="#ffffff"
              stroke="#e2e8f0"
              strokeWidth="1"
            />
            <text x={tipX + 11} y={tipY + 16} fontSize="10" fill="#64748b">
              {hoverDate}
            </text>
            <text
              x={tipX + 11}
              y={tipY + 32}
              fontSize="11.5"
              fontWeight="700"
              fill={color}
            >
              {hoverText}
            </text>
          </g>
        )}
      </svg>

      {/* Centered LingQ-style series legend */}
      <div className="flex items-center justify-center gap-1.5 pt-0.5 pb-1">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color }}>
          <span className="w-3 h-[2px] rounded-full" style={{ backgroundColor: color }} />
          <span
            className="w-2 h-2 rounded-full border-[1.5px] bg-white"
            style={{ borderColor: color }}
          />
          <span className="w-3 h-[2px] rounded-full" style={{ backgroundColor: color }} />
          <span className="ms-1">{legendLabel}</span>
        </span>
      </div>
      <span className="sr-only">{`${legendLabel} · ${rangeDays}d`}</span>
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

function getMetricMethodCopy(metric: TrendMetricId, isZh: boolean): MetricMethodCopy {
  if (!isZh) {
    const map: Record<TrendMetricId, MetricMethodCopy> = {
      known: {
        title: "Known Words",
        what: "Tracks every single word you understand while reading — including words you explicitly mark Known (✓) and blue words auto-graduated when finishing a page.",
        why: "Comprehension comes first. Reaching 95%+ word coverage (~4.5%–5.5% unknown) unlocks effortless extensive reading and natural listening.",
        how: "Mark words Known directly in the reader, or turn pages so untouched blue words graduate automatically. Multi-word phrases are tracked separately.",
        bottomLine: "Read, listen, create LingQs, and watch your Known Words curve climb steadily.",
      },
      reading: {
        title: "Words of Reading",
        what: "Counts total words read across Lektio lessons plus any offline book reading logged manually via the pencil button.",
        why: "High-volume comprehensible reading is the fastest driver of vocabulary acquisition and grammatical intuition.",
        how: "Completing a lesson awards 1 Coin per 10 words read; manual logs sync immediately into your daily and cumulative charts.",
        bottomLine: "Consistent daily reading volume compounds faster than occasional marathon sessions.",
      },
      listening: {
        title: "Hours of Listening",
        what: "Tracks audio minutes listened inside Lektio (books, podcasts, YouTube) plus external podcast time logged manually.",
        why: "Repeated listening builds phonological memory, natural pacing, and real-time spoken comprehension.",
        how: "Audio playback and manual listening logs convert at 300 Coins per hour (5 Coins per minute).",
        bottomLine: "Pair audio with texts you have already read to multiply retention.",
      },
      lingqs: {
        title: "LingQs Created",
        what: "Counts new vocabulary cards saved from blue words or phrases into your active learning queue (Status 1–4).",
        why: "Highlighting uncertain words turns passive encounters into spaced-repetition touchpoints across future chapters.",
        how: "Every new LingQ earns 5 × word-frequency multiplier Coins (1×–4×) and feeds your FSRS review deck.",
        bottomLine: "Save high-value words in context rather than memorizing isolated wordlists.",
      },
      learned: {
        title: "Words Learned",
        what: "Tracks previously saved LingQ cards (Status 1–4) that have graduated all the way to mastered / Known.",
        why: "Shows real conversion from active study into permanent recognition.",
        how: "Review due cards or promote words in context as they become familiar.",
        bottomLine: "Every graduated card represents a word permanently moved into long-term memory.",
      },
      coins: {
        title: "Coins",
        what: "Unified daily activity score combining reading (1/10 words), listening (300/hr), creating LingQs (5×freq), and leveling up words (1×freq).",
        why: "Keeps daily habits balanced across reading, listening, and vocabulary review without penalizing any single mode.",
        how: "Hit your daily Coin goal to keep your streak alive, or spend 50 Coins to repair/activate a missed day.",
        bottomLine: "Focus on steady daily Coins rather than perfection.",
      },
    };
    return map[metric];
  }

  const mapZh: Record<TrendMetricId, MetricMethodCopy> = {
    known: {
      title: "已知词（Known Words）",
      what: "统计你在精读过程中已掌握的独立单词总数，包含手动标熟（✓）以及完成页面时自动标熟的蓝色单词（短语词组单独统计，不计入已知词总数）。",
      why: "语言习得从可理解输入开始。已知词越丰富，能流畅阅读的原版书和播客就越多；保持 4.5%–5.5% 生词率是扩词效率最高的黄金区间。",
      how: "在阅读器中点 ✓ 标熟，或完成一页/一章让未标蓝词自动毕业；标熟新词同时按「5 × 词频倍率（1×–4×）」结算硬币。",
      bottomLine: "坚持每天读原版、听播客、收词卡，已知词曲线会自然稳步爬升。",
    },
    reading: {
      title: "阅读字数（Words of Reading）",
      what: "累计你在 Lektio 内完成的课程阅读字数，以及通过弹窗铅笔图标手动补录的纸质书/外部阅读字数。",
      why: "大量可理解阅读是扩大词汇量、内化地道表达和语感最稳妥的引擎。",
      how: "完成课程或手动补录阅读字数时，按「每读 10 词 = +1 硬币」自动计入今日进度和趋势曲线。",
      bottomLine: "每天稳定读 500–1,000 词，长期复利远胜偶尔突击。",
    },
    listening: {
      title: "听力时长（Hours of Listening）",
      what: "记录你在 Lektio 听有声书、播客、YouTube 的时长，以及手动补录的通勤/外部播客听力分钟数。",
      why: "高频听力输入能建立声音与词义的直接连接，打破「看得懂但听不懂」的瓶颈。",
      how: "听力时长按「每小时 +300 硬币（每分钟 +5 硬币）」实时结算，并同步绘制累计与每日双曲线。",
      bottomLine: "先精读再泛听同一章节或播客，理解度和留存率最高。",
    },
    lingqs: {
      title: "新建词卡（LingQs Created）",
      what: "统计你把蓝色生词或地道表达保存为学习中词卡（状态 1–4）的数量。",
      why: "把语境里遇到的高频生词变成高亮词卡，下次在别的章节再遇到时就能触发自然复现。",
      how: "每新建一张生词卡奖励「5 × 词频倍率（1×–4×）」硬币，并自动进入 FSRS 科学复习队列。",
      bottomLine: "优先收集反复出现、能说出口的实用词与短语，不必见词就存。",
    },
    learned: {
      title: "已掌握词（Words Learned）",
      what: "统计从学习中词卡（状态 1–4）一路升级并最终毕业为已掌握的词汇数量。",
      why: "直接反映「生词 → 熟词」的真实转化效率，而不是只收藏不消化。",
      how: "在阅读中反复偶遇升级，或通过复习卡片把熟悉度从 1 升到 4/已掌握，每次升级按「1 × 词频倍率」奖励硬币。",
      bottomLine: "每毕业一个词卡，就少一个阅读阻力点。",
    },
    coins: {
      title: "硬币（Coins）",
      what: "综合衡量每日学习投入的统一积分：阅读（10 词=1 币）+ 听力（1 小时=300 币）+ 新建/标熟（5×词频倍率）+ 熟悉度升级（1×词频倍率）。",
      why: "把读、听、查词、复习换算成同一把尺子，无论今天偏听还是偏读都能拿到正反馈。",
      how: "达到每日硬币目标即可点亮当日打卡；若某天太忙，也可用已赚硬币消费 50 币「补签 / 激活今日」保持连胜。",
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
}: {
  userId: string;
  langCode: string;
  t: UIStrings;
  uiLocale?: UILocale;
  initialMetric?: TrendMetricId;
}) {
  const isZh = !uiLocale || uiLocale.startsWith("zh");
  const [pinnedMetric, setPinnedMetric] = useState<TrendMetricId | null>(() => {
    if (typeof window === "undefined") return null;
    const saved = window.localStorage.getItem(PINNED_METRIC_KEY) as TrendMetricId | null;
    return saved || null;
  });
  const [metric, setMetric] = useState<TrendMetricId>(
    initialMetric || pinnedMetric || "known"
  );
  const [rangeDays, setRangeDays] = useState<RangeDays>(7);
  const [rows, setRows] = useState<Record<string, DailyStatRow>>({});
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    if (initialMetric) {
      setMetric(initialMetric);
      setHoverIdx(null);
    }
  }, [initialMetric]);

  useEffect(() => {
    let active = true;
    fetchDailyStats(userId, langCode, 90).then((map) => {
      if (active) setRows(map);
    });
    return () => {
      active = false;
    };
  }, [userId, langCode]);

  const { keys, dailyValues, cumulativeValues, total } = useMemo(() => {
    const dateKeys = buildDateKeys(rangeDays);
    const field: keyof DailyStatRow =
      metric === "reading"
        ? "words_read"
        : metric === "listening"
          ? "listen_minutes"
          : metric === "lingqs"
            ? "lingqs_created"
            : metric === "known"
              ? "lexemes_graduated"
              : metric === "learned"
                ? "words_learned"
                : "coins_earned";
    let running = 0;
    const daily: number[] = [];
    const cum: number[] = [];
    for (const k of dateKeys) {
      const row = rows[k];
      const raw = row ? Number(row[field]) || 0 : 0;
      const val = Math.max(0, raw);
      running += val;
      daily.push(val);
      cum.push(running);
    }
    return { keys: dateKeys, dailyValues: daily, cumulativeValues: cum, total: running };
  }, [rows, metric, rangeDays]);

  const hasData = dailyValues.some((v) => v > 0);
  const metricOptions: { id: TrendMetricId; label: string; unit: string }[] = [
    { id: "known", label: isZh ? "新增已知词" : "Known Words", unit: isZh ? "词" : "words" },
    { id: "reading", label: isZh ? "阅读字数" : "Words of Reading", unit: isZh ? "词" : "words" },
    { id: "listening", label: isZh ? "听力时长" : "Listening Time", unit: isZh ? "分钟" : "min" },
    { id: "lingqs", label: isZh ? "新建词卡" : "LingQs Created", unit: isZh ? "词卡" : "cards" },
    { id: "learned", label: isZh ? "已掌握词" : "Words Learned", unit: isZh ? "词" : "words" },
    { id: "coins", label: isZh ? "硬币" : "Coins", unit: isZh ? "币" : "coins" },
  ];
  const currentMeta = metricOptions.find((m) => m.id === metric) ?? metricOptions[0];
  const rangeLabel =
    rangeDays === 7 ? t.trendRange7 : rangeDays === 30 ? t.trendRange30 : t.trendRange90;
  const methodCopy = getMetricMethodCopy(metric, isZh);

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
      {/* Metric Selector + Period Summary + Stacked Cumulative & Daily Area Charts */}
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

        {/* Period Summary Banner */}
        <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-emerald-800/80 uppercase tracking-wider">
              {rangeLabel} · {currentMeta.label}
            </div>
            <div className="font-serif text-2xl font-bold text-slate-900 tabular-nums leading-tight mt-0.5">
              {total > 0 ? `+${total.toLocaleString()}` : "0"}
              <span className="text-xs font-semibold text-emerald-700 ms-1.5">
                {currentMeta.unit}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-white border border-emerald-200/70 text-[11px] font-semibold">
            {(
              [
                { days: 7 as const, label: t.trendRange7 },
                { days: 30 as const, label: t.trendRange30 },
                { days: 90 as const, label: t.trendRange90 },
              ]
            ).map((r) => (
              <button
                key={r.days}
                type="button"
                onClick={() => {
                  setRangeDays(r.days);
                  setHoverIdx(null);
                }}
                className={`px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                  rangeDays === r.days
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "text-stone-500 hover:text-slate-900"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {!hasData && (
          <div className="text-[11px] text-stone-500">
            {isZh
              ? "当前周期暂无记录：阅读文章、听播客，或点击右上角弹窗中的铅笔图标手动补录即可立即生成曲线。"
              : t.trendEmpty}
          </div>
        )}

        <div className="space-y-3 pt-1">
          <TrendAreaChart
            legendLabel={isZh ? "累计趋势 (Cumulative)" : "Cumulative"}
            keys={keys}
            values={cumulativeValues}
            color="#059669"
            gradientId="lektioTrendCumGrad"
            unit={currentMeta.unit}
            hoverIdx={hoverIdx}
            onHover={setHoverIdx}
            rangeDays={rangeDays}
          />
          <TrendAreaChart
            legendLabel={isZh ? "每日趋势 (Daily)" : "Daily"}
            keys={keys}
            values={dailyValues}
            color="#0284c7"
            gradientId="lektioTrendDailyGrad"
            unit={currentMeta.unit}
            hoverIdx={hoverIdx}
            onHover={setHoverIdx}
            rangeDays={rangeDays}
          />
        </div>
      </div>

      {/* LingQ-style Structured Method Card (Dynamic per selected metric) */}
      <div className="bg-white border border-stone-200/85 rounded-2xl p-5 space-y-4 shadow-2xs text-xs text-slate-600 leading-relaxed">
        <div className="space-y-1.5">
          <div className="px-3 py-1.5 rounded-lg bg-slate-100/80 text-[11px] font-bold uppercase tracking-wider text-slate-700">
            {isZh ? "LEKTIO 统计口径" : "THE LEKTIO METHOD"}
          </div>
          <div className="px-1 pt-1">
            <div className="text-sm font-bold text-slate-900 mb-1">{methodCopy.title}</div>
            <p>{methodCopy.what}</p>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="px-3 py-1.5 rounded-lg bg-slate-100/80 text-[11px] font-bold uppercase tracking-wider text-slate-700">
            {isZh ? "为什么这项指标重要" : "WHY IT IS IMPORTANT"}
          </div>
          <p className="px-1 pt-0.5">{methodCopy.why}</p>
        </div>

        <div className="space-y-1.5">
          <div className="px-3 py-1.5 rounded-lg bg-slate-100/80 text-[11px] font-bold uppercase tracking-wider text-slate-700">
            {isZh ? "如何增长与计分" : "HOW IT CHANGES"}
          </div>
          <p className="px-1 pt-0.5">{methodCopy.how}</p>
        </div>

        <div className="space-y-1.5">
          <div className="px-3 py-1.5 rounded-lg bg-slate-100/80 text-[11px] font-bold uppercase tracking-wider text-slate-700">
            {isZh ? "核心原则" : "THE BOTTOM LINE"}
          </div>
          <p className="px-1 pt-0.5 font-medium text-slate-800">{methodCopy.bottomLine}</p>
        </div>
      </div>
    </div>
  );
}
