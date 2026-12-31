"use client";

import { useSyncExternalStore } from "react";
import { ExternalLink, X } from "lucide-react";
import {
  CHROME_EXTENSION_STORE_URL,
  COMMUNITY_QQ_GROUP_ID,
  COMMUNITY_QQ_GROUP_URL,
} from "@/lib/plan";
import type { UILocale } from "@/lib/types";

const NOTICE_STORAGE_KEY = "lektio_notice_cws_qq_v2";

const listeners = new Set<() => void>();

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  if (typeof window !== "undefined") {
    const onStorage = (e: StorageEvent) => {
      if (e.key === NOTICE_STORAGE_KEY) cb();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(cb);
      window.removeEventListener("storage", onStorage);
    };
  }
  return () => {
    listeners.delete(cb);
  };
}

function getDismissedSnapshot(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(NOTICE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getServerSnapshot(): boolean {
  return true;
}

export function SiteAnnouncementBanner({ uiLocale }: { uiLocale?: UILocale }) {
  const dismissed = useSyncExternalStore(subscribe, getDismissedSnapshot, getServerSnapshot);
  if (dismissed) return null;

  const isZh = (uiLocale ?? "zh-CN").toLowerCase().startsWith("zh");

  function handleDismiss() {
    try {
      window.localStorage.setItem(NOTICE_STORAGE_KEY, "1");
    } catch {
      // ignore storage errors
    }
    listeners.forEach((cb) => cb());
  }

  return (
    <div className="mb-4 px-4 sm:px-5 py-3 rounded-2xl bg-emerald-50/90 border border-emerald-200/80 text-emerald-950 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10.5px] font-bold tracking-wide shrink-0 mt-0.5">
          {isZh ? "正式上架" : "Live"}
        </span>
        <p className="text-xs sm:text-[13px] leading-relaxed font-medium text-emerald-950/90">
          {isZh
            ? "Lektio 浏览器插件已正式上架 Chrome 商店（支持一键安装与自动更新，旧离线包用户建议卸载重装）；反馈建议与交流欢迎加入官方 QQ 群。"
            : "Lektio Companion is live on the Chrome Web Store (one-click install & auto-updates). Join our community group for feedback and updates."}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-center">
        <a
          href={CHROME_EXTENSION_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition whitespace-nowrap"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          {isZh ? "前往 Chrome 商店" : "Chrome Web Store"}
        </a>
        <a
          href={COMMUNITY_QQ_GROUP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-emerald-100/70 border border-emerald-300/80 text-emerald-800 text-xs font-semibold transition whitespace-nowrap"
        >
          {isZh ? `加入 QQ 群 ${COMMUNITY_QQ_GROUP_ID}` : `QQ Group ${COMMUNITY_QQ_GROUP_ID}`}
        </a>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label={isZh ? "关闭通知" : "Dismiss notice"}
          className="w-7 h-7 rounded-full inline-flex items-center justify-center text-emerald-700 hover:text-emerald-950 hover:bg-emerald-100/80 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
