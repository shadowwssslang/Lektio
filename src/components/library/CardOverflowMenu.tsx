"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Check, EyeOff, Info, MoreVertical, Pin, PinOff, Share2, Trash2 } from "lucide-react";
import { useUiTheme } from "@/lib/uiTheme";

export interface CardOverflowMenuProps {
  detailHref?: string;
  onOpenDetail?: () => void;
  isPinned?: boolean;
  onTogglePin?: () => void;
  onRemoveFromContinue?: () => void;
  onDelete?: (e: React.MouseEvent) => void;
  deleteLabel?: string;
  shareUrl?: string;
  shareTitle?: string;
  onShareCustom?: () => void;
  isZh?: boolean;
  tone?: "default" | "overlay";
}

interface MenuPosition {
  top: number;
  left: number;
}

const MENU_WIDTH = 176;
const VIEWPORT_MARGIN = 8;
const MENU_GAP = 4;

export function CardOverflowMenu({
  detailHref,
  onOpenDetail,
  isPinned = false,
  onTogglePin,
  onRemoveFromContinue,
  onDelete,
  deleteLabel,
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
  const [pos, setPos] = useState<MenuPosition | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const computePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn || typeof window === "undefined") return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = menuRef.current?.offsetWidth || MENU_WIDTH;
    const estimatedHeight = menuRef.current?.offsetHeight || (onDelete ? 168 : 124);

    // Align right edge with trigger button, clamped within viewport horizontally.
    let left = rect.right - menuWidth;
    if (left + menuWidth > window.innerWidth - VIEWPORT_MARGIN) {
      left = window.innerWidth - VIEWPORT_MARGIN - menuWidth;
    }
    if (left < VIEWPORT_MARGIN) {
      left = VIEWPORT_MARGIN;
    }

    // Prefer opening below; flip upward if bottom space is insufficient.
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_MARGIN;
    const spaceAbove = rect.top - VIEWPORT_MARGIN;
    let top = rect.bottom + MENU_GAP;
    if (spaceBelow < estimatedHeight && spaceAbove > spaceBelow) {
      top = Math.max(VIEWPORT_MARGIN, rect.top - estimatedHeight - MENU_GAP);
    } else if (top + estimatedHeight > window.innerHeight - VIEWPORT_MARGIN) {
      top = Math.max(VIEWPORT_MARGIN, window.innerHeight - VIEWPORT_MARGIN - estimatedHeight);
    }

    setPos({ top, left });
  }, [onDelete]);

  const closeMenu = useCallback(() => {
    setOpen(false);
    setPos(null);
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const rafId = window.requestAnimationFrame(() => computePosition());
    return () => window.cancelAnimationFrame(rafId);
  }, [open, computePosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (containerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      closeMenu();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMenu();
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", closeMenu, true);
    window.addEventListener("resize", closeMenu);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", closeMenu, true);
      window.removeEventListener("resize", closeMenu);
    };
  }, [open, closeMenu]);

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

  function handleTogglePin(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setOpen(false);
    onTogglePin?.();
  }

  function handleRemove(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setOpen(false);
    onRemoveFromContinue?.();
  }

  function handleDelete(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setOpen(false);
    onDelete?.(e);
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

  const menuPortal =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={
              pos
                ? { top: pos.top, left: pos.left, width: MENU_WIDTH }
                : { top: -9999, left: -9999, width: MENU_WIDTH, visibility: "hidden" }
            }
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className={`fixed z-[200] rounded-xl py-1 text-xs ${theme.popover}`}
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

            {onTogglePin && (
              <button
                type="button"
                role="menuitem"
                onClick={handleTogglePin}
                className={`w-full px-3 py-2 text-left flex items-center gap-2 transition cursor-pointer ${theme.bodyText} ${theme.navInactive}`}
              >
                {isPinned ? (
                  <PinOff className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                ) : (
                  <Pin className="w-3.5 h-3.5 shrink-0 opacity-75" />
                )}
                <span className="truncate">
                  {isPinned
                    ? isZh
                      ? "取消置顶"
                      : "Unpin"
                    : isZh
                      ? "置顶到在读"
                      : "Pin to Continue"}
                </span>
              </button>
            )}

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

            {onDelete && (
              <>
                <div className={`my-1 border-t ${theme.divider}`} />
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleDelete}
                  className="w-full px-3 py-2 text-left flex items-center gap-2 transition cursor-pointer text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {deleteLabel || (isZh ? "删除课程" : "Delete")}
                  </span>
                </button>
              </>
            )}
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={containerRef} className="relative inline-flex shrink-0">
      <button
        ref={triggerRef}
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
      {menuPortal}
    </div>
  );
}
