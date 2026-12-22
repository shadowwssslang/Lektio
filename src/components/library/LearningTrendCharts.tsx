"use client";

import { useEffect, useMemo, useState } from "react";
import { TrendingUp } from "lucide-react";
import { UIStrings } from "@/lib/i18n";
import { buildDateKeys, fetchDailyStats, type DailyStatRow } from "@/lib/dailyStats";

type MetricId = "reading" | "known" | "listening" | "coins";
type RangeDays = 7 | 30 | 90;

const W = 720;
const H = 196;
const PAD_X = 16;
const PAD_TOP = 28;
const PAD_BOTTOM = 26;
const PLOT_W = W - PAD_X * 2;
const PLOT_H = H - PAD_TOP - PAD_BOTTOM;

function compactValue(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  if (Number.isInteger(v)) return String(v);
  return v.toFixed(1);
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
  const clampY = (y: number) => Math.max(PAD_TOP - 6, Math.min(PAD_TOP + PLOT_H + 6, y));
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
  label: string;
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
  label,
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
  const maxVal = Math.max(1, ...values);
  const baseline = PAD_TOP + PLOT_H;
  const stepX = n > 1 ? PLOT_W / (n - 1) : 0;
  const pts: Pt[] = values.map((value, i) => ({
    x: n > 1 ? PAD_X + i * stepX : W / 2,
    y: PAD_TOP + PLOT_H - (value / maxVal) * PLOT_H,
    value,
    key: keys[i] || "",
  }));
  const lineD = smoothPath(pts);
  const areaD =
    pts.length > 0
      ? `${lineD} L ${pts[pts.length - 1].x.toFixed(2)} ${baseline.toFixed(2)} L ${pts[0].x.toFixed(2)} ${baseline.toFixed(2)} Z`
      : "";

  const labelStep = n <= 7 ? 1 : Math.max(1, Math.ceil(n / 6));
  const xStep = Math.max(1, Math.ceil(n / 5));

  function handleMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || n === 0) return;
    const vx = ((e.clientX - rect.left) / rect.width) * W;
    const idx = n > 1 ? Math.round((vx - PAD_X) / stepX) : 0;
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
    ? Math.max(4, Math.min(W - tipW - 4, hovered.x - tipW / 2))
    : 0;
  const tipY = hovered ? Math.max(2, hovered.y - tipH - 10) : 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between px-1">
        <span className="text-[11px] font-bold tracking-wide text-stone-600">{label}</span>
        <span
          className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-stone-400"
          aria-hidden="true"
        >
          <span className="w-4 h-[3px] rounded-full" style={{ backgroundColor: color }} />
          {compactValue(maxVal)}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto block select-none touch-pan-y"
        role="img"
        aria-label={label}
        onPointerMove={handleMove}
        onPointerLeave={() => onHover(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.26" />
            <stop offset="55%" stopColor={color} stopOpacity="0.1" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal guides */}
        {[0, 0.5, 1].map((frac) => {
          const gy = PAD_TOP + PLOT_H * (1 - frac);
          return (
            <line
              key={frac}
              x1={PAD_X}
              y1={gy}
              x2={W - PAD_X}
              y2={gy}
              stroke="var(--chart-grid)"
              strokeDasharray="3 4"
              strokeWidth="1"
            />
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

        {/* Nodes */}
        {pts.map((p, i) => {
          const active = hoverIdx === i;
          return (
            <circle
              key={p.key || i}
              cx={p.x}
              cy={p.y}
              r={active ? 4.4 : n > 45 ? 1.5 : 2.3}
              fill={active ? "var(--bg-overlay)" : color}
              stroke={color}
              strokeWidth={active ? 2.4 : 0}
            />
          );
        })}

        {/* Value labels above nodes (sampled for dense ranges + hovered) */}
        {pts.map((p, i) => {
          const show = n <= 7 || i % labelStep === 0 || i === n - 1 || hoverIdx === i;
          if (!show) return null;
          const isHovered = hoverIdx === i;
          return (
            <text
              key={`v-${p.key || i}`}
              x={Math.max(14, Math.min(W - 14, p.x))}
              y={Math.max(11, p.y - 8)}
              textAnchor="middle"
              fontSize="10"
              fontWeight={isHovered ? 700 : 500}
              fill={isHovered ? color : "#64748b"}
            >
              {compactValue(p.value)}
            </text>
          );
        })}

        {/* X axis dates (aligned in both charts) */}
        {keys.map((k, i) => {
          if (i % xStep !== 0 && i !== n - 1) return null;
          const x = Math.max(20, Math.min(W - 20, pts[i]?.x ?? 0));
          return (
            <text
              key={`x-${k}`}
              x={x}
              y={H - 8}
              textAnchor="middle"
              fontSize="10"
              fill="#64748b"
            >
              {k.slice(5).replace("-", "/")}
            </text>
          );
        })}

        {/* Hover guide + synced bubble */}
        {hovered && (
          <g pointerEvents="none">
            <line
              x1={hovered.x}
              y1={PAD_TOP - 4}
              x2={hovered.x}
              y2={baseline}
              stroke="var(--border-strong)"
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
              fill="var(--bg-overlay)"
              stroke="var(--border-subtle)"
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
      {/* Screen-reader friendly range hint */}
      <span className="sr-only">{`${label} · ${rangeDays}d`}</span>
    </div>
  );
}

export function LearningTrendCharts({
  userId,
  langCode,
  t,
}: {
  userId: string;
  langCode: string;
  t: UIStrings;
}) {
  const [metric, setMetric] = useState<MetricId>("reading");
  const [rangeDays, setRangeDays] = useState<RangeDays>(7);
  const [rows, setRows] = useState<Record<string, DailyStatRow>>({});
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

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
    const field =
      metric === "reading"
        ? "words_read"
        : metric === "known"
          ? "lexemes_graduated"
          : metric === "coins"
            ? "coins_earned"
            : "listen_minutes";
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
  const metricLabel =
    metric === "reading"
      ? t.trendMetricReading
      : metric === "known"
        ? t.trendMetricKnown
        : metric === "coins"
          ? "金币"
          : t.trendMetricListening;
  const unit =
    metric === "listening"
      ? t.trendUnitMinutes
      : metric === "coins"
        ? "coins"
        : t.trendUnitWords;
  const rangeLabel =
    rangeDays === 7 ? t.trendRange7 : rangeDays === 30 ? t.trendRange30 : t.trendRange90;

  function pickMetric(next: MetricId) {
    setMetric(next);
    setHoverIdx(null);
  }
  function pickRange(next: RangeDays) {
    setRangeDays(next);
    setHoverIdx(null);
  }

  return (
    <div className="bg-white border border-stone-200/85 rounded-2xl p-5 space-y-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-slate-600" />
          <h2 className="font-serif text-lg font-bold text-slate-900">{t.trendTitle}</h2>
        </div>
        <label className="relative inline-flex items-center">
          <span className="sr-only">{t.trendTitle}</span>
          <select
            value={metric}
            onChange={(e) => pickMetric(e.target.value as MetricId)}
            className="h-9 ps-3 pe-8 rounded-xl border border-stone-200/90 bg-stone-50 text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-500 cursor-pointer appearance-none"
          >
            <option value="reading">{t.trendMetricReading}</option>
            <option value="known">{t.trendMetricKnown}</option>
            <option value="listening">{t.trendMetricListening}</option>
            <option value="coins">金币 / Coins</option>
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
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold text-stone-500">
            {rangeLabel} · {metricLabel}
          </div>
          <div className="font-serif text-3xl font-bold text-slate-900 tabular-nums leading-tight">
            {total.toLocaleString()}
            <span className="text-xs font-semibold text-stone-500 ms-1.5">{unit}</span>
          </div>
        </div>
        <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-stone-100 border border-stone-200/70 text-[11px] font-semibold">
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
              onClick={() => pickRange(r.days)}
              className={`px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                rangeDays === r.days
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-stone-500 hover:text-slate-900"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {!hasData && (
        <div className="text-[11px] text-stone-500">{t.trendEmpty}</div>
      )}

      <div className="space-y-4 pt-1">
        <TrendAreaChart
          label={t.trendCumulative}
          keys={keys}
          values={cumulativeValues}
          color="var(--accent-pine)"
          gradientId="lektioTrendCumGrad"
          unit={unit}
          hoverIdx={hoverIdx}
          onHover={setHoverIdx}
          rangeDays={rangeDays}
        />
        <TrendAreaChart
          label={t.trendDaily}
          keys={keys}
          values={dailyValues}
          color="var(--chart-daily)"
          gradientId="lektioTrendDailyGrad"
          unit={unit}
          hoverIdx={hoverIdx}
          onHover={setHoverIdx}
          rangeDays={rangeDays}
        />
      </div>
    </div>
  );
}
