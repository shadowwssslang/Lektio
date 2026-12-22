"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, EyeOff, Info, MoreVertical, Share2 } from "lucide-react";
import { useUiTheme } from "@/lib/uiTheme";

export interface CardOverflowMenuProps {
  detailHref?: string;
  onOpenDetail?: () => void;
  onRemoveFromContinue?: () => void;
  shareUrl?: string;
  shareTitle?: string;
  onShareCustom?: () => void;
  isZh?: boolean;
  tone?: "default" | "overlay";
}

export function CardOverflowMenu({
  detailHref,
  onOpenDetail,
  onRemoveFromContinue,
  shareUrl,
  shareTitle,
  onShareCustom,
  isZh = false,
  tone = "default",
}: CardOverflowMenuProps) {
  const { theme } = useUiTheme();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function handleDetail(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setOpen(false);
    if (onOpenDetail) {
      onOpenDetail();
    } else if (detailHref) {
      router.push(detailHref);
    }
  }

  function handleRemove(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setOpen(false);
    onRemoveFromContinue?.();
  }

  async function handleShare(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (onShareCustom) {
      setOpen(false);
      onShareCustom();
      return;
    }
    const rawTarget = shareUrl || detailHref || "";
    const fullUrl =
      typeof window !== "undefined"
        ? rawTarget.startsWith("http")
          ? rawTarget
          : `${window.location.origin}${rawTarget.startsWith("/") ? rawTarget : `/${rawTarget}`}`
        : rawTarget;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullUrl);
      } else if (typeof navigator !== "undefined" && "share" in navigator && shareTitle) {
        await (navigator as Navigator & { share?: (d: { title: string; url: string }) => Promise<void> }).share?.({
          title: shareTitle,
          url: fullUrl,
        });
      }
      setCopied(true);
      window.setTimeout(() => {
        setCopied(false);
        setOpen(false);
      }, 900);
    } catch {
      setOpen(false);
    }
  }

  const triggerClass =
    tone === "overlay"
      ? "relative w-7 h-7 after:content-[''] after:absolute after:-inset-2 rounded-full bg-slate-950/55 hover:bg-slate-950/80 text-white backdrop-blur-xs inline-flex items-center justify-center transition cursor-pointer"
      : `relative w-6 h-6 after:content-[''] after:absolute after:-inset-2 rounded-md inline-flex items-center justify-center transition cursor-pointer shrink-0 ${theme.mutedText} ${theme.navInactive}`;

  return (
    <div ref={containerRef} className="relative inline-flex shrink-0">
      <button
        type="button"
        aria-label={isZh ? "更多操作" : "More actions"}
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={triggerClass}
      >
        <MoreVertical className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          role="menu"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          className={`absolute right-0 top-full mt-1 z-40 w-44 rounded-xl py-1 text-xs ${theme.popover}`}
        >
          <button
            type="button"
            role="menuitem"
            disabled={!onOpenDetail && !detailHref}
            onClick={handleDetail}
            className={`w-full px-3 py-2 text-left flex items-center gap-2 transition cursor-pointer disabled:opacity-40 ${theme.bodyText} ${theme.navInactive}`}
          >
            <Info className="w-3.5 h-3.5 shrink-0 opacity-75" />
            <span className="truncate">{isZh ? "课程详情" : "Course Info"}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={handleRemove}
            className={`w-full px-3 py-2 text-left flex items-center gap-2 transition cursor-pointer ${theme.bodyText} ${theme.navInactive}`}
          >
            <EyeOff className="w-3.5 h-3.5 shrink-0 opacity-75" />
            <span className="truncate">
              {isZh ? "移出继续学习" : "Remove from Continue"}
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={handleShare}
            className={`w-full px-3 py-2 text-left flex items-center gap-2 transition cursor-pointer ${theme.bodyText} ${theme.navInactive}`}
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
            ) : (
              <Share2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
            )}
            <span className="truncate">
              {copied
                ? isZh
                  ? "已复制链接"
                  : "Link copied"
                : isZh
                  ? "分享"
                  : "Share"}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
