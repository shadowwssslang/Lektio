"use client";

import { useEffect, useState } from "react";
import { Bell, X } from "lucide-react";
import { ADMIN_CLAIMS_UPDATED_EVENT } from "@/components/settings/AdminPaymentClaimsSection";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { UserProfile } from "@/lib/types";
import { useUiTheme } from "@/lib/uiTheme";

/**
 * Fetches pending Pro payment claim count ONLY for admin users (zero requests for regular users).
 * Automatically syncs when AdminPaymentClaimsSection approves/rejects/refreshes.
 */
export function useAdminPendingClaimsCount(profile: UserProfile): number {
  const isAdmin = profile.role === "admin";
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!isAdmin || !isSupabaseConfigured()) {
      setCount(0);
      return;
    }

    let cancelled = false;
    const fetchCount = async () => {
      try {
        const supabase = getSupabaseBrowserClient();
        const { data } = supabase
          ? await supabase.auth.getSession()
          : { data: { session: null } };
        const token = data.session?.access_token;
        if (!token) return;
        const res = await fetch("/api/admin/claims?countOnly=1", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const json = await res.json().catch(() => ({}));
        if (!cancelled && typeof json.pendingCount === "number") {
          setCount(json.pendingCount);
        }
      } catch {
        // silent
      }
    };

    void fetchCount();

    const onUpdated = (e: Event) => {
      const next = (e as CustomEvent<{ pendingCount?: number }>).detail?.pendingCount;
      if (typeof next === "number") {
        setCount(next);
      } else {
        void fetchCount();
      }
    };
    window.addEventListener(ADMIN_CLAIMS_UPDATED_EVENT, onUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener(ADMIN_CLAIMS_UPDATED_EVENT, onUpdated);
    };
  }, [isAdmin, profile.id]);

  return isAdmin ? count : 0;
}

export function AdminClaimsToast({
  pendingCount,
  isZh = true,
  onHandle,
}: {
  pendingCount: number;
  isZh?: boolean;
  onHandle: () => void;
}) {
  const { theme } = useUiTheme();
  const [dismissed, setDismissed] = useState(false);

  // Re-show automatically if count increases after dismissal; clear when count hits 0
  useEffect(() => {
    if (pendingCount <= 0) {
      setDismissed(false);
    }
  }, [pendingCount]);

  if (pendingCount <= 0 || dismissed) return null;

  return (
    <div
      className={`fixed top-4 end-4 z-[60] w-[min(320px,calc(100vw-2rem))] rounded-2xl border p-3.5 shadow-xl ${theme.popover}`}
    >
      <div className="flex items-start gap-2.5">
        <span className="w-8 h-8 rounded-full bg-red-500/12 text-red-500 flex items-center justify-center shrink-0">
          <Bell className="w-4 h-4" />
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className={`text-[13px] font-semibold ${theme.headingText}`}>
                {isZh
                  ? `有 ${pendingCount} 笔 Pro 付款待核验`
                  : `${pendingCount} Pro payment(s) pending`}
              </div>
              <p className={`text-[11px] mt-0.5 leading-snug ${theme.mutedText}`}>
                {isZh
                  ? "核验到账后一键自动发码并开通会员。"
                  : "Approve once to issue a code and activate Pro."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition shrink-0 ${theme.navInactive}`}
              aria-label="Close"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDismissed(true);
                onHandle();
              }}
              className={`h-7.5 px-3 rounded-lg text-[11.5px] font-semibold cursor-pointer transition ${theme.primaryBtn}`}
            >
              {isZh ? "去处理" : "Review"}
            </button>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className={`h-7.5 px-3 rounded-lg text-[11.5px] font-medium cursor-pointer transition ${theme.secondaryBtn}`}
            >
              {isZh ? "稍后" : "Later"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
