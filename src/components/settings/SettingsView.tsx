"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Copy,
  Info,
  KeyRound,
  Languages,
  Loader2,
  Pencil,
  RefreshCw,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  AI_MODEL_OPTIONS,
  AI_PROVIDER_PRESETS,
  CustomAiLookupConfig,
  CustomAiProvider,
  DEFAULT_CUSTOM_AI_CONFIG,
  loadCustomAiConfig,
  PROMPT_PRESETS,
  PromptPresetId,
  saveCustomAiConfig,
} from "@/lib/aiLookupConfig";
import { clearAllCachedLessonAudio } from "@/lib/audioGenerator";
import { CountryFlag } from "@/components/CountryFlag";
import {
  DEFAULT_READER_APPEARANCE,
  getFontOption,
  loadReaderAppearance,
  PAPER_THEME_META,
  PaperTheme,
  READER_FONT_OPTIONS,
  ReaderAppearance,
  saveReaderAppearance,
} from "@/components/reader/ReaderSettingsPopover";
import { UserActivityStats } from "@/lib/gamification";
import { UIStrings } from "@/lib/i18n";
import { getSettingsStrings } from "@/lib/i18n-settings";
import { getLanguageConfig, TARGET_LANGUAGES, UI_LOCALES } from "@/lib/languages";
import {
  AUTO_IMMERSE_THRESHOLDS,
  BRIDGE_PROFICIENCY_THRESHOLD,
  DEFAULT_PREFERRED_TOPICS,
  getActivePreferredTopics,
  getEffectiveUILocale,
  PREFERRED_TOPICS,
  recommendTranslationLocale,
} from "@/lib/preferences";
import {
  parseLingqExportText,
  ratingToScaleTier,
  type LingqWashResult,
} from "@/lib/proficiencyShared";
import {
  applyLingqWashToProficiency,
  loadProficiencyRecord,
  subscribeProficiencyChanges,
} from "@/lib/proficiencyStore";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { AdminPanel } from "@/components/settings/AdminPanel";
import { MembershipCard } from "@/components/settings/MembershipCard";
import { isEffectivePaidPlan, resolveEffectivePlan } from "@/lib/plan";
import { UILocale, UserProfile } from "@/lib/types";
import { useUiTheme } from "@/lib/uiTheme";

type SettingsTab =
  | "general"
  | "reader"
  | "review"
  | "languages"
  | "ai"
  | "account"
  | "points"
  | "admin";

export interface ReaderBehaviorPrefs {
  autoPlayWordOnClick: boolean;
  pauseAudioOnWordClick: boolean;
  autoAdvance: boolean;
  autoPlaySentenceMode: boolean;
  showTranslationByDefault: boolean;
  autoMoveBlueOnPageTurn: boolean;
  cardsPerSession: number;
}

const BEHAVIOR_KEY = "lingflow_reader_behavior_v1";

export const DEFAULT_BEHAVIOR_PREFS: ReaderBehaviorPrefs = {
  autoPlayWordOnClick: true,
  pauseAudioOnWordClick: true,
  autoAdvance: true,
  autoPlaySentenceMode: false,
  showTranslationByDefault: false,
  autoMoveBlueOnPageTurn: false,
  cardsPerSession: 10,
};

export function loadReaderBehavior(): ReaderBehaviorPrefs {
  if (typeof window === "undefined") return DEFAULT_BEHAVIOR_PREFS;
  try {
    const raw = window.localStorage.getItem(BEHAVIOR_KEY);
    if (!raw) return DEFAULT_BEHAVIOR_PREFS;
    return { ...DEFAULT_BEHAVIOR_PREFS, ...(JSON.parse(raw) as Partial<ReaderBehaviorPrefs>) };
  } catch {
    return DEFAULT_BEHAVIOR_PREFS;
  }
}

export function saveReaderBehavior(next: ReaderBehaviorPrefs) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(BEHAVIOR_KEY, JSON.stringify(next));
}

