"use client";

import { useRef, useState } from "react";
import { Download, Share2, X } from "lucide-react";
import { ratingToScaleTier } from "@/lib/proficiencyShared";
import { useUiTheme } from "@/lib/uiTheme";

interface ReadingShareCardModalProps {
  open: boolean;
  onClose: () => void;
  langName: string;
  langCode: string;
  readingRating: number;
  knownCount: number;
  streakDays: number;
  displayName?: string;
  isZh?: boolean;
}

const CARD_PALETTES = {
  obsidian: {
    name: "曜黑霓虹",
    bg1: "#090d16",
    bg2: "#111b2e",
    accent: "#10b981",
    text: "#f8fafc",
    muted: "#94a3b8",
    panel: "rgba(255,255,255,0.07)",
    border: "rgba(255,255,255,0.14)",
  },
  paper: {
    name: "纸感杂志",
    bg1: "#faf8f4",
    bg2: "#f1ede4",
    accent: "#059669",
    text: "#111827",
    muted: "#57534e",
    panel: "rgba(17,24,39,0.04)",
    border: "rgba(17,24,39,0.10)",
  },
  midnight: {
    name: "午夜靛蓝",
    bg1: "#0f172a",
    bg2: "#1e1b4b",
    accent: "#38bdf8",
    text: "#f8fafc",
    muted: "#a5b4fc",
    panel: "rgba(255,255,255,0.08)",
    border: "rgba(165,180,252,0.22)",
  },
} as const;

type CardPaletteId = keyof typeof CARD_PALETTES;

