"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { ArrowRight, Check, ChevronLeft, Hand, Sparkles, X } from "lucide-react";
import { useUiTheme } from "@/lib/uiTheme";

export interface ImmersiveTourStep {
  id: string;
  /** CSS selector for the DOM element to spotlight (e.g. '[data-tour="header-progress"]') */
  targetSelector: string;
  titleZh: string;
  titleEn: string;
  bodyZh: string;
  bodyEn: string;
  /** When true, clicking the highlighted element itself automatically advances the tour */
  advanceOnTargetClick?: boolean;
  /** Optional action to run before locating the step target (e.g. switch active tab) */
  onBeforeEnter?: () => void;
  /** Preferred tooltip placement relative to the spotlight */
  placement?: "bottom" | "top" | "right" | "left";
}

interface ImmersiveTourProps {
  open: boolean;
  steps: ImmersiveTourStep[];
  isZh: boolean;
  onComplete: () => void;
  onSkip: () => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 8;

export function ImmersiveTour({
  open,
  steps,
  isZh,
  onComplete,
  onSkip,
}: ImmersiveTourProps) {
  const { theme } = useUiTheme();
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 800 });

  const currentStep = steps[stepIdx] ?? null;

  useEffect(() => {
    if (open) {
      setStepIdx(0);
    }
  }, [open]);

  const handleNext = useCallback(() => {
    if (stepIdx >= steps.length - 1) {
      onComplete();
    } else {
      setStepIdx((i) => i + 1);
    }
  }, [stepIdx, steps.length, onComplete]);

  const handlePrev = useCallback(() => {
    setStepIdx((i) => Math.max(0, i - 1));
  }, []);

  // Run onBeforeEnter hook when entering a step (e.g. switching to Vocab tab)
  useEffect(() => {
    if (!open || !currentStep) return;
    currentStep.onBeforeEnter?.();
  }, [open, currentStep]);

  // Measure target element & keep spotlight locked on scroll / resize / DOM changes
  useLayoutEffect(() => {
    if (!open || !currentStep || typeof window === "undefined") {
      setRect(null);
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let boundTargetEl: HTMLElement | null = null;

    const onTargetClick = () => {
      // Allow the real click handler to execute first, then smoothly advance
      setTimeout(() => {
        if (!cancelled) handleNext();
      }, 160);
    };

    const measure = () => {
      if (cancelled) return;
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const candidates = Array.from(
        document.querySelectorAll(currentStep.targetSelector)
      ) as HTMLElement[];
      const el =
        candidates.find((node) => {
          const box = node.getBoundingClientRect();
          return box.width > 0 && box.height > 0;
        }) ?? null;
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      setRect({
        top: Math.max(0, r.top - PAD),
        left: Math.max(0, r.left - PAD),
        width: r.width + PAD * 2,
        height: r.height + PAD * 2,
      });

      if (currentStep.advanceOnTargetClick && boundTargetEl !== el) {
        if (boundTargetEl) {
          boundTargetEl.removeEventListener("click", onTargetClick, true);
        }
        boundTargetEl = el;
        el.addEventListener("click", onTargetClick, true);
      }
    };

    const locateAndScroll = (attempt = 0) => {
      if (cancelled) return;
      const el = document.querySelector(currentStep.targetSelector) as HTMLElement | null;
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.top < 72 || r.bottom > window.innerHeight - 90) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        measure();
        // Re-measure after smooth scroll settles
        retryTimer = setTimeout(measure, 320);
      } else if (attempt < 8) {
        retryTimer = setTimeout(() => locateAndScroll(attempt + 1), 120);
      } else {
        setRect(null);
      }
    };

    locateAndScroll();

    const onViewportChange = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measure);
    };
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSkip();
      else if (e.key === "ArrowRight") handleNext();
      else if (e.key === "ArrowLeft") handlePrev();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (retryTimer) clearTimeout(retryTimer);
      window.removeEventListener("scroll", onViewportChange, true);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("keydown", onKeyDown);
      if (boundTargetEl) {
        boundTargetEl.removeEventListener("click", onTargetClick, true);
      }
    };
  }, [open, currentStep, handleNext, handlePrev, onSkip]);

  if (!open || !currentStep) return null;

  const isLast = stepIdx === steps.length - 1;
  const cardWidth = Math.min(340, viewport.w - 24);

  // Compute non-overlapping tooltip card coordinates
  let cardTop = Math.max(80, viewport.h / 2 - 110);
  let cardLeft = Math.max(12, (viewport.w - cardWidth) / 2);

  if (rect) {
    const spaceBelow = viewport.h - (rect.top + rect.height);
    const spaceAbove = rect.top;
    const spaceRight = viewport.w - (rect.left + rect.width);

    if (currentStep.placement === "right" && spaceRight >= cardWidth + 24) {
      cardLeft = rect.left + rect.width + 14;
      cardTop = Math.max(16, Math.min(viewport.h - 220, rect.top));
    } else if (currentStep.placement === "top" && spaceAbove >= 190) {
      cardTop = Math.max(16, rect.top - 190);
      cardLeft = Math.max(12, Math.min(viewport.w - cardWidth - 12, rect.left));
    } else if (spaceBelow >= 190) {
      cardTop = rect.top + rect.height + 14;
      cardLeft = Math.max(12, Math.min(viewport.w - cardWidth - 12, rect.left + rect.width / 2 - cardWidth / 2));
    } else if (spaceAbove >= 190) {
      cardTop = Math.max(16, rect.top - 196);
      cardLeft = Math.max(12, Math.min(viewport.w - cardWidth - 12, rect.left + rect.width / 2 - cardWidth / 2));
    } else {
      cardTop = Math.max(16, Math.min(viewport.h - 210, rect.top + rect.height + 10));
      cardLeft = Math.max(12, (viewport.w - cardWidth) / 2);
    }
  }

  return (
    <div className="fixed inset-0 z-[120] pointer-events-none" role="dialog" aria-modal="false">
      {/* 4-Panel Scrim Cutout: blocks background while leaving the spotlighted target 100% clickable */}
      {rect ? (
        <>
          <div
            className="fixed left-0 right-0 top-0 bg-slate-950/55 backdrop-blur-[1px] pointer-events-auto transition-all duration-200"
            style={{ height: Math.max(0, rect.top) }}
            onClick={(e) => e.stopPropagation()}
          />
          <div
            className="fixed left-0 right-0 bottom-0 bg-slate-950/55 backdrop-blur-[1px] pointer-events-auto transition-all duration-200"
            style={{ top: rect.top + rect.height }}
            onClick={(e) => e.stopPropagation()}
          />
          <div
            className="fixed left-0 bg-slate-950/55 backdrop-blur-[1px] pointer-events-auto transition-all duration-200"
            style={{ top: rect.top, height: rect.height, width: Math.max(0, rect.left) }}
            onClick={(e) => e.stopPropagation()}
          />
          <div
            className="fixed right-0 bg-slate-950/55 backdrop-blur-[1px] pointer-events-auto transition-all duration-200"
            style={{
              top: rect.top,
              height: rect.height,
              left: rect.left + rect.width,
            }}
            onClick={(e) => e.stopPropagation()}
          />

          {/* Pulsing Spotlight Frame around the clickable target */}
          <div
            className="fixed rounded-2xl pointer-events-none transition-all duration-200"
            style={{
              top: rect.top,
              left: rect.left,
              width: rect.width,
              height: rect.height,
              boxShadow: `0 0 0 3px ${theme.ringStroke}, 0 0 0 8px ${theme.ringStroke}33`,
            }}
          >
            {currentStep.advanceOnTargetClick && (
              <span
                className={`absolute -top-3.5 right-2 px-2 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shadow-md animate-bounce ${theme.primaryBtn}`}
              >
                <Hand className="w-3 h-3" />
                {isZh ? "点这里" : "Click here"}
              </span>
            )}
          </div>
        </>
      ) : (
        <div className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1.5px] pointer-events-auto" />
      )}

      {/* Floating Native-Themed Coach Card */}
      <div
        className={`fixed pointer-events-auto rounded-2xl p-4 space-y-3 shadow-2xl transition-all duration-200 ${theme.popover}`}
        style={{
          top: cardTop,
          left: cardLeft,
          width: cardWidth,
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${theme.accentPill}`}>
            <Sparkles className="w-3 h-3" />
            {isZh ? `互动引导 ${stepIdx + 1}/${steps.length}` : `Guide ${stepIdx + 1}/${steps.length}`}
          </span>
          <button
            type="button"
            onClick={onSkip}
            title={isZh ? "跳过引导" : "Skip tour"}
            className={`p-1 rounded-lg transition cursor-pointer ${theme.mutedText} hover:opacity-100`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1">
          <h3 className={`text-sm font-extrabold tracking-tight ${theme.headingText}`}>
            {isZh ? currentStep.titleZh : currentStep.titleEn}
          </h3>
          <p className={`text-xs leading-relaxed ${theme.bodyText}`}>
            {isZh ? currentStep.bodyZh : currentStep.bodyEn}
          </p>
        </div>

        {/* Step dots + Prev / Next controls */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1">
            {steps.map((s, idx) => (
              <span
                key={s.id}
                className="h-1.5 rounded-full transition-all"
                style={{
                  width: idx === stepIdx ? 18 : 6,
                  backgroundColor: idx === stepIdx ? theme.ringStroke : theme.ringTrack,
                }}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={handlePrev}
                className={`h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-0.5 transition cursor-pointer ${theme.secondaryBtn}`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                {isZh ? "上一步" : "Back"}
              </button>
            )}
            <button
              type="button"
              onClick={handleNext}
              className={`h-8 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer ${theme.primaryBtn}`}
            >
              {isLast ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  {isZh ? "开始阅读" : "Done"}
                </>
              ) : (
                <>
                  {isZh ? (currentStep.advanceOnTargetClick ? "下一步" : "继续") : "Next"}
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