function ToggleSwitch({
  checked,
  onChange,
  ariaLabel,
  onClass = "bg-emerald-600",
  offClass = "bg-slate-200",
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel?: string;
  onClass?: string;
  offClass?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors duration-200 focus:outline-none ${
        checked ? onClass : offClass
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-[0_1px_2px_rgba(15,23,42,0.18)] transition-transform duration-200 mt-0.5 ${
          checked ? "translate-x-5.5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

interface SettingsViewProps {
  profile: UserProfile;
  activity: UserActivityStats;
  knownCount: number;
  learningCount: number;
  lessonsCount: number;
  initialTab?: SettingsTab;
  t: UIStrings;
  onBack: () => void;
  onChangeUILocale: (locale: UILocale) => void;
  onPatchProfile?: (
    patch: Partial<
      Pick<
        UserProfile,
        | "display_name"
        | "avatar_url"
        | "ui_locale"
        | "active_target_lang"
        | "target_languages"
        | "translation_locales"
        | "auto_immerse_ui"
        | "auto_immerse_threshold"
        | "immerse_opted_out_langs"
        | "preferred_topics"
      >
    >
  ) => void;
  onChangeDailyGoal: (coins: number) => void;
  onRemoveLanguage: (code: string) => void;
  onAddLanguage?: (code: string) => void;
  adminPendingCount?: number;
}

export function SettingsView({
  profile,
  knownCount,
  learningCount,
  lessonsCount,
  initialTab = "general",
  t,
  onBack,
  onChangeUILocale,
  onPatchProfile,
  onRemoveLanguage,
  onAddLanguage,
  adminPendingCount = 0,
}: SettingsViewProps) {
  const { theme } = useUiTheme();
  const isDark = theme.isDark;
  const shellBg =
    isDark
      ? "bg-[#0B121C] border border-[#1E2E42]"
      : theme.id === "coral"
        ? "bg-[#FFF8F2] border border-orange-100/80"
        : theme.id === "indigo"
          ? "bg-[#F7F8FE] border border-indigo-100/70"
          : "bg-[#F6F7F9]";
  const CARD_CLASS = `${theme.card} rounded-2xl`;
  const divideCls = isDark
    ? "divide-[#1E2E42]"
    : theme.id === "coral"
      ? "divide-orange-100/70"
      : theme.id === "indigo"
        ? "divide-indigo-100/70"
        : "divide-slate-100";
  const borderCls = isDark
    ? "border-[#1E2E42]"
    : theme.id === "coral"
      ? "border-orange-100/80"
      : theme.id === "indigo"
        ? "border-indigo-100/80"
        : "border-slate-100";
  const selectCls = `${theme.inputBg} focus:outline-none`;
  const toggleOnCls = theme.barFill;
  const toggleOffCls = isDark ? "bg-[#223247]" : "bg-slate-200";
  const pillTrackCls = isDark
    ? "bg-[#0F1926] border border-[#223247]"
    : theme.id === "coral"
      ? "bg-orange-50/80"
      : theme.id === "indigo"
        ? "bg-indigo-50/70"
        : "bg-slate-100/80";
  const pillActiveCls = isDark
    ? "bg-[#19283B] text-[#2DD4BF] font-semibold shadow-xs"
    : `bg-white ${theme.accentText} font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)]`;
  const pillInactiveCls = isDark
    ? "text-slate-400 font-medium hover:text-slate-200"
    : "text-slate-500 font-medium hover:text-slate-800";
  const selectedCardCls = isDark
    ? "border-[#2DD4BF]/50 bg-[#132C36]/60"
    : theme.id === "coral"
      ? "border-orange-300/90 bg-[#FFF5EE]"
      : theme.id === "indigo"
        ? "border-indigo-300/90 bg-indigo-50/60"
        : "border-emerald-300/80 bg-[#F1F9F5]";
  const unselectedCardCls = isDark
    ? "border-[#223247] bg-[#0F1926]/70 hover:bg-[#192638]"
    : "border-slate-200/80 bg-white hover:bg-slate-50/70";
  const checkBadgeCls = `${theme.barFill} ${isDark ? "text-[#071A1D]" : "text-white"}`;
  const swatchSelectedCls = isDark
    ? "border-[#2DD4BF] ring-2 ring-[#2DD4BF]/30"
    : theme.id === "coral"
      ? "border-[#F96332] ring-2 ring-orange-500/25"
      : theme.id === "indigo"
        ? "border-[#5B4DF5] ring-2 ring-indigo-500/25"
        : "border-emerald-600 ring-2 ring-emerald-500/25";
  const statusBoxCls = isDark
    ? "border-[#2DD4BF]/30 bg-[#132C36]/60 text-slate-300"
    : theme.id === "coral"
      ? "border-orange-200/80 bg-[#FFF6F0] text-slate-600"
      : theme.id === "indigo"
        ? "border-indigo-200/80 bg-indigo-50/60 text-slate-600"
        : "border-emerald-200/70 bg-[#F5FBF8] text-slate-600";
  const rowHoverCls = isDark
    ? "hover:bg-[#192638]/70"
    : theme.id === "coral"
      ? "hover:bg-orange-50/40"
      : theme.id === "indigo"
        ? "hover:bg-indigo-50/40"
        : "hover:bg-slate-50/60";
  const stepperBtnCls = isDark
    ? "hover:bg-[#19283B] text-slate-300"
    : "hover:bg-white text-slate-600";
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [appearance, setAppearance] = useState<ReaderAppearance>(DEFAULT_READER_APPEARANCE);
  const [behavior, setBehavior] = useState<ReaderBehaviorPrefs>(DEFAULT_BEHAVIOR_PREFS);
  const [aiCfg, setAiCfg] = useState<CustomAiLookupConfig>(DEFAULT_CUSTOM_AI_CONFIG);
  const [editingNickname, setEditingNickname] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState(profile.display_name || "");
  const [savingNickname, setSavingNickname] = useState(false);
  const [nicknameError, setNicknameError] = useState<string | null>(null);
  const [nicknameSavedTip, setNicknameSavedTip] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);

  async function handleSaveNickname() {
    const trimmed = nicknameDraft.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
    if (trimmed.length < 2 || trimmed.length > 24) {
      setNicknameError(useZhLabels ? "昵称长度需在 2–24 个字符之间" : "Nickname must be 2–24 characters");
      return;
    }
    if (trimmed === profile.display_name) {
      setEditingNickname(false);
      setNicknameError(null);
      return;
    }
    setSavingNickname(true);
    setNicknameError(null);
    try {
      const res = await fetch("/api/profile/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ display_name: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNicknameError(data?.error || (useZhLabels ? "保存失败，请重试" : "Save failed"));
        return;
      }
      onPatchProfile?.({ display_name: data.display_name ?? trimmed });
      setEditingNickname(false);
      setNicknameSavedTip(true);
      setTimeout(() => setNicknameSavedTip(false), 2200);
    } catch {
      setNicknameError(useZhLabels ? "网络错误，请重试" : "Network error");
    } finally {
      setSavingNickname(false);
    }
  }

  async function compressAvatarToDataUrl(file: File): Promise<string> {
    const bitmapUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("invalid image"));
        el.src = bitmapUrl;
      });
      const size = 160;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas unavailable");
      const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
      const sx = Math.max(0, ((img.naturalWidth || img.width) - minSide) / 2);
      const sy = Math.max(0, ((img.naturalHeight || img.height) - minSide) / 2);
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      return canvas.toDataURL("image/jpeg", 0.85);
    } finally {
      URL.revokeObjectURL(bitmapUrl);
    }
  }

  async function handleAvatarFileSelected(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setAvatarError(useZhLabels ? "请选择图片文件" : "Please select an image file");
      return;
    }
    setSavingAvatar(true);
    setAvatarError(null);
    try {
      const dataUrl = await compressAvatarToDataUrl(file);
      const res = await fetch("/api/profile/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar_url: dataUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAvatarError(data?.error || (useZhLabels ? "头像保存失败" : "Failed to save avatar"));
        return;
      }
      onPatchProfile?.({ avatar_url: data.avatar_url ?? dataUrl });
    } catch {
      setAvatarError(useZhLabels ? "图片处理或上传失败，请换一张重试" : "Failed to process image");
    } finally {
      setSavingAvatar(false);
      if (avatarFileInputRef.current) avatarFileInputRef.current.value = "";
    }
  }

  async function handleResetAvatar() {
    setSavingAvatar(true);
    setAvatarError(null);
    try {
      const res = await fetch("/api/profile/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar_url: "" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAvatarError(data?.error || (useZhLabels ? "重置失败" : "Reset failed"));
        return;
      }
      onPatchProfile?.({ avatar_url: "" });
    } catch {
      setAvatarError(useZhLabels ? "网络错误，请重试" : "Network error");
    } finally {
      setSavingAvatar(false);
    }
  }
  const [aiSavedHint, setAiSavedHint] = useState(false);
  const [byokOpen, setByokOpen] = useState(false);
  const [topicsOpen, setTopicsOpen] = useState(true);
  const [bridgeGuideOpen, setBridgeGuideOpen] = useState(false);
  const [profTick, setProfTick] = useState(0);
  const [washLoading, setWashLoading] = useState(false);
  const [washPreview, setWashPreview] = useState<LingqWashResult | null>(null);
  const [washError, setWashError] = useState<string | null>(null);
  const washFileInputRef = useRef<HTMLInputElement>(null);

  // Personal read-only MCP token state
  const [showMcpPanel, setShowMcpPanel] = useState(false);
  const [showMcpSecret, setShowMcpSecret] = useState(false);
  const [mcpLoading, setMcpLoading] = useState(false);
  const [mcpBusy, setMcpBusy] = useState(false);
  const [mcpStatus, setMcpStatus] = useState<{
    eligible: boolean;
    isAdmin: boolean;
    hasToken: boolean;
    token: string | null;
    tokenPrefix: string | null;
    createdAt: string | null;
    lastUsedAt: string | null;
    mcpUrl: string;
  }>({
    eligible: resolveEffectivePlan(profile.plan_tier, profile.plan_expires_at, profile.role) !== "free",
    isAdmin: profile.role === "admin",
    hasToken: false,
    token: null,
    tokenPrefix: null,
    createdAt: null,
    lastUsedAt: null,
    mcpUrl: "https://lektio.top/api/mcp",
  });
  const [mcpMessage, setMcpMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [mcpCopiedKey, setMcpCopiedKey] = useState<"token" | "json" | "url" | null>(null);

  useEffect(() => {
    if (tab !== "ai") return;
    let cancelled = false;
    void (async () => {
      setMcpLoading(true);
      try {
        const res = await fetch("/api/mcp/token", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          eligible?: boolean;
          isAdmin?: boolean;
          hasToken?: boolean;
          token?: string | null;
          tokenPrefix?: string | null;
          createdAt?: string | null;
          lastUsedAt?: string | null;
          mcpUrl?: string;
        };
        if (cancelled || !data?.ok) return;
        setMcpStatus((prev) => ({
          eligible: typeof data.eligible === "boolean" ? data.eligible : prev.eligible,
          isAdmin: typeof data.isAdmin === "boolean" ? data.isAdmin : prev.isAdmin,
          hasToken: Boolean(data.hasToken),
          token: typeof data.token === "string" ? data.token : null,
          tokenPrefix: data.tokenPrefix ?? null,
          createdAt: data.createdAt ?? null,
          lastUsedAt: data.lastUsedAt ?? null,
          mcpUrl: data.mcpUrl || "https://lektio.top/api/mcp",
        }));
      } catch {
        // silent fallback
      } finally {
        if (!cancelled) setMcpLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab]);

  async function handleGenerateMcpToken() {
    if (mcpBusy) return;
    if (mcpStatus.hasToken) {
      const ok = window.confirm(
        useZhLabels
          ? "重新生成后，旧密钥会立即失效，已连接的 AI 客户端需要更新新密钥。确定继续吗？"
          : "Regenerating will immediately invalidate your old key. Connected AI clients must be updated. Continue?"
      );
      if (!ok) return;
    }
    setMcpBusy(true);
    setMcpMessage(null);
    try {
      const res = await fetch("/api/mcp/token", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        token?: string;
        tokenPrefix?: string;
        createdAt?: string;
        lastUsedAt?: string | null;
        mcpUrl?: string;
        error?: string;
      };
      if (!res.ok || !data?.ok || !data?.token) {
        setMcpMessage({
          type: "err",
          text:
            data?.error === "pro_required"
              ? useZhLabels
                ? "此功能仅限 Pro / 永久会员使用，请先升级会员。"
                : "Lektio Pro or Lifetime membership is required."
              : data?.error ||
                (useZhLabels
                  ? "生成失败，请确认已登录且数据库迁移已完成"
                  : "Failed to generate token. Ensure you are signed in and migration is applied."),
        });
        return;
      }
      setMcpStatus((prev) => ({
        ...prev,
        eligible: true,
        hasToken: true,
        token: data.token || null,
        tokenPrefix: data.tokenPrefix || null,
        createdAt: data.createdAt || null,
        lastUsedAt: data.lastUsedAt ?? null,
        mcpUrl: data.mcpUrl || "https://lektio.top/api/mcp",
      }));
      setMcpMessage({
        type: "ok",
        text: useZhLabels
          ? "专属密钥已生成，随时可在本页复制或展开查看。"
          : "Personal key generated. You can copy or reveal it here anytime.",
      });
    } catch {
      setMcpMessage({
        type: "err",
        text: useZhLabels ? "网络异常，请稍后重试" : "Network error. Please retry.",
      });
    } finally {
      setMcpBusy(false);
      setMcpLoading(false);
    }
  }

  async function handleRevokeMcpToken() {
    if (mcpBusy || !mcpStatus.hasToken) return;
    const ok = window.confirm(
      useZhLabels
        ? "确定吊销当前专属密钥吗？吊销后所有已连接的 AI 工具将立即失去只读访问权限。"
        : "Revoke your current personal key? All connected AI tools will lose read-only access immediately."
    );
    if (!ok) return;
    setMcpBusy(true);
    setMcpMessage(null);
    try {
      const res = await fetch("/api/mcp/token", { method: "DELETE" });
      if (!res.ok) {
        setMcpMessage({
          type: "err",
          text: useZhLabels ? "吊销失败，请稍后重试" : "Failed to revoke token.",
        });
        return;
      }
      setShowMcpSecret(false);
      setMcpStatus((prev) => ({
        ...prev,
        hasToken: false,
        token: null,
        tokenPrefix: null,
        createdAt: null,
        lastUsedAt: null,
      }));
      setMcpMessage({
        type: "ok",
        text: useZhLabels ? "密钥已吊销。" : "Key revoked.",
      });
    } catch {
      setMcpMessage({
        type: "err",
        text: useZhLabels ? "网络异常，请稍后重试" : "Network error. Please retry.",
      });
    } finally {
      setMcpBusy(false);
      setMcpLoading(false);
    }
  }

  async function handleCopyMcpText(kind: "token" | "json" | "url", text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setMcpCopiedKey(kind);
      window.setTimeout(() => setMcpCopiedKey(null), 1800);
    } catch {
      setMcpMessage({
        type: "err",
        text: useZhLabels ? "复制失败，请手动选中复制" : "Copy failed — please copy manually.",
      });
    }
  }

  useEffect(() => {
    return subscribeProficiencyChanges(() => setProfTick((n) => n + 1));
  }, []);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    appearance: true,
    popup: false,
    sentence: false,
    audio: true,
    complete: false,
    accumulator: false,
  });

  const activeProfState = loadProficiencyRecord(profile.id, profile.active_target_lang).state;
  const activeProfTier = ratingToScaleTier(activeProfState.readingRating);
  const { locale: effectiveLocale } = getEffectiveUILocale(
    profile,
    profile.active_target_lang,
    activeProfState.readingRating
  );
  const s = getSettingsStrings(effectiveLocale);
  const useZhLabels = effectiveLocale.startsWith("zh");
  const activeLangCfg = getLanguageConfig(profile.active_target_lang);

  async function handleLingqWashFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setWashLoading(true);
    setWashError(null);
    setWashPreview(null);
    try {
      const text = await file.text();
      let rawWords: string[] = [];
      const trimmed = text.trim();
      if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          rawWords = parsed
            .map((item) =>
              typeof item === "string"
                ? item
                : String(item?.term || item?.word || item?.normalized_term || "")
            )
            .filter(Boolean);
        } else if (Array.isArray(parsed?.words)) {
          rawWords = parsed.words.map((w: unknown) => String(w || "")).filter(Boolean);
        }
      }
      if (rawWords.length === 0) {
        rawWords = parseLingqExportText(text);
      }
      if (rawWords.length === 0) {
        setWashError(useZhLabels ? "未在文件中识别到词条。" : "No vocabulary entries found.");
        return;
      }

      const supabase = getSupabaseBrowserClient();
      const { data: sessionData } = (await supabase?.auth.getSession()) ?? {
        data: { session: null },
      };
      const token = sessionData?.session?.access_token;
      if (!token) {
        setWashError(
          useZhLabels ? "请先登录后再进行云端洗词估分。" : "Please sign in to run calibration."
        );
        return;
      }
      const res = await fetch("/api/proficiency", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "wash",
          lang: profile.active_target_lang,
          words: rawWords,
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        wash?: LingqWashResult;
        error?: string;
      };
      if (!res.ok || !payload?.ok || !payload.wash) {
        setWashError(
          useZhLabels
            ? `暂无法评估 ${activeLangCfg.nativeName} 词库，请稍后重试。`
            : `Unable to calibrate ${activeLangCfg.nativeName} vocabulary right now.`
        );
        return;
      }
      setWashPreview(payload.wash);
    } catch {
      setWashError(
        useZhLabels
          ? "文件解析失败，请确认是 LingQ 导出的 .txt / .csv / .json。"
          : "Failed to parse LingQ export file."
      );
    } finally {
      setWashLoading(false);
    }
  }

  function confirmApplyWash() {
    if (!washPreview) return;
    applyLingqWashToProficiency(profile.id, profile.active_target_lang, washPreview);
    setWashPreview(null);
    setProfTick((n) => n + 1);
  }
  const selectedTopics = getActivePreferredTopics(profile);
  const autoImmerseEnabled = profile.auto_immerse_ui ?? false;
  const rawThreshold = profile.auto_immerse_threshold ?? 1450;
  const autoImmerseThreshold = AUTO_IMMERSE_THRESHOLDS.some((x) => x.words === rawThreshold)
    ? rawThreshold
    : 1450;
  const optedOutLangs = profile.immerse_opted_out_langs ?? [];

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setAppearance(loadReaderAppearance());
      setBehavior(loadReaderBehavior());
      setAiCfg(loadCustomAiConfig());
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  function patchAiCfg(p: Partial<CustomAiLookupConfig>) {
    const next = { ...aiCfg, ...p };
    setAiCfg(next);
    saveCustomAiConfig(next);
    setAiSavedHint(true);
    setTimeout(() => setAiSavedHint(false), 1600);
  }

  function patchAppearance(p: Partial<ReaderAppearance>) {
    const next = { ...appearance, ...p };
    setAppearance(next);
    saveReaderAppearance(next);
  }

  function patchBehavior(p: Partial<ReaderBehaviorPrefs>) {
    const next = { ...behavior, ...p };
    setBehavior(next);
    saveReaderBehavior(next);
  }

  function toggleTopic(topicId: string) {
    const next = new Set(selectedTopics);
    if (next.has(topicId)) next.delete(topicId);
    else next.add(topicId);
    onPatchProfile?.({ preferred_topics: Array.from(next) });
  }

  function handleTranslationLocaleChange(langCode: string, value: string) {
    const nextMap = { ...(profile.translation_locales || {}) };
    if (!value) {
      delete nextMap[langCode];
    } else {
      nextMap[langCode] = value as UILocale;
    }
    onPatchProfile?.({ translation_locales: nextMap });
  }

  const allExpanded = openSections.appearance && openSections.audio && openSections.accumulator;
  function toggleAllSections() {
    const nextVal = !allExpanded;
    setOpenSections({
      appearance: nextVal,
      popup: nextVal,
      sentence: nextVal,
      audio: nextVal,
      complete: nextVal,
      accumulator: nextVal,
    });
  }

  const previewTheme = PAPER_THEME_META[appearance.paperTheme];
  const previewFont = getFontOption(appearance.fontId);
  const defaultUiLabel =
    UI_LOCALES.find((l) => l.code === profile.ui_locale)?.nativeLabel || profile.ui_locale;

  const appNavItems = [
    { id: "general" as const, label: s.settingsTabGeneral, icon: Settings },
    { id: "languages" as const, label: s.settingsTabLanguages, icon: Languages },
    { id: "ai" as const, label: s.settingsTabAi, icon: Sparkles },
    { id: "reader" as const, label: s.settingsTabReader, icon: BookOpen },
  ];
  const accountNavItems = [
    { id: "account" as const, label: s.settingsTabAccount, icon: User },
    ...(profile.role === "admin"
      ? [{ id: "admin" as const, label: s.settingsTabAdmin, icon: Shield }]
      : []),
  ];

  return (
    <div className={`${shellBg} -mx-3 sm:-mx-4 px-3 sm:px-6 pt-5 pb-12 rounded-3xl transition-colors`}>
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBack}
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${theme.mutedText} ${theme.hoverAccentText} transition cursor-pointer`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t.backToLibrary}
          </button>
          <h1 className={`text-[24px] font-bold ${theme.headingText} tracking-tight`}>
            {t.navSettings}
          </h1>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-7 items-start">
          {/* Left Vertical Sidebar */}
          <nav className="md:col-span-3 space-y-5">
            <div className="space-y-1">
              <div className={`px-3 pb-1 text-[11px] font-medium ${theme.mutedText}`}>
                {s.settingsAppSection}
              </div>
              {appNavItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`w-full flex items-center gap-2.5 text-left px-3.5 py-2.5 rounded-xl text-[13.5px] transition cursor-pointer ${
                      active
                        ? `${theme.navActive} font-semibold`
                        : `${theme.navInactive} font-medium`
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? theme.accentText : theme.mutedText
                      }`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className={`h-px ${isDark ? "bg-[#1E2E42]" : "bg-slate-200/70"} mx-2`} />

            <div className="space-y-1">
              <div className={`px-3 pb-1 text-[11px] font-medium ${theme.mutedText}`}>
                {s.settingsAccountSection}
              </div>
              {accountNavItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`w-full flex items-center gap-2.5 text-left px-3.5 py-2.5 rounded-xl text-[13.5px] transition cursor-pointer ${
                      active
                        ? `${theme.navActive} font-semibold`
                        : `${theme.navInactive} font-medium`
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? theme.accentText : theme.mutedText
                      }`}
                    />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.id === "admin" && adminPendingCount > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums shrink-0">
                        {adminPendingCount > 99 ? "99+" : adminPendingCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Right Pane */}
          <div className="md:col-span-9 space-y-5">
            {tab === "general" && (
              <div className="space-y-5">
                {/* Base Language & Auto-Immersion */}
                <div className={`${CARD_CLASS} p-6`}>
                  <h2 className={`text-[16px] font-semibold ${theme.headingText} tracking-tight mb-4`}>
                    {s.settingsGeneralHeading}
                  </h2>

                  <div className={`divide-y ${divideCls}`}>
                    <div className="py-4 first:pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <label className={`text-[13.5px] font-medium ${theme.bodyText}`}>
                        {s.settingsBaseUiLang}
                      </label>
                      <select
                        value={profile.ui_locale}
                        onChange={(e) => onChangeUILocale(e.target.value as UILocale)}
                        className={`h-9 px-3 rounded-xl text-[13px] font-medium cursor-pointer min-w-[200px] ${selectCls}`}
                      >
                        {UI_LOCALES.map((loc) => (
                          <option key={loc.code} value={loc.code}>
                            {loc.nativeLabel} ({loc.label})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="py-4 last:pb-1 space-y-3">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-0.5">
                          <div className={`text-[13.5px] font-medium ${theme.bodyText}`}>
                            {s.settingsAutoImmerseTitle}
                          </div>
                          <p className={`text-xs ${theme.mutedText} leading-relaxed max-w-lg`}>
                            {s.settingsAutoImmerseDesc}
                          </p>
                        </div>
                        <ToggleSwitch
                          checked={autoImmerseEnabled}
                          ariaLabel={s.settingsAutoImmerseTitle}
                          onClass={toggleOnCls}
                          offClass={toggleOffCls}
                          onChange={(checked) => {
                            onPatchProfile?.({
                              auto_immerse_ui: checked,
                              ...(checked ? { immerse_opted_out_langs: [] } : {}),
                            });
                          }}
                        />
                      </div>

                      {autoImmerseEnabled && (
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <select
                            value={autoImmerseThreshold}
                            onChange={(e) =>
                              onPatchProfile?.({
                                auto_immerse_threshold: Number(e.target.value),
                                immerse_opted_out_langs: optedOutLangs.filter(
                                  (l) => l !== profile.active_target_lang
                                ),
                              })
                            }
                            className={`h-8.5 px-3 rounded-xl text-xs font-medium cursor-pointer ${selectCls}`}
                          >
                            {AUTO_IMMERSE_THRESHOLDS.map((item) => (
                              <option key={item.words} value={item.words}>
                                {useZhLabels ? item.labelZh : item.label}
                              </option>
                            ))}
                          </select>

                          {optedOutLangs.length > 0 && (
                            <button
                              type="button"
                              onClick={() => onPatchProfile?.({ immerse_opted_out_langs: [] })}
                              className={`text-xs font-medium ${theme.accentText} hover:opacity-80 cursor-pointer`}
                            >
                              {s.settingsResetOptedOut(optedOutLangs.length)}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Preferred Topics — Airy Selectable Pill Tags */}
                <div className={`${CARD_CLASS} p-6 space-y-4`}>
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setTopicsOpen((v) => !v)}
                      className={`inline-flex items-center gap-2 text-[16px] font-semibold ${theme.headingText} tracking-tight cursor-pointer`}
                    >
                      <span>{s.settingsPreferredTopics}</span>
                      <span className={`text-xs font-normal ${theme.mutedText} tabular-nums`}>
                        {selectedTopics.size} / {PREFERRED_TOPICS.length}
                      </span>
                      {topicsOpen ? (
                        <ChevronUp className={`w-4 h-4 ${theme.mutedText}`} />
                      ) : (
                        <ChevronDown className={`w-4 h-4 ${theme.mutedText}`} />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onPatchProfile?.({
                          preferred_topics:
                            selectedTopics.size === PREFERRED_TOPICS.length
                              ? []
                              : DEFAULT_PREFERRED_TOPICS,
                        })
                      }
                      className={`text-xs font-semibold ${theme.accentText} hover:opacity-80 cursor-pointer`}
                    >
                      {selectedTopics.size === PREFERRED_TOPICS.length
                        ? s.settingsClearAll
                        : s.settingsSelectAll}
                    </button>
                  </div>

                  {topicsOpen && (
                    <div className={`flex flex-wrap gap-2 pt-3 border-t ${borderCls}`}>
                      {PREFERRED_TOPICS.map((topic) => {
                        const checked = selectedTopics.has(topic.id);
                        return (
                          <button
                            key={topic.id}
                            type="button"
                            onClick={() => toggleTopic(topic.id)}
                            className={`px-3.5 py-1.5 rounded-full text-[13px] transition cursor-pointer select-none ${
                              checked
                                ? `${theme.navActive} font-medium`
                                : isDark
                                  ? "bg-[#192638] text-slate-300 hover:bg-[#1E3046]"
                                  : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/60"
                            }`}
                          >
                            {useZhLabels ? topic.labelZh : topic.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === "languages" && (
              <div className={`${CARD_CLASS} p-6 space-y-6`}>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className={`text-[16px] font-semibold ${theme.headingText} tracking-tight`}>
                      {s.settingsLanguagesHeading}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setBridgeGuideOpen(true)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${theme.mutedText} ${theme.hoverAccentText} ${rowHoverCls} transition cursor-pointer`}
                    >
                      <Info className="w-3 h-3" />
                      <span>{useZhLabels ? "智能桥接规则" : "How auto-bridge works"}</span>
                    </button>
                  </div>
                  <p className={`text-xs ${theme.mutedText} mt-1 leading-relaxed`}>
                    {useZhLabels
                      ? "添加新语言时默认开启「智能推荐」：结合你各门语言的能力分与语系亲缘自动匹配最佳翻译语言，并随你的进步自动升级；也可随时手动锁定。"
                      : "Newly added languages default to Smart Auto: we match the best translation language from your B2+ ratings and language family, auto-updating as you progress."}
                  </p>
                </div>

                <div className={`divide-y ${divideCls}`} data-prof-tick={profTick}>
                  {profile.target_languages.map((code) => {
                    const cfg = getLanguageConfig(code);
                    const customTransLocale = profile.translation_locales?.[code] || "";
                    const rec = recommendTranslationLocale(profile, code);
                    const isAuto = !customTransLocale;
                    const differsFromRec = Boolean(customTransLocale && customTransLocale !== rec.locale);
                    return (
                      <div
                        key={code}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="mt-0.5 shrink-0">
                            <CountryFlag langCode={code} size={24} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`text-[14px] font-medium ${theme.headingText}`}>
                                {cfg.nativeName}
                              </span>
                              <span className={`text-[11px] ${theme.mutedText}`}>{cfg.name}</span>
                            </div>
                            <div className={`mt-0.5 flex items-center gap-1.5 flex-wrap text-[11px] ${theme.mutedText}`}>
                              <Sparkles className={`w-3 h-3 ${theme.accentText} shrink-0`} />
                              <span>
                                {isAuto
                                  ? useZhLabels
                                    ? `智能推荐：${rec.localeLabel}（${rec.reasonZh}）`
                                    : `Smart Auto: ${rec.localeLabel} (${rec.reasonEn})`
                                  : differsFromRec
                                    ? useZhLabels
                                      ? `推荐 ${rec.localeLabel}（${rec.reasonZh}）`
                                      : `Suggested: ${rec.localeLabel} (${rec.reasonEn})`
                                    : useZhLabels
                                      ? `已手动锁定 · 与当前推荐一致（${rec.reasonZh}）`
                                      : `Manually pinned · matches recommendation`}
                              </span>
                              {!isAuto && (
                                <button
                                  type="button"
                                  onClick={() => handleTranslationLocaleChange(code, "")}
                                  className={`${theme.accentText} hover:underline font-medium cursor-pointer`}
                                >
                                  {useZhLabels ? "切回智能推荐" : "Use Smart Auto"}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
                          <span className={`text-[11.5px] ${theme.mutedText}`}>
                            {s.settingsTranslateTo}
                          </span>
                          <select
                            value={customTransLocale}
                            onChange={(e) => handleTranslationLocaleChange(code, e.target.value)}
                            className={`h-8.5 px-2.5 rounded-xl text-xs font-medium cursor-pointer ${selectCls}`}
                          >
                            <option value="">
                              {useZhLabels
                                ? `✨ 智能推荐 (${rec.localeLabel})`
                                : `✨ Smart Auto (${rec.localeLabel})`}
                            </option>
                            {UI_LOCALES.map((loc) => (
                              <option key={loc.code} value={loc.code}>
                                {loc.nativeLabel}
                              </option>
                            ))}
                          </select>

                          {profile.target_languages.length > 1 && (
                            <button
                              type="button"
                              onClick={() => onRemoveLanguage(code)}
                              title={t.delete}
                              aria-label={t.delete}
                              className={`w-8 h-8 rounded-lg inline-flex items-center justify-center ${theme.mutedText} hover:text-red-500 ${isDark ? "hover:bg-red-950/50" : "hover:bg-red-50"} cursor-pointer transition`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {bridgeGuideOpen && (
                  <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
                    onClick={() => setBridgeGuideOpen(false)}
                    role="dialog"
                    aria-modal="true"
                    aria-label={useZhLabels ? "智能翻译桥接规则与示例" : "Smart Bridge Language Rules"}
                  >
                    <div
                      className={`w-full max-w-xl max-h-[85vh] rounded-2xl ${theme.popover} flex flex-col overflow-hidden`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className={`px-5 py-4 border-b ${borderCls} flex items-center justify-between gap-3`}>
                        <div>
                          <h3 className={`text-base font-bold ${theme.headingText}`}>
                            {useZhLabels ? "智能翻译语言是怎么推荐与调整的？" : "How Smart Translation Bridging Works"}
                          </h3>
                          <p className={`text-xs ${theme.mutedText} mt-0.5`}>
                            {useZhLabels
                              ? `结合「语系亲缘」与「${BRIDGE_PROFICIENCY_THRESHOLD} 分（B2）能力阈值」自动决策`
                              : `Combines language family proximity with a ${BRIDGE_PROFICIENCY_THRESHOLD} (B2) proficiency threshold`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setBridgeGuideOpen(false)}
                          aria-label={useZhLabels ? "关闭" : "Close"}
                          className={`w-8 h-8 rounded-full ${isDark ? "bg-[#192638] hover:bg-[#1E3046] text-slate-300" : "bg-slate-100 hover:bg-slate-200 text-slate-500"} flex items-center justify-center cursor-pointer transition`}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className={`flex-1 overflow-y-auto p-5 space-y-4 text-xs leading-relaxed ${theme.bodyText}`}>
                        <div className="space-y-1.5">
                          <h4 className={`text-sm font-bold ${theme.headingText}`}>
                            {useZhLabels ? "1. 什么时候用母语？" : "1. When do we use your native language?"}
                          </h4>
                          <p>
                            {useZhLabels
                              ? `当你还没有一门达到 B2（≥ ${BRIDGE_PROFICIENCY_THRESHOLD} 分）的亲缘外语时，系统默认用你的母语（界面语言）释义，避免出现「用半生不熟的外语去解释另一门新语言」的认知阻力。此外，中文母语者学习日语、韩语时，因汉字词与东亚语序天然互通，也会优先推荐直接用中文。`
                              : `When no closely related language has reached B2 (${BRIDGE_PROFICIENCY_THRESHOLD}+), we default to your native language so you never decode new words through an unfamiliar one. Chinese natives learning Japanese or Korean also stay on Chinese directly due to shared Hanzi roots.`}
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <h4 className={`text-sm font-bold ${theme.headingText}`}>
                            {useZhLabels ? "2. 什么时候自动桥接外语（Laddering）？会用生词解释生词吗？" : "2. When do we auto-bridge, and will it use obscure words?"}
                          </h4>
                          <p>
                            {useZhLabels
                              ? `当你已有一门同语系或高同源度的外语达到 B2（≥ ${BRIDGE_PROFICIENCY_THRESHOLD} 分）时，你在该语言中通常已能直觉理解 4,000–6,000 个高频日常词，系统会推荐用它做桥接——同源词一目了然、语法对应更贴切，还能顺带巩固 B2 外语。`
                              : `Once a same-family or high-cognate language reaches B2 (${BRIDGE_PROFICIENCY_THRESHOLD}+), your core 4,000–6,000 everyday words are automatic—making it an ideal bridge for tighter cognates while reinforcing your B2 language.`}
                          </p>
                          <p className={theme.mutedText}>
                            {useZhLabels
                              ? "但达到 B2 也绝不意味着「用生词解释生词」：查词引擎受浅显高频词护栏约束，只用 A1–B1 级高频熟词做外语桥接；如果目标词对应的是生僻动植物或专业冷门词（例如西语 ornitorrinco 对应的英文 platypus），会自动改用浅显白话描述或回退母语，避免把你卡在桥接词上。"
                              : "Reaching B2 never means explaining unknown words with rare ones: our lookup guard restricts bridge glosses to everyday A1–B1 vocabulary, and automatically simplifies or falls back when the direct equivalent is rare or specialized."}
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <h4 className={`text-sm font-bold ${theme.headingText}`}>
                            {useZhLabels ? "3. 随你的进步自动调整" : "3. Automatic updates as you progress"}
                          </h4>
                          <p>
                            {useZhLabels
                              ? "添加新语言时默认处于「✨ 智能推荐」模式：现在还没到 B2 就先用母语；等你以后某门亲缘外语跨过 1500 分（B2），系统会自动切换为更高效的桥接语言。如果你在下拉框里手动选定了某个语言，系统会尊重你的锁定，不会强行覆盖，随时可一键切回「智能推荐」。"
                              : "Newly added languages start in Smart Auto: they begin with your native language and automatically upgrade once a related language crosses 1500 (B2). Manual picks are always respected until you switch back to Smart Auto."}
                          </p>
                        </div>

                        <div className={`rounded-xl border p-3.5 space-y-2 ${statusBoxCls}`}>
                          <h4 className={`text-xs font-bold ${theme.accentText}`}>
                            {useZhLabels ? "举几个具体例子" : "Concrete Examples"}
                          </h4>
                          <ul className={`space-y-1.5 list-disc pl-4 ${theme.bodyText}`}>
                            <li>
                              {useZhLabels
                                ? "母语中文、英语 1491（B1）：新加西班牙语时先自动用「简体中文」；等你英语跨过 1500（B2）后，西语与德语会自动升级为「English」桥接。"
                                : "Chinese native with English at 1491 (B1): Spanish starts on Chinese, then automatically upgrades to English once English crosses 1500 (B2)."}
                            </li>
                            <li>
                              {useZhLabels
                                ? "如果以后意大利语也升到了 1520（B2）：学西班牙语会进一步优先推荐「Italiano」（同属罗曼语族，同源度比英语更高）。"
                                : "If Italian later reaches 1520 (B2): Spanish prioritizes Italian (same Romance family, even closer cognates than English)."}
                            </li>
                            <li>
                              {useZhLabels
                                ? "学习日语 / 韩语：即便英语已达 B2，中文母语者仍优先推荐「简体中文」，汉字直觉比绕道英语更直接。"
                                : "Learning Japanese or Korean: even with B2 English, Chinese natives stay on Chinese for direct Hanzi transfer."}
                            </li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {onAddLanguage && (
                  <div className={`pt-5 border-t ${borderCls} space-y-3`}>
                    <div className={`text-xs font-semibold ${theme.headingText}`}>{t.addLanguage}</div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {TARGET_LANGUAGES.filter(
                        (l) => !profile.target_languages.includes(l.code)
                      ).map((lang) => (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => onAddLanguage(lang.code)}
                          className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl ${theme.subCard} text-left transition cursor-pointer`}
                        >
                          <CountryFlag langCode={lang.code} size={20} />
                          <div className="min-w-0">
                            <div className={`text-[13px] font-medium ${theme.headingText} truncate`}>
                              {lang.nativeName}
                            </div>
                            <div className={`text-[10.5px] ${theme.mutedText} truncate`}>{lang.name}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === "reader" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between px-1">
                  <h2 className={`text-[16px] font-semibold ${theme.headingText} tracking-tight`}>
                    {s.settingsReaderHeading}
                  </h2>
                  <button
                    type="button"
                    onClick={toggleAllSections}
                    className={`text-xs font-medium ${theme.accentText} hover:opacity-80 cursor-pointer`}
                  >
                    {allExpanded ? s.settingsCollapseAll : s.settingsExpandAll}
                  </button>
                </div>

                {/* Accordion 1: Text & Appearance */}
                <div className={`${CARD_CLASS} overflow-hidden`}>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenSections((prev) => ({ ...prev, appearance: !prev.appearance }))
                    }
                    className={`w-full px-6 py-4 flex items-center justify-between text-[14px] font-semibold ${theme.headingText} ${rowHoverCls} transition cursor-pointer`}
                  >
                    <span>{s.settingsTextAndAppearance}</span>
                    {openSections.appearance ? (
                      <ChevronUp className={`w-4 h-4 ${theme.mutedText}`} />
                    ) : (
                      <ChevronDown className={`w-4 h-4 ${theme.mutedText}`} />
                    )}
                  </button>

                  {openSections.appearance && (
                    <div className={`px-6 pb-6 border-t ${borderCls} pt-5 space-y-5`}>
                      <div
                        data-highlight={appearance.highlightColor}
                        data-dark-paper={previewTheme.isDark ? "true" : "false"}
                        data-show-blue="false"
                        data-show-lingq={appearance.showLingqHighlight ? "true" : "false"}
                        style={{
                          fontSize: appearance.fontSize,
                          lineHeight: appearance.lineHeight,
                          wordSpacing: `${appearance.wordSpacing}px`,
                          letterSpacing: `${appearance.letterSpacing}px`,
                          fontFamily: previewFont.fontFamily,
                          fontWeight: previewFont.fontWeight ?? 400,
                        }}
                        className={`rounded-xl border ${borderCls} p-5 ${previewTheme.bg} ${previewTheme.text}`}
                      >
                        Every morning I read a{" "}
                        <span className="ling-word ling-status-0">compelling</span> story and listen
                        to <span className="ling-word ling-status-1">constable</span> dialogues while
                        marking <span className="ling-word ling-status-3">familiar</span> phrases
                        with <span className="ling-word ling-status-4">natural</span> rhythm.
                      </div>

                      <div className={`divide-y ${divideCls}`}>
                        <div className="py-3.5 flex items-center justify-between gap-3">
                          <span className={`text-[13px] font-medium ${theme.bodyText}`}>
                            {s.settingsBgColor}
                          </span>
                          <div className="flex items-center gap-2.5">
                            {(["book", "stone", "sage", "dark"] as PaperTheme[]).map((themeId) => {
                              const meta = PAPER_THEME_META[themeId];
                              const selected = appearance.paperTheme === themeId;
                              return (
                                <button
                                  key={themeId}
                                  type="button"
                                  onClick={() => patchAppearance({ paperTheme: themeId })}
                                  className={`w-8 h-8 rounded-full ${meta.swatch} border flex items-center justify-center transition cursor-pointer ${
                                    selected
                                      ? swatchSelectedCls
                                      : isDark
                                        ? "border-slate-600 hover:border-slate-400"
                                        : "border-slate-200 hover:border-slate-300"
                                  }`}
                                >
                                  {selected ? (
                                    <Check
                                      className={`w-3.5 h-3.5 ${
                                        meta.isDark ? "text-[#E2DDD3]" : theme.accentText
                                      }`}
                                    />
                                  ) : null}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="py-3.5 flex items-center justify-between gap-3">
                          <span className={`text-[13px] font-medium ${theme.bodyText}`}>
                            {s.settingsFontStyle}
                          </span>
                          <select
                            value={appearance.fontId}
                            onChange={(e) => patchAppearance({ fontId: e.target.value })}
                            className={`h-9 px-3 rounded-xl text-xs font-medium cursor-pointer ${selectCls}`}
                          >
                            {READER_FONT_OPTIONS.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="py-3.5 flex items-center justify-between gap-3">
                          <span className={`text-[13px] font-medium ${theme.bodyText}`}>
                            {s.settingsTextSize}
                          </span>
                          <div className={`flex items-center gap-1.5 ${pillTrackCls} p-0.5 rounded-lg`}>
                            <button
                              type="button"
                              onClick={() =>
                                patchAppearance({ fontSize: Math.max(15, appearance.fontSize - 1) })
                              }
                              className={`w-7 h-7 rounded-md ${stepperBtnCls} font-medium text-sm cursor-pointer transition`}
                            >
                              -
                            </button>
                            <span className={`text-xs font-medium ${theme.headingText} tabular-nums w-11 text-center`}>
                              {appearance.fontSize}px
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                patchAppearance({ fontSize: Math.min(32, appearance.fontSize + 1) })
                              }
                              className={`w-7 h-7 rounded-md ${stepperBtnCls} font-medium text-sm cursor-pointer transition`}
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="py-3.5 flex items-center justify-between gap-3">
                          <span className={`text-[13px] font-medium ${theme.bodyText}`}>
                            {s.settingsLineSpacing}
                          </span>
                          <div className={`flex items-center gap-1.5 ${pillTrackCls} p-0.5 rounded-lg`}>
                            <button
                              type="button"
                              onClick={() =>
                                patchAppearance({
                                  lineHeight: Math.max(
                                    1.4,
                                    Number((appearance.lineHeight - 0.1).toFixed(2))
                                  ),
                                })
                              }
                              className={`w-7 h-7 rounded-md ${stepperBtnCls} font-medium text-sm cursor-pointer transition`}
                            >
                              -
                            </button>
                            <span className={`text-xs font-medium ${theme.headingText} tabular-nums w-11 text-center`}>
                              {appearance.lineHeight.toFixed(1)}×
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                patchAppearance({
                                  lineHeight: Math.min(
                                    2.8,
                                    Number((appearance.lineHeight + 0.1).toFixed(2))
                                  ),
                                })
                              }
                              className={`w-7 h-7 rounded-md ${stepperBtnCls} font-medium text-sm cursor-pointer transition`}
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="py-3.5 pb-0 flex items-center justify-between gap-3">
                          <span className={`text-[13px] font-medium ${theme.bodyText}`}>
                            {s.settingsHighlightColor}
                          </span>
                          <div className={`flex items-center gap-0.5 p-0.5 rounded-xl ${pillTrackCls} text-xs`}>
                            {(["yellow", "green"] as const).map((c) => {
                              const active = appearance.highlightColor === c;
                              return (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() => patchAppearance({ highlightColor: c })}
                                  className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer ${
                                    active ? pillActiveCls : pillInactiveCls
                                  }`}
                                >
                                  {c === "yellow"
                                    ? s.settingsHighlightYellow
                                    : s.settingsHighlightGreen}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Accordion 2: Audio & Interaction */}
                <div className={`${CARD_CLASS} overflow-hidden`}>
                  <button
                    type="button"
                    onClick={() => setOpenSections((prev) => ({ ...prev, audio: !prev.audio }))}
                    className={`w-full px-6 py-4 flex items-center justify-between text-[14px] font-semibold ${theme.headingText} ${rowHoverCls} transition cursor-pointer`}
                  >
                    <span>{s.settingsAudioSentenceMode}</span>
                    {openSections.audio ? (
                      <ChevronUp className={`w-4 h-4 ${theme.mutedText}`} />
                    ) : (
                      <ChevronDown className={`w-4 h-4 ${theme.mutedText}`} />
                    )}
                  </button>
                  {openSections.audio && (
                    <div className={`px-6 pb-5 border-t ${borderCls} divide-y ${divideCls} text-[13.5px] ${theme.bodyText}`}>
                      {(
                        [
                          { key: "autoPlayWordOnClick", label: s.settingsAutoPlayWord },
                          { key: "pauseAudioOnWordClick", label: s.settingsPauseOnWordClick },
                          { key: "autoAdvance", label: s.settingsAutoAdvance },
                          { key: "showTranslationByDefault", label: s.settingsShowTransDefault },
                        ] as const
                      ).map((row) => (
                        <div
                          key={row.key}
                          className="py-3.5 last:pb-0 flex items-center justify-between gap-4"
                        >
                          <span>{row.label}</span>
                          <ToggleSwitch
                            checked={behavior[row.key]}
                            ariaLabel={row.label}
                            onClass={toggleOnCls}
                            offClass={toggleOffCls}
                            onChange={(checked) => patchBehavior({ [row.key]: checked })}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

              </div>
            )}

            {tab === "review" && (
              <div className={`${CARD_CLASS} p-6 space-y-4`}>
                <h2 className={`text-[16px] font-semibold ${theme.headingText} tracking-tight`}>
                  {s.settingsReviewHeading}
                </h2>
                <div className={`flex items-center justify-between py-2 border-t ${borderCls} pt-4`}>
                  <span className={`text-[13.5px] font-medium ${theme.bodyText}`}>
                    {s.settingsCardsPerSession}
                  </span>
                  <select
                    value={behavior.cardsPerSession}
                    onChange={(e) => patchBehavior({ cardsPerSession: Number(e.target.value) })}
                    className={`h-9 px-3 rounded-xl text-xs font-medium cursor-pointer ${selectCls}`}
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>
                </div>
              </div>
            )}

            {tab === "ai" && (() => {
              const hasByokKey = Boolean(aiCfg.apiKey.trim());
              const isPaidMember = isEffectivePaidPlan(
                profile.plan_tier,
                profile.plan_expires_at,
                profile.role
              );
              const showByokForm = byokOpen;
              const lookupMode: "free" | "auto" =
                aiCfg.lookupMode === "dictionary"
                  ? "free"
                  : aiCfg.lookupMode === "ai" || (aiCfg.enabled && aiCfg.autoLookupNewWord)
                    ? "auto"
                    : "free";
              return (
                <div className={`${CARD_CLASS} p-6 space-y-5`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h2 className={`text-[16px] font-semibold ${theme.headingText} tracking-tight`}>
                          {useZhLabels ? "查词引擎与偏好" : "Lookup Engine & Preferences"}
                        </h2>
                        {aiSavedHint && (
                          <span className={`px-2 py-0.5 rounded-full ${theme.knownBadge} text-[11px] font-medium shrink-0`}>
                            {s.settingsSavedHint}
                          </span>
                        )}
                      </div>
                      <p className={`text-xs ${theme.mutedText} mt-1 leading-relaxed`}>
                        {useZhLabels
                          ? "所有登录用户默认可用云端语境查词与免费多词典；如需无限额使用，可在下方高级选项中填入自己的 API Key（仅存本机浏览器，他人不可见）。"
                          : "Signed-in accounts use cloud contextual lookup and free dictionaries by default. Add your own API key below for unlimited personal lookups (stored locally in your browser only)."}
                      </p>
                    </div>
                  </div>

                  {/* Current Cloud Engine Status */}
                  <div className={`rounded-xl border px-4 py-3 text-xs leading-relaxed ${statusBoxCls}`}>
                    <div className={`font-semibold ${theme.accentText}`}>
                      {hasByokKey && aiCfg.enabled
                        ? useZhLabels
                          ? `当前引擎：我的自带 Key（${aiCfg.provider === "gemini" ? "Gemini" : aiCfg.provider === "deepseek" ? "DeepSeek" : aiCfg.provider === "openai" ? "OpenAI" : "自定义"}）`
                          : `Active engine: Your own API key (${aiCfg.provider})`
                        : useZhLabels
                          ? "当前引擎：Lektio 云端语境引擎（托管，无需配置）"
                          : "Active engine: Lektio Cloud Contextual Engine (Managed)"}
                    </div>
                    <p className={`mt-1 text-[11.5px] ${theme.mutedText}`}>
                      {hasByokKey && aiCfg.enabled
                        ? useZhLabels
                          ? "已启用你的 API Key，同时默认套用 Lektio 自研的语境词义总结提示词（含核心画面与多义延伸），服务端持续托管调优，无需自己写 Prompt。"
                          : "Using your own API key with Lektio's built-in contextual word-summary prompt (core imagery & extensions) automatically included and tuned on the server."
                        : isPaidMember
                          ? useZhLabels
                            ? "当前账号已解锁无限次语境查词与核心义延伸解析，默认使用 Lektio 自研的语境词义总结提示词，服务端托管无需手动维护。"
                            : "Your account includes unlimited contextual lookups powered by Lektio's built-in contextual word-summary prompt, managed on the server."
                          : useZhLabels
                            ? "免费登录用户每日提供 10 次云端语境查词（缓存命中不扣次），超出后自动切换为免费多词典；自带 API Key 同样可用 Lektio 自研的语境词义总结提示词。"
                            : "Free signed-in accounts get 10 cloud contextual lookups/day (cache hits are free). Bring your own key to keep using Lektio's built-in word-summary prompt with no daily cap."}
                    </p>
                  </div>

                  {/* Single Unified Lookup Mode Selector (replaces 2 duplicate toggles) */}
                  <div className="space-y-2">
                    <label className={`block text-xs font-medium ${theme.mutedText}`}>
                      {useZhLabels ? "新词查词策略" : "New Word Lookup Strategy"}
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => patchAiCfg({ lookupMode: "dictionary", enabled: false, autoLookupNewWord: false })}
                        className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
                          lookupMode === "free" ? selectedCardCls : unselectedCardCls
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-[13px] font-semibold ${theme.headingText}`}>
                            {useZhLabels ? "免费词典优先（省额度）" : "Free Dictionary First"}
                          </span>
                          {lookupMode === "free" && (
                            <span className={`w-4 h-4 rounded-full ${checkBadgeCls} inline-flex items-center justify-center shrink-0`}>
                              <Check className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>
                        <div className={`text-[11.5px] ${theme.mutedText} mt-1`}>
                          {useZhLabels
                            ? "点新词秒出免费词典释义，需要深度语境解析时再点 ✨ AI。"
                            : "Instant free dictionary meanings; tap ✨ AI on demand for deep context."}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => patchAiCfg({ lookupMode: "ai", enabled: true, autoLookupNewWord: true })}
                        className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
                          lookupMode === "auto" ? selectedCardCls : unselectedCardCls
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-[13px] font-semibold ${theme.headingText}`}>
                            {useZhLabels ? "新词自动语境解析" : "Auto Contextual AI"}
                          </span>
                          {lookupMode === "auto" && (
                            <span className={`w-4 h-4 rounded-full ${checkBadgeCls} inline-flex items-center justify-center shrink-0`}>
                              <Check className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>
                        <div className={`text-[11.5px] ${theme.mutedText} mt-1`}>
                          {useZhLabels
                            ? "点击无释义新词时自动调用 AI（优先用你的 Key，未填则走云端额度）。"
                            : "Automatically calls AI for new words (uses your Key first, then cloud quota)."}
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Collapsible Advanced BYOK Section */}
                  <div className={`pt-4 border-t ${borderCls} space-y-4`}>
                    <button
                      type="button"
                      onClick={() => setByokOpen((v) => !v)}
                      className="w-full flex items-center justify-between gap-3 text-left cursor-pointer group"
                    >
                      <div>
                        <div className={`text-[13.5px] font-semibold ${theme.headingText} ${theme.hoverAccentText} transition`}>
                          {useZhLabels ? "高级：自带 API Key（仅存本机）" : "Advanced: Bring Your Own API Key (Local Only)"}
                        </div>
                        <div className={`text-[11.5px] ${theme.mutedText} mt-0.5`}>
                          {hasByokKey
                            ? useZhLabels
                              ? "当前浏览器已保存个人 Key，默认套用 Lektio 自研词义总结提示词，不会上传至他人账号。"
                              : "Personal key saved locally; uses Lektio's built-in word-summary prompt automatically."
                            : useZhLabels
                              ? "可选填入 Gemini / DeepSeek / OpenAI 兼容 Key，不占云端额度，同样自动套用 Lektio 自研词义总结提示词。"
                              : "Optional Gemini / DeepSeek / OpenAI-compatible key — no daily cap, and still powered by Lektio's built-in word-summary prompt."}
                        </div>
                      </div>
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg ${theme.secondaryBtn} text-xs font-medium shrink-0 transition`}>
                        {showByokForm ? (useZhLabels ? "收起" : "Hide") : (useZhLabels ? "展开配置" : "Configure")}
                        {showByokForm ? (
                          <ChevronUp className={`w-3.5 h-3.5 ${theme.mutedText}`} />
                        ) : (
                          <ChevronDown className={`w-3.5 h-3.5 ${theme.mutedText}`} />
                        )}
                      </span>
                    </button>

                    {showByokForm && (
                      <div className="space-y-4 pt-1">
                        {/* Provider Presets */}
                        <div className="space-y-2">
                          <label className={`block text-xs font-medium ${theme.mutedText}`}>
                            {s.settingsProviderPreset}
                          </label>
                          <div className={`grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl ${pillTrackCls}`}>
                            {(["gemini", "deepseek", "openai", "custom"] as CustomAiProvider[]).map(
                              (prov) => {
                                const active = aiCfg.provider === prov;
                                return (
                                  <button
                                    key={prov}
                                    type="button"
                                    onClick={() => {
                                      const preset = AI_PROVIDER_PRESETS[prov];
                                      patchAiCfg({
                                        provider: prov,
                                        baseUrl: preset.baseUrl || aiCfg.baseUrl,
                                        model: preset.defaultModel || aiCfg.model,
                                        enabled: true,
                                      });
                                    }}
                                    className={`px-3 py-2 rounded-lg text-xs transition cursor-pointer ${
                                      active ? pillActiveCls : pillInactiveCls
                                    }`}
                                  >
                                    {prov === "gemini"
                                      ? "Gemini"
                                      : prov === "deepseek"
                                        ? "DeepSeek"
                                        : prov === "openai"
                                          ? "OpenAI"
                                          : s.settingsProviderCustom}
                                  </button>
                                );
                              }
                            )}
                          </div>
                          <p className={`text-[11px] ${theme.mutedText}`}>
                            {useZhLabels
                              ? AI_PROVIDER_PRESETS[aiCfg.provider].hintZh
                              : AI_PROVIDER_PRESETS[aiCfg.provider].hintEn}
                          </p>
                        </div>

                        {/* Endpoint / Key / Model */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className={`block text-xs font-medium ${theme.mutedText} mb-1.5`}>
                              API Key
                            </label>
                            <input
                              type="password"
                              value={aiCfg.apiKey}
                              onChange={(e) =>
                                patchAiCfg({
                                  apiKey: e.target.value,
                                  enabled: Boolean(e.target.value.trim()) || aiCfg.enabled,
                                })
                              }
                              placeholder="sk-... / AIza..."
                              className={`w-full h-9.5 px-3 rounded-xl text-xs font-mono ${selectCls}`}
                            />
                          </div>
                          <div>
                            <label className={`block text-xs font-medium ${theme.mutedText} mb-1.5`}>
                              Base URL
                            </label>
                            <input
                              type="url"
                              value={aiCfg.baseUrl}
                              onChange={(e) => patchAiCfg({ baseUrl: e.target.value })}
                              placeholder="https://generativelanguage.googleapis.com/v1beta/openai"
                              className={`w-full h-9.5 px-3 rounded-xl text-xs font-mono ${selectCls}`}
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className={`block text-xs font-medium ${theme.mutedText} mb-1.5`}>
                              {s.settingsModelLabel}
                            </label>
                            {AI_MODEL_OPTIONS[aiCfg.provider].length > 0 ? (
                              <div className="space-y-1.5">
                                <select
                                  value={
                                    AI_MODEL_OPTIONS[aiCfg.provider].some((m) => m.id === aiCfg.model)
                                      ? aiCfg.model
                                      : "__custom__"
                                  }
                                  onChange={(e) => {
                                    if (e.target.value !== "__custom__") {
                                      patchAiCfg({ model: e.target.value });
                                    }
                                  }}
                                  className={`w-full sm:max-w-sm h-9.5 px-3 rounded-xl text-xs font-medium cursor-pointer ${selectCls}`}
                                >
                                  {AI_MODEL_OPTIONS[aiCfg.provider].map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {`${m.label}  ${m.stars}${m.recommended ? s.settingsRecommendedTag : ""}`}
                                    </option>
                                  ))}
                                  <option value="__custom__">{s.settingsCustomModelOption}</option>
                                </select>
                                {!AI_MODEL_OPTIONS[aiCfg.provider].some((m) => m.id === aiCfg.model) && (
                                  <input
                                    type="text"
                                    value={aiCfg.model}
                                    onChange={(e) => patchAiCfg({ model: e.target.value })}
                                    placeholder="model-id"
                                    className={`w-full sm:max-w-sm h-9 px-3 rounded-xl text-xs font-mono ${selectCls}`}
                                  />
                                )}
                                {(() => {
                                  const sel = AI_MODEL_OPTIONS[aiCfg.provider].find(
                                    (m) => m.id === aiCfg.model
                                  );
                                  return sel ? (
                                    <p className={`text-[11px] ${theme.accentText} opacity-85`}>
                                      {sel.stars} {useZhLabels ? sel.noteZh : sel.noteEn}
                                    </p>
                                  ) : null;
                                })()}
                              </div>
                            ) : (
                              <input
                                type="text"
                                value={aiCfg.model}
                                onChange={(e) => patchAiCfg({ model: e.target.value })}
                                placeholder="deepseek-flash / gemini-3.1-flash-lite"
                                className={`w-full sm:max-w-sm h-9.5 px-3 rounded-xl text-xs font-mono ${selectCls}`}
                              />
                            )}
                          </div>
                        </div>

                        {/* Optional Prompt Override */}
                        <div className={`space-y-2.5 pt-2 border-t ${borderCls}`}>
                          <label className={`block text-xs font-medium ${theme.mutedText}`}>
                            {useZhLabels ? "自定义提示词（可选覆盖）" : "Custom Prompt Override (Optional)"}
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {(["core_framework", "custom"] as PromptPresetId[]).map((pid) => {
                              const meta = pid === "custom" ? null : PROMPT_PRESETS[pid];
                              const active = aiCfg.presetId === pid;
                              return (
                                <button
                                  key={pid}
                                  type="button"
                                  onClick={() =>
                                    patchAiCfg({
                                      presetId: pid,
                                      customPrompt: pid === "custom" ? aiCfg.customPrompt : "",
                                    })
                                  }
                                  className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
                                    active ? selectedCardCls : unselectedCardCls
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className={`text-[13px] font-semibold ${theme.headingText}`}>
                                      {meta
                                        ? useZhLabels
                                          ? meta.labelZh
                                          : meta.labelEn
                                        : s.settingsCustomPromptTitle}
                                    </span>
                                    {active && (
                                      <span className={`w-4 h-4 rounded-full ${checkBadgeCls} inline-flex items-center justify-center shrink-0`}>
                                        <Check className="w-2.5 h-2.5" />
                                      </span>
                                    )}
                                  </div>
                                  <div className={`text-[11.5px] ${theme.mutedText} mt-1 line-clamp-2`}>
                                    {meta
                                      ? useZhLabels
                                        ? meta.descZh
                                        : meta.descEn
                                      : s.settingsCustomPromptDesc}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                          {aiCfg.presetId === "custom" && (
                            <textarea
                              rows={6}
                              value={aiCfg.customPrompt}
                              onChange={(e) =>
                                patchAiCfg({ presetId: "custom", customPrompt: e.target.value })
                              }
                              placeholder={
                                useZhLabels
                                  ? "输入你的自定义查词 Prompt，支持 {{word}}、{{sentence}}、{{targetLang}}、{{meaningLang}} 变量..."
                                  : "Write your custom lookup prompt using {{word}}, {{sentence}}, {{targetLang}}, {{meaningLang}}..."
                              }
                              className={`w-full rounded-xl p-3.5 text-xs font-mono leading-relaxed ${selectCls}`}
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Personal Read-Only Remote MCP Card (Collapsible) */}
                  <div className={`${CARD_CLASS} overflow-hidden`}>
                    <button
                      type="button"
                      onClick={() => setShowMcpPanel((v) => !v)}
                      className={`w-full px-6 py-4 flex items-center justify-between gap-3 text-left cursor-pointer transition ${
                        showMcpPanel ? `border-b ${borderCls}` : ""
                      } hover:bg-black/[0.02] dark:hover:bg-white/[0.02]`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <KeyRound className={`w-4 h-4 shrink-0 ${theme.mutedText}`} />
                        <h3 className={`text-[15px] font-semibold ${theme.headingText} tracking-tight truncate`}>
                          {useZhLabels
                            ? "AI / MCP 个人数据接入（只读）"
                            : "AI / MCP Personal Data Access (Read-Only)"}
                        </h3>
                        {(profile.role === "admin" || mcpStatus.isAdmin) && (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 shrink-0">
                            Admin
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            !mcpStatus.eligible
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                              : mcpStatus.hasToken
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "bg-stone-500/15 text-stone-600 dark:text-stone-300"
                          }`}
                        >
                          {mcpLoading
                            ? useZhLabels
                              ? "读取中…"
                              : "Loading…"
                            : !mcpStatus.eligible
                              ? useZhLabels
                                ? "Pro 专属"
                                : "Pro Only"
                              : mcpStatus.hasToken
                                ? useZhLabels
                                  ? "已启用"
                                  : "Active"
                                : useZhLabels
                                  ? "未启用"
                                  : "Not set"}
                        </span>
                        <span className={`inline-flex items-center gap-1 text-[12px] font-medium ${theme.mutedText}`}>
                          <span>
                            {showMcpPanel
                              ? useZhLabels
                                ? "收起"
                                : "Collapse"
                              : useZhLabels
                                ? "展开配置"
                                : "Configure"}
                          </span>
                          {showMcpPanel ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </span>
                      </div>
                    </button>

                    {showMcpPanel && (
                    <div className="p-6 space-y-4">
                      <p className={`text-[13px] leading-relaxed ${theme.mutedText}`}>
                        {useZhLabels
                          ? "生成你的专属只读密钥，可接入支持 MCP 的 AI 工具（Gemini 桌面端、Antigravity、Claude、Cursor 等）安全读取本人词库、能力分与学习记录。严格隔离，不会泄露他人数据，随时可重置或吊销。"
                          : "Generate your personal read-only key to connect MCP-compatible AI clients (Gemini Desktop, Antigravity, Claude, Cursor) to your own vocabulary, proficiency ratings, and study logs. Strictly isolated per user and revocable anytime."}
                      </p>

                      {(profile.role === "admin" || mcpStatus.isAdmin) && (
                        <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-indigo-800 dark:text-indigo-200">
                          {useZhLabels
                            ? "提示：管理员密钥支持全站只读查询（admin_list_users 与按用户查询），请妥善保管、切勿外泄。"
                            : "Admin notice: your key supports site-wide read-only queries (admin_list_users and per-user lookup). Keep it strictly secret."}
                        </div>
                      )}

                      {!mcpStatus.eligible ? (
                        <div className={`rounded-xl border ${borderCls} p-4 space-y-3`}>
                          <div className={`text-[13px] font-medium ${theme.headingText}`}>
                            {useZhLabels
                              ? "此功能仅限 Pro / 永久会员使用。"
                              : "This feature is available for Pro and Lifetime members only."}
                          </div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => setTab("account")}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[13px] font-semibold bg-[var(--accent,#0f766e)] text-white hover:opacity-90 transition cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>
                                {useZhLabels ? "前往升级会员" : "Upgrade to Pro"}
                              </span>
                            </button>
                            {mcpStatus.hasToken && (
                              <button
                                type="button"
                                onClick={handleRevokeMcpToken}
                                disabled={mcpBusy}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[13px] font-semibold border ${borderCls} text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-50 transition cursor-pointer`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{useZhLabels ? "吊销旧密钥" : "Revoke Old Key"}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px] rounded-xl border ${borderCls} p-3.5`}>
                            <div>
                              <div className={`text-[11px] ${theme.mutedText}`}>
                                {useZhLabels ? "当前密钥" : "Current Key"}
                              </div>
                              <div className={`font-mono font-semibold mt-0.5 ${theme.headingText}`}>
                                {mcpStatus.hasToken && mcpStatus.tokenPrefix
                                  ? mcpStatus.tokenPrefix
                                  : useZhLabels
                                    ? "尚未生成"
                                    : "Not generated"}
                              </div>
                            </div>
                            <div>
                              <div className={`text-[11px] ${theme.mutedText}`}>
                                {useZhLabels ? "上次使用时间" : "Last Used"}
                              </div>
                              <div className={`font-medium mt-0.5 ${theme.headingText}`}>
                                {mcpStatus.lastUsedAt
                                  ? new Date(mcpStatus.lastUsedAt).toLocaleString(
                                      useZhLabels ? "zh-CN" : "en-US"
                                    )
                                  : useZhLabels
                                    ? "尚未使用"
                                    : "Never"}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              type="button"
                              onClick={handleGenerateMcpToken}
                              disabled={mcpBusy}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[13px] font-semibold bg-[var(--accent,#0f766e)] text-white hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
                            >
                              {mcpBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : mcpStatus.hasToken ? (
                                <RefreshCw className="w-3.5 h-3.5" />
                              ) : (
                                <KeyRound className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {mcpStatus.hasToken
                                  ? useZhLabels
                                    ? "重新生成"
                                    : "Regenerate Key"
                                  : useZhLabels
                                    ? "生成专属密钥"
                                    : "Generate Key"}
                              </span>
                            </button>

                            {mcpStatus.hasToken && (
                              <button
                                type="button"
                                onClick={handleRevokeMcpToken}
                                disabled={mcpBusy}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[13px] font-semibold border ${borderCls} text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-50 transition cursor-pointer`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{useZhLabels ? "吊销密钥" : "Revoke Key"}</span>
                              </button>
                            )}
                          </div>
                        </>
                      )}

                      {mcpMessage && (
                        <div
                          className={`text-[12.5px] rounded-xl px-3.5 py-2.5 border ${
                            mcpMessage.type === "ok"
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                              : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                          }`}
                        >
                          {mcpMessage.text}
                        </div>
                      )}

                      {mcpStatus.hasToken && !mcpStatus.token && mcpStatus.eligible && (
                        <div className={`text-[12.5px] rounded-xl px-3.5 py-2.5 border ${borderCls} ${theme.mutedText}`}>
                          {useZhLabels
                            ? "旧版密钥未保存可回显副本，点一次「重新生成」后即可永久随时查看与复制。"
                            : "This older key has no revealable copy. Click Regenerate once to enable anytime viewing and one-click copy."}
                        </div>
                      )}

                      {mcpStatus.hasToken && mcpStatus.token && (() => {
                        const activeToken = mcpStatus.token;
                        const baseMcpUrl = mcpStatus.mcpUrl || "https://lektio.top/api/mcp";
                        const geminiMcpUrl = `${baseMcpUrl}?token=${encodeURIComponent(activeToken)}`;
                        const mcpJsonSnippet = JSON.stringify(
                          {
                            mcpServers: {
                              lektio: {
                                url: baseMcpUrl,
                                headers: {
                                  Authorization: `Bearer ${activeToken}`,
                                },
                              },
                            },
                          },
                          null,
                          2
                        );
                        return (
                          <div className={`rounded-xl border ${borderCls} p-4 space-y-3`}>
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => void handleCopyMcpText("token", activeToken)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold border ${borderCls} hover:opacity-85 cursor-pointer`}
                                >
                                  {mcpCopiedKey === "token" ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {mcpCopiedKey === "token"
                                      ? useZhLabels
                                        ? "已复制"
                                        : "Copied"
                                      : useZhLabels
                                        ? "复制密钥"
                                        : "Copy Key"}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyMcpText("url", geminiMcpUrl)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold border ${borderCls} hover:opacity-85 cursor-pointer`}
                                >
                                  {mcpCopiedKey === "url" ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {mcpCopiedKey === "url"
                                      ? useZhLabels
                                        ? "已复制链接"
                                        : "Copied URL"
                                      : useZhLabels
                                        ? "复制 Gemini 链接"
                                        : "Copy Gemini URL"}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyMcpText("json", mcpJsonSnippet)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] font-semibold border ${borderCls} hover:opacity-85 cursor-pointer`}
                                >
                                  {mcpCopiedKey === "json" ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {mcpCopiedKey === "json"
                                      ? useZhLabels
                                        ? "已复制 JSON"
                                        : "Copied JSON"
                                      : useZhLabels
                                        ? "复制标准 MCP JSON 配置"
                                        : "Copy MCP JSON Config"}
                                  </span>
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => setShowMcpSecret((v) => !v)}
                                className={`inline-flex items-center gap-1 text-[12px] font-medium ${theme.mutedText} hover:opacity-80 cursor-pointer`}
                              >
                                <span>
                                  {showMcpSecret
                                    ? useZhLabels
                                      ? "隐藏"
                                      : "Hide"
                                    : useZhLabels
                                      ? "查看完整配置"
                                      : "Reveal Full Config"}
                                </span>
                                {showMcpSecret ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>

                            <p className={`text-[11.5px] ${theme.mutedText}`}>
                              {useZhLabels
                                ? "Gemini 桌面端 Connectors → Custom 直接粘贴此链接到 MCP Server URL 即可，无需填写 OAuth"
                                : "In Gemini Desktop → Connectors → Custom, paste the Gemini URL directly into MCP Server URL (no OAuth required)."}
                            </p>

                            {showMcpSecret && (
                              <div className="space-y-2.5 pt-1">
                                <div className="font-mono text-[12px] break-all rounded-lg bg-black/5 dark:bg-black/30 px-3 py-2 select-all">
                                  {activeToken}
                                </div>
                                <pre className="font-mono text-[11px] leading-relaxed overflow-x-auto rounded-lg bg-black/5 dark:bg-black/30 px-3 py-2 select-all">
                                  {mcpJsonSnippet}
                                </pre>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {tab === "account" && (
              <div className="space-y-4">
                <MembershipCard
                  profile={profile}
                  isZh={useZhLabels}
                  onActivated={() => {
                    if (typeof window !== "undefined") {
                      window.setTimeout(() => window.location.reload(), 900);
                    }
                  }}
                />
                <div className={`${CARD_CLASS} overflow-hidden`}>
                <div className={`px-6 py-4 border-b ${borderCls} flex items-center justify-between gap-3`}>
                  <h2 className={`text-[16px] font-semibold ${theme.headingText} tracking-tight`}>
                    {s.settingsAccountHeading}
                  </h2>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                      resolveEffectivePlan(profile.plan_tier, profile.plan_expires_at, profile.role) === "lifetime"
                        ? theme.coinPill
                        : resolveEffectivePlan(profile.plan_tier, profile.plan_expires_at, profile.role) === "pro"
                        ? theme.accentPill
                        : isDark
                          ? "bg-[#192638] text-slate-300"
                          : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {resolveEffectivePlan(profile.plan_tier, profile.plan_expires_at, profile.role) === "lifetime"
                      ? useZhLabels
                        ? "永久会员"
                        : "Lifetime Pro"
                      : resolveEffectivePlan(profile.plan_tier, profile.plan_expires_at, profile.role) === "pro"
                      ? "Pro"
                      : useZhLabels
                      ? "免费版"
                      : "Free"}
                  </span>
                </div>

                {/* Avatar Row */}
                <div className={`px-6 py-4 flex items-center justify-between gap-4 flex-wrap border-b ${borderCls}`}>
                  <div className="flex items-center gap-4 min-w-0">
                    <button
                      type="button"
                      disabled={savingAvatar}
                      onClick={() => avatarFileInputRef.current?.click()}
                      title={useZhLabels ? "点击更换头像" : "Click to change avatar"}
                      className={`group relative w-14 h-14 rounded-full text-lg font-bold flex items-center justify-center shrink-0 overflow-hidden cursor-pointer ring-2 ring-offset-2 ${isDark ? "ring-offset-[#0F1926] ring-white/15" : "ring-offset-white ring-slate-200"} ${theme.chipActive}`}
                    >
                      {profile.avatar_url ? (
                        <img
                          src={profile.avatar_url}
                          alt={profile.display_name || "Avatar"}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        (profile.display_name || "U").slice(0, 1).toUpperCase()
                      )}
                      <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                        {savingAvatar ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Camera className="w-4 h-4" />
                        )}
                      </span>
                    </button>
                    <div className="min-w-0">
                      <div className={`text-[13.5px] font-semibold ${theme.headingText}`}>
                        {useZhLabels ? "头像" : "Avatar"}
                      </div>
                      <div className={`text-[11.5px] ${theme.mutedText} mt-0.5`}>
                        {useZhLabels
                          ? "支持 JPG / PNG / WebP，自动居中裁切为正方形"
                          : "JPG / PNG / WebP, automatically cropped to square"}
                      </div>
                      {avatarError && (
                        <div className="text-[11.5px] text-red-500 font-medium mt-1">
                          {avatarError}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={avatarFileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/*"
                      className="hidden"
                      onChange={(e) => void handleAvatarFileSelected(e.target.files?.[0] ?? null)}
                    />
                    <button
                      type="button"
                      disabled={savingAvatar}
                      onClick={() => avatarFileInputRef.current?.click()}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer disabled:opacity-50 ${theme.secondaryBtn}`}
                    >
                      {savingAvatar
                        ? useZhLabels
                          ? "上传中..."
                          : "Saving..."
                        : useZhLabels
                          ? "更换头像"
                          : "Change Avatar"}
                    </button>
                    {profile.avatar_url && (
                      <button
                        type="button"
                        disabled={savingAvatar}
                        onClick={() => void handleResetAvatar()}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-medium ${theme.mutedText} hover:text-red-500 transition cursor-pointer disabled:opacity-50`}
                      >
                        {useZhLabels ? "恢复默认" : "Reset"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Top 2-col Info */}
                <div className={`grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x ${divideCls} border-b ${borderCls}`}>
                  <div className="px-6 py-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className={`text-[11.5px] ${theme.mutedText}`}>
                        {t.displayName}
                        <span className="ml-1.5 opacity-70">
                          {useZhLabels ? "（全站唯一）" : "(unique)"}
                        </span>
                      </div>
                      {!editingNickname && (
                        <button
                          type="button"
                          onClick={() => {
                            setNicknameDraft(profile.display_name || "");
                            setNicknameError(null);
                            setEditingNickname(true);
                          }}
                          className={`inline-flex items-center gap-1 text-[11.5px] font-semibold ${theme.accentText} hover:underline cursor-pointer`}
                        >
                          <Pencil className="w-3 h-3" />
                          {useZhLabels ? "修改" : "Edit"}
                        </button>
                      )}
                    </div>

                    {editingNickname ? (
                      <div className="mt-2 space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={nicknameDraft}
                            maxLength={24}
                            autoFocus
                            onChange={(e) => {
                              setNicknameDraft(e.target.value);
                              if (nicknameError) setNicknameError(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void handleSaveNickname();
                              if (e.key === "Escape") {
                                setEditingNickname(false);
                                setNicknameError(null);
                              }
                            }}
                            placeholder={useZhLabels ? "输入 2–24 位新昵称" : "2–24 characters"}
                            className={`flex-1 min-w-0 h-8.5 px-2.5 rounded-xl text-[13px] font-medium border ${selectCls}`}
                          />
                          <button
                            type="button"
                            disabled={savingNickname}
                            onClick={() => void handleSaveNickname()}
                            className={`h-8.5 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${theme.primaryBtn}`}
                          >
                            {savingNickname ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                            {useZhLabels ? "保存" : "Save"}
                          </button>
                          <button
                            type="button"
                            disabled={savingNickname}
                            onClick={() => {
                              setEditingNickname(false);
                              setNicknameError(null);
                            }}
                            className={`h-8.5 px-2 rounded-xl text-xs ${theme.mutedText} hover:opacity-80 cursor-pointer`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {nicknameError && (
                          <div className="text-[11.5px] text-red-500 font-medium">
                            {nicknameError}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 mt-1">
                        <div className={`text-[14px] font-semibold ${theme.headingText} truncate`}>
                          {profile.display_name}
                        </div>
                        {nicknameSavedTip && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-600">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {useZhLabels ? "已更新" : "Saved"}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="px-6 py-4">
                    <div className={`text-[11.5px] ${theme.mutedText}`}>{t.email}</div>
                    <div className={`text-[14px] font-semibold ${theme.headingText} mt-1`}>
                      {profile.email}
                    </div>
                  </div>
                </div>

                {/* Middle Unified 3-col KPI Strip */}
                <div className={`grid grid-cols-3 divide-x ${divideCls} border-b ${borderCls}`}>
                  <div className="px-6 py-5">
                    <div className={`text-[11.5px] ${theme.mutedText}`}>
                      {profile.ui_locale.startsWith("zh") ? "阅读能力分" : "Reading Rating"}
                    </div>
                    <div className={`text-[24px] leading-none font-bold ${theme.headingText} mt-2 tabular-nums`}>
                      {activeProfState.readingRating}{" "}
                      <span className={`text-xs font-bold ${theme.accentText}`}>{activeProfTier.cefr}</span>
                    </div>
                  </div>
                  <div className="px-6 py-5">
                    <div className={`text-[11.5px] ${theme.mutedText}`}>{t.learningWords}</div>
                    <div className={`text-[24px] leading-none font-bold ${theme.headingText} mt-2 tabular-nums`}>
                      {learningCount.toLocaleString()}
                    </div>
                  </div>
                  <div className="px-6 py-5">
                    <div className={`text-[11.5px] ${theme.mutedText}`}>{t.lessonsCount}</div>
                    <div className={`text-[24px] leading-none font-bold ${theme.headingText} mt-2 tabular-nums`}>
                      {lessonsCount.toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Bottom Cache Action Row */}
                <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div className={`text-xs ${theme.mutedText}`}>
                    {useZhLabels
                      ? "清理已缓存的课程音频与列表快照，之后将重新从云端加载。"
                      : "Clear cached lesson audio and local snapshots."}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await clearAllCachedLessonAudio();
                      if (typeof window !== "undefined") {
                        for (const key of Object.keys(window.localStorage)) {
                          if (key.startsWith("lektio_lib_snap_v1_")) {
                            window.localStorage.removeItem(key);
                          }
                        }
                      }
                      window.alert(s.settingsClearedCacheAlert);
                    }}
                    className={`h-9 px-3.5 rounded-xl ${theme.secondaryBtn} text-xs font-medium transition cursor-pointer`}
                  >
                    {s.settingsClearCacheBtn}
                  </button>
                </div>

                <div className={`px-6 py-4 border-t ${borderCls} space-y-3`}>
                  <input
                    ref={washFileInputRef}
                    type="file"
                    accept=".txt,.csv,.json"
                    onChange={handleLingqWashFile}
                    className="hidden"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className={`text-[13px] font-semibold ${theme.headingText}`}>
                        {useZhLabels
                          ? "导入 LingQ 词库（一次性清洗估分）"
                          : "Import LingQ Export (One-Time Calibration)"}
                      </div>
                      <p className={`text-xs ${theme.mutedText} mt-0.5`}>
                        {useZhLabels
                          ? `自动剔除脏词与重复项，校准 ${activeLangCfg.nativeName} 初始能力分基准（当前 ${activeProfState.readingRating} 分）。`
                          : `Auto-removes noise & duplicates to calibrate your ${activeLangCfg.nativeName} baseline (${activeProfState.readingRating}).`}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={washLoading}
                      onClick={() => washFileInputRef.current?.click()}
                      className={`h-9 px-3.5 rounded-xl ${theme.accentPill} text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50`}
                    >
                      {washLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CloudUpload className="w-3.5 h-3.5" />
                      )}
                      <span>{useZhLabels ? "选择 LingQ 导出文件" : "Choose LingQ File"}</span>
                    </button>
                  </div>

                  {washError && (
                    <div className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center justify-between ${isDark ? "bg-red-950/50 border-red-800/60 text-red-300" : "bg-red-50 border-red-200 text-red-700"}`}>
                      <span>{washError}</span>
                      <button type="button" onClick={() => setWashError(null)} className="cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {washPreview && (
                    <div className={`rounded-xl border p-3.5 space-y-3 ${isDark ? "bg-[#0F1926] border-[#223247]" : "bg-slate-50 border-slate-200/80"}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-semibold ${theme.headingText}`}>
                          {useZhLabels
                            ? "清洗估分预览（洗完即弃，不保留旧计数）"
                            : "One-Time Calibration Preview"}
                        </span>
                        <button
                          type="button"
                          onClick={() => setWashPreview(null)}
                          className={`p-1 rounded-lg ${theme.mutedText} hover:opacity-80 cursor-pointer`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
                        <div className={`rounded-lg p-2 border ${borderCls} ${isDark ? "bg-[#141F2E]" : "bg-white"}`}>
                          <div className={theme.mutedText}>{useZhLabels ? "有效词" : "Clean"}</div>
                          <div className={`font-bold ${theme.headingText}`}>{washPreview.cleanCount.toLocaleString()}</div>
                        </div>
                        <div className={`rounded-lg p-2 border ${borderCls} ${isDark ? "bg-[#141F2E]" : "bg-white"}`}>
                          <div className={theme.mutedText}>{useZhLabels ? "剔除脏词" : "Dropped"}</div>
                          <div className={`font-bold ${theme.headingText}`}>{washPreview.droppedCount.toLocaleString()}</div>
                        </div>
                        <div className={`rounded-lg p-2 border ${borderCls} ${isDark ? "bg-[#141F2E]" : "bg-white"}`}>
                          <div className={theme.mutedText}>{useZhLabels ? "估算分" : "Est. Rating"}</div>
                          <div className={`font-bold ${theme.accentText}`}>
                            {washPreview.estimatedRating} ({washPreview.estimatedCefr})
                          </div>
                        </div>
                        <div className={`rounded-lg p-2 border ${borderCls} ${isDark ? "bg-[#141F2E]" : "bg-white"}`}>
                          <div className={theme.mutedText}>{useZhLabels ? "Top 3k" : "Top 3k"}</div>
                          <div className={`font-bold ${theme.headingText}`}>{Math.round(washPreview.bandCoverage.top3k * 100)}%</div>
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setWashPreview(null)}
                          className={`h-8 px-3 rounded-lg ${theme.secondaryBtn} text-xs font-medium cursor-pointer`}
                        >
                          {useZhLabels ? "取消" : "Cancel"}
                        </button>
                        <button
                          type="button"
                          onClick={confirmApplyWash}
                          className={`h-8 px-3.5 rounded-lg ${theme.primaryBtn} text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {useZhLabels
                            ? `应用初始能力分 ${washPreview.estimatedRating}`
                            : `Apply ${washPreview.estimatedRating}`}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                </div>
              </div>
            )}

            {tab === "points" && (
              <div className={`${CARD_CLASS} p-6 space-y-3`}>
                <h2 className={`text-[16px] font-semibold ${theme.headingText} tracking-tight`}>
                  {s.settingsCoinsHeading}
                </h2>
                <div className={`divide-y ${divideCls} text-[13px] ${theme.bodyText} leading-relaxed`}>
                  <p className="py-2.5">
                    {s.settingsCoinsRuleCreate}
                    <strong className={`${theme.headingText} font-semibold`}>+10 Coins</strong>
                  </p>
                  <p className="py-2.5">
                    {s.settingsCoinsRuleLevelUp}
                    <strong className={`${theme.headingText} font-semibold`}>+5 Coins</strong>
                  </p>
                  <p className="py-2.5">
                    {s.settingsCoinsRuleKnown}
                    <strong className={`${theme.headingText} font-semibold`}>+5 Coins / word</strong>
                  </p>
                  <p className="py-2.5 pb-0">{s.settingsCoinsRuleWeights}</p>
                </div>
              </div>
            )}

            {tab === "admin" && profile.role === "admin" && (
              <AdminPanel profile={profile} uiLocale={effectiveLocale} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