export function ReadingShareCardModal({
  open,
  onClose,
  langName,
  langCode,
  readingRating,
  knownCount,
  streakDays,
  displayName,
  isZh = true,
}: ReadingShareCardModalProps) {
  const { theme } = useUiTheme();
  const [paletteId, setPaletteId] = useState<CardPaletteId>("obsidian");
  const [exporting, setExporting] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  if (!open) return null;

  const tier = ratingToScaleTier(readingRating);
  const pal = CARD_PALETTES[paletteId];

  function handleExportPng() {
    setExporting(true);
    try {
      const canvas = canvasRef.current || document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Background gradient
      const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
      grad.addColorStop(0, pal.bg1);
      grad.addColorStop(1, pal.bg2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1350);

      // Subtle glow orb
      const orb = ctx.createRadialGradient(860, 220, 40, 860, 220, 440);
      orb.addColorStop(0, `${pal.accent}33`);
      orb.addColorStop(1, `${pal.accent}00`);
      ctx.fillStyle = orb;
      ctx.fillRect(0, 0, 1080, 1350);

      // Brand header
      ctx.fillStyle = pal.accent;
      ctx.font = "800 34px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillText("LEKTIO", 84, 128);
      ctx.fillStyle = pal.muted;
      ctx.font = "600 24px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillText(new Date().toISOString().slice(0, 10), 860, 128);

      // Language pill
      ctx.fillStyle = pal.panel;
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(84, 210, 320, 58, 29);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.text;
      ctx.font = "700 24px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillText(`${langName} · ${langCode.toUpperCase()}`, 114, 248);

      // Main rating display
      ctx.fillStyle = pal.muted;
      ctx.font = "700 24px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillText(isZh ? "当前阅读能力分" : "READING RATING", 84, 385);

      ctx.fillStyle = pal.text;
      ctx.font = "900 180px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillText(String(readingRating), 78, 560);

      ctx.fillStyle = pal.accent;
      ctx.font = "800 44px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillText(`CEFR ${tier.cefr}  ·  ${tier.level}`, 84, 635);

      // Progress bar
      ctx.fillStyle = pal.panel;
      ctx.beginPath();
      ctx.roundRect(84, 695, 912, 22, 11);
      ctx.fill();
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.roundRect(84, 695, Math.max(40, Math.round((912 * tier.progressPct) / 100)), 22, 11);
      ctx.fill();

      // Stats grid
      const stats = [
        { label: isZh ? "已知词量" : "KNOWN WORDS", val: knownCount.toLocaleString() },
        { label: isZh ? "连续阅读" : "STREAK", val: `${streakDays}${isZh ? " 天" : "d"}` },
      ];
      stats.forEach((st, idx) => {
        const x = 84 + idx * 472;
        ctx.fillStyle = pal.panel;
        ctx.strokeStyle = pal.border;
        ctx.beginPath();
        ctx.roundRect(x, 800, 440, 210, 28);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = pal.muted;
        ctx.font = "700 22px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        ctx.fillText(st.label, x + 40, 868);
        ctx.fillStyle = pal.text;
        ctx.font = "900 68px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        ctx.fillText(st.val, x + 40, 958);
      });

      // Footer
      ctx.fillStyle = pal.muted;
      ctx.font = "600 26px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      const footerUser = displayName ? `${displayName} · ` : "";
      ctx.fillText(`${footerUser}lektio.top/test`, 84, 1230);
      ctx.fillStyle = pal.accent;
      ctx.font = "700 24px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillText(isZh ? "在真实语境里自然习得" : "Read the world naturally", 84, 1272);

      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `lektio-${langCode}-${readingRating}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setExporting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[180] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-md rounded-3xl p-5 space-y-4 shadow-2xl ${theme.card}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-extrabold text-sm">
            <Share2 className="w-4 h-4 text-emerald-500" />
            <span>{isZh ? "生成阅读分享卡" : "Share Reading Card"}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live preview card */}
        <div
          className="rounded-2xl p-6 aspect-[4/5] flex flex-col justify-between border"
          style={{
            background: `linear-gradient(145deg, ${pal.bg1}, ${pal.bg2})`,
            color: pal.text,
            borderColor: pal.border,
          }}
        >
          <div className="flex items-center justify-between text-xs font-bold">
            <span style={{ color: pal.accent }}>LEKTIO</span>
            <span style={{ color: pal.muted }}>{langName} · {langCode.toUpperCase()}</span>
          </div>
          <div className="space-y-2">
            <div className="text-[11px] font-bold tracking-wider uppercase" style={{ color: pal.muted }}>
              {isZh ? "当前阅读能力分" : "READING RATING"}
            </div>
            <div className="text-6xl font-black tabular-nums leading-none">{readingRating}</div>
            <div className="text-sm font-extrabold" style={{ color: pal.accent }}>
              CEFR {tier.cefr} · {tier.level}
            </div>
            <div className="h-2 rounded-full overflow-hidden mt-3" style={{ background: pal.panel }}>
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.max(6, tier.progressPct)}%`, background: pal.accent }}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl p-3 border" style={{ background: pal.panel, borderColor: pal.border }}>
              <div className="text-[10px] font-bold" style={{ color: pal.muted }}>
                {isZh ? "已知词量" : "KNOWN WORDS"}
              </div>
              <div className="text-2xl font-black tabular-nums mt-0.5">
                {knownCount.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl p-3 border" style={{ background: pal.panel, borderColor: pal.border }}>
              <div className="text-[10px] font-bold" style={{ color: pal.muted }}>
                {isZh ? "连续阅读" : "STREAK"}
              </div>
              <div className="text-2xl font-black tabular-nums mt-0.5">
                {streakDays}{isZh ? " 天" : "d"}
              </div>
            </div>
          </div>
        </div>

        {/* Palette switcher */}
        <div className="flex items-center gap-2">
          {(Object.keys(CARD_PALETTES) as CardPaletteId[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setPaletteId(id)}
              className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                paletteId === id
                  ? "border-emerald-500 bg-emerald-500/10 text-emerald-600"
                  : `${theme.divider} opacity-75 hover:opacity-100`
              }`}
            >
              {CARD_PALETTES[id].name}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={handleExportPng}
          className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold transition cursor-pointer disabled:opacity-60"
        >
          <Download className="w-4 h-4" />
          {isZh ? "导出高清 PNG 分享卡" : "Download PNG Card"}
        </button>

        <canvas ref={canvasRef} className="hidden" />
      </div>
    </div>
  );
}
