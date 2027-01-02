"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookmarkCheck,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { SchemaDiagram, isValidSchemaIcon } from "@/components/reader/SchemaDiagram";
import { loadCustomAiConfig, parseFrameworkNote } from "@/lib/aiLookupConfig";
import { UIStrings } from "@/lib/i18n";
import { getExtraStrings } from "@/lib/i18n-extra";
import { cleanFreeDictMeaning, scrubInternalTerms } from "@/lib/lookup/v34Spec";
import { DictionaryCandidate, LookupResult, UILocale, VocabStatus } from "@/lib/types";

interface InlineWordPopupProps {
  anchor: { x: number; y: number; bottom?: number };
  term: string;
  isPhrase?: boolean;
  canMergeNext?: boolean;
  nextWordPreview?: string;
  onMergeNextWord?: () => void;
  phonetic: string;
  meaning: string;
  grammarNote: string;
  lookupMeta?: LookupResult | null;
  dictionaries?: DictionaryCandidate[];
  status: VocabStatus;
  familiarityPct?: number;
  onExpandLayer2?: () => void;
  uiLocale: UILocale;
  lookupLoading: boolean;
  lookupPhase?: "idle" | "fast" | "ai";
  isAiResult?: boolean;
  t: UIStrings;
  onMeaningChange: (v: string) => void;
  onNoteChange: (v: string) => void;
  onRunAiLookup: () => void;
  onRefreshDictionary?: () => void;
  onPlayWord: (slow?: boolean) => void;
  onSaveStatus: (status: VocabStatus) => void;
  onAddToPocket?: () => void;
  inPocket?: boolean;
  showCapsuleStatusStrip?: boolean;
  quotaReached?: boolean;
  onUpgradePro?: () => void;
  onConfigureApi?: () => void;
  onSwitchDictionaryMode?: () => void;
  onClose: () => void;
}

const CIRCLED_NUMS = ["①", "②", "③", "④", "⑤"];

function isCurrentContextBranch(branch: string): boolean {
  return /当前语境|current\s*context|this\s*context|本句/i.test(branch);
}

function stripContextBadge(branch: string): string {
  return branch
    .replace(/[（(]\s*(?:当前语境|current\s*context|this\s*context|本句)\s*[）)]/gi, "")
    .trim();
}

/** Strip any stray POS abbreviations so Layer 1 & Layer 2 stay 100% jargon-free */
function stripStrayPos(text: string): string {
  return scrubInternalTerms(text)
    .replace(
      /(^|[\s(（])(?:abbr|n|v|vt|vi|adj|adv|pron|prep|conj|art|num|aux|interj|pl)\.\s*/gi,
      "$1"
    )
    .replace(/^(?:noun|verb|adjective|adverb|preposition|conjunction)\s*[:：]\s*/i, "")
    .trim();
}

export function InlineWordPopup({
  anchor,
  term,
  isPhrase = false,
  canMergeNext = false,
  nextWordPreview,
  onMergeNextWord,
  phonetic,
  meaning,
  grammarNote,
  lookupMeta = null,
  dictionaries = [],
  status,
  familiarityPct,
  onExpandLayer2,
  uiLocale,
  lookupLoading,
  lookupPhase = "idle",
  isAiResult = false,
  t,
  onMeaningChange,
  onNoteChange,
  onRunAiLookup,
  onRefreshDictionary,
  onPlayWord,
  onSaveStatus,
  onAddToPocket,
  inPocket = false,
  showCapsuleStatusStrip = true,
  quotaReached = false,
  onUpgradePro,
  onConfigureApi,
  onSwitchDictionaryMode,
  onClose,
}: InlineWordPopupProps) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [showDicts, setShowDicts] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const x = getExtraStrings(uiLocale);
  const isZh = uiLocale.toLowerCase().startsWith("zh");

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 640);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // Reset expand/edit when switching to a different word
  const [prevTerm, setPrevTerm] = useState(term);
  if (prevTerm !== term) {
    setPrevTerm(term);
    setExpanded(false);
    setEditing(false);
    setShowDicts(false);
  }

  const aiLoading = lookupLoading && lookupPhase === "ai";
  const fastLoading = lookupLoading && lookupPhase !== "ai";

  const parsed = useMemo(
    () => parseFrameworkNote(scrubInternalTerms(grammarNote)),
    [grammarNote]
  );

  // Resolve V3.5 entry class and structured fields
  const entryClass = lookupMeta?.entry_class;
  const schemaIcon = isValidSchemaIcon(lookupMeta?.schema_icon) ? lookupMeta.schema_icon : null;
  const coreFramework = stripStrayPos(lookupMeta?.core_framework || parsed.coreFramework || "");
  const branches = useMemo(() => {
    const src =
      lookupMeta?.branches && lookupMeta.branches.length > 0
        ? lookupMeta.branches
        : parsed.branches;
    return src
      .map((b) => stripStrayPos(b))
      .filter((b) => Boolean(b) && !/\[object\s+Object\]/i.test(b));
  }, [lookupMeta?.branches, parsed.branches]);

  const metaCollocations = lookupMeta?.collocations;
  const collocations = useMemo(() => {
    if (metaCollocations && metaCollocations.length > 0) {
      return metaCollocations.map((c) => stripStrayPos(c)).filter(Boolean);
    }
    return [];
  }, [metaCollocations]);

  const extraNote = stripStrayPos(lookupMeta?.extra_note || parsed.extraNote || "");
  const rawFallback = stripStrayPos(parsed.rawFallback || "");
  const otherHomonyms = lookupMeta?.other_homonyms ?? [];
  const pronunciationNote = lookupMeta?.pronunciation_note
    ? stripStrayPos(lookupMeta.pronunciation_note)
    : "";
  const autoAntonym = lookupMeta?.auto_antonym ? stripStrayPos(lookupMeta.auto_antonym) : "";
  const falseFriendAlert = lookupMeta?.false_friend_alert
    ? stripStrayPos(lookupMeta.false_friend_alert)
    : "";

  // Single-line Layer 1 gloss: zero POS, zero multi-line clutter
  const cleanMeaning = useMemo(() => {
    const raw = (meaning || lookupMeta?.context_meaning || "").trim();
    if (!raw) return "";
    return stripStrayPos(raw).split(/[\r\n]+/)[0].trim();
  }, [meaning, lookupMeta?.context_meaning]);

  // Class A leaves Notes intentionally empty without wasting vertical height
  const isClassA = entryClass === "A";
  const isClassL = entryClass === "L" || lookupMeta?.skip === true;
  const isClassD =
    entryClass === "D" ||
    otherHomonyms.length > 0 ||
    Boolean(pronunciationNote || autoAntonym || falseFriendAlert);
  const isSinglePlainNoteClass =
    (entryClass === "B" && branches.length === 0) ||
    entryClass === "E" ||
    entryClass === "F" ||
    entryClass === "L";
  const isClassC =
    entryClass === "C" ||
    (entryClass === "B" && branches.length > 0) ||
    (!entryClass && (Boolean(coreFramework) || branches.length > 0));
  const showSchemaDiagram = (entryClass === "F" || entryClass === "L") && schemaIcon !== null;

  const singlePlainNote = useMemo(() => {
    const parts = [coreFramework, extraNote, rawFallback].filter(Boolean);
    return parts.join(" ");
  }, [coreFramework, extraNote, rawFallback]);

  // Exact match to what actually renders in Layer 2 (prevents empty dropdowns)
  const hasVisibleLayer2Content = Boolean(
    (isClassA && Boolean(extraNote)) ||
      (!isClassA &&
        (showSchemaDiagram ||
          (isClassD &&
            (otherHomonyms.length > 0 ||
              Boolean(pronunciationNote || autoAntonym || falseFriendAlert) ||
              Boolean(singlePlainNote))) ||
          (isSinglePlainNoteClass && !isClassD && Boolean(singlePlainNote)) ||
          (isClassC &&
            !isClassD &&
            !isSinglePlainNoteClass &&
            Boolean(coreFramework || branches.length > 0 || collocations.length > 0 || extraNote)) ||
          (!isClassC && !isClassD && !isSinglePlainNoteClass && Boolean(rawFallback))))
  );
  const hasLayer2Content = hasVisibleLayer2Content;
  const showLayer2Body = Boolean(
    hasVisibleLayer2Content || aiLoading || (canMergeNext && onMergeNextWord) || dictionaries.length > 0
  );

  // Silently backfill V3.5 Layer 2 when opening a saved word with empty grammarNote
  const autoAiFiredRef = useRef<string | null>(null);
  useEffect(() => {
    if (quotaReached) return;
    if (loadCustomAiConfig().lookupMode === "dictionary") return;
    if (!cleanMeaning) return;
    if (hasVisibleLayer2Content || lookupLoading || isClassA || isAiResult) return;
    if (autoAiFiredRef.current === term) return;
    autoAiFiredRef.current = term;
    onRunAiLookup();
  }, [cleanMeaning, hasVisibleLayer2Content, isAiResult, isClassA, lookupLoading, onRunAiLookup, quotaReached, term]);

  // Render-level hard lock: never allow expanding or rendering an empty Layer 2 card
  const canRenderLayer2 = Boolean(
    hasVisibleLayer2Content || (!fastLoading && !aiLoading && !cleanMeaning) || editing
  );
  const isLayer2Expanded = expanded && canRenderLayer2;

  // Unified Lektio shortcut: E toggles Layer 2 V3.5 detail view without touching the mouse
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!canRenderLayer2 || editing || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key.toLowerCase() === "e") {
        e.preventDefault();
        setExpanded((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canRenderLayer2, editing]);

  // Notify parent when user opens Layer 2 (feeds gentle continuous familiarity nudge)
  const expandNotifiedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isLayer2Expanded) return;
    if (expandNotifiedRef.current === term) return;
    expandNotifiedRef.current = term;
    onExpandLayer2?.();
  }, [isLayer2Expanded, onExpandLayer2, term]);

  // Desktop smart positioning (tight YouTube-like proportions, never covers current sentence line or bottom audio bar)
  const desktopStyle: React.CSSProperties = useMemo(() => {
    if (typeof window === "undefined" || isMobile) return {};
    const width = isLayer2Expanded
      ? Math.min(348, window.innerWidth - 28)
      : Math.min(Math.max(296, cleanMeaning.length * 14 + 132), Math.min(348, window.innerWidth - 28));
    // Compact layer-1 capsule shrinks to fit content; center via standalone CSS `translate` so it never collides with ling-popup-enter's transform animation.
    const estHalf = Math.min(width / 2, Math.max(48, (cleanMeaning.length * 14 + 68) / 2));
    const left = isLayer2Expanded
      ? Math.min(Math.max(16, anchor.x - width / 2), window.innerWidth - width - 16)
      : Math.min(Math.max(16 + estHalf, anchor.x), window.innerWidth - 16 - estHalf);
    const translateProp = isLayer2Expanded ? undefined : "-50% 0";
    const wordBottom = anchor.bottom ?? anchor.y + 26;
    const bottomReserve = 88;
    const topSafe = 56;
    const maxCardHeight = Math.max(240, window.innerHeight - topSafe - bottomReserve);
    const estimatedHeight = isLayer2Expanded ? Math.min(maxCardHeight, 560) : 104;
    const spaceBelow = window.innerHeight - wordBottom - bottomReserve;
    const spaceAbove = anchor.y - topSafe - 10;
    const placeAbove =
      spaceBelow < estimatedHeight && (spaceAbove >= estimatedHeight || spaceAbove > spaceBelow);

    if (placeAbove) {
      return {
        left,
        translate: translateProp,
        width: isLayer2Expanded ? width : undefined,
        maxWidth: width,
        bottom: Math.max(bottomReserve, window.innerHeight - anchor.y + 10),
        maxHeight: isLayer2Expanded ? Math.max(220, Math.min(maxCardHeight, spaceAbove)) : undefined,
      };
    }
    const clampedTop = Math.max(
      topSafe,
      Math.min(wordBottom + 10, window.innerHeight - bottomReserve - estimatedHeight)
    );
    return {
      left,
      translate: translateProp,
      width: isLayer2Expanded ? width : undefined,
      maxWidth: width,
      top: clampedTop,
      maxHeight: isLayer2Expanded ? Math.max(220, Math.min(maxCardHeight, window.innerHeight - bottomReserve - clampedTop)) : undefined,
    };
  }, [anchor.bottom, anchor.x, anchor.y, cleanMeaning.length, isLayer2Expanded, isMobile]);

  const statusButtons = (compact = false) => (
    <div className="flex items-center justify-between gap-1">
      <button
        type="button"
        onClick={() => onSaveStatus(-1)}
        title={
          isClassL && status === 0
            ? isZh
              ? "专有名词 · 建议无视 (X)"
              : "Proper noun · Ignore (X)"
            : `${t.popupIgnore} (X)`
        }
        className={`${
          isClassL && status === 0
            ? compact
              ? "h-7 px-2 gap-1"
              : "h-8 px-2.5 gap-1"
            : compact
              ? "w-7 h-7"
              : "w-8 h-8"
        } rounded-full flex items-center justify-center cursor-pointer transition shrink-0 ${
          status === -1
            ? "bg-[var(--reader-ink)] text-[var(--reader-surface)]"
            : isClassL && status === 0
              ? "bg-[var(--reader-surface-2)] border border-[var(--reader-border-strong)] text-[var(--reader-ink)] font-medium text-[11px] hover:bg-[var(--reader-ink)] hover:text-[var(--reader-surface)]"
              : "text-[var(--reader-muted)] hover:bg-[var(--reader-surface-2)] hover:text-[var(--reader-ink)]"
        }`}
      >
        <EyeOff className="w-3.5 h-3.5" />
        {isClassL && status === 0 && <span>{isZh ? "无视" : "Ignore"}</span>}
      </button>

      <div className="flex items-center gap-1">
        {([1, 2, 3, 4] as VocabStatus[]).map((lvl) => {
          const active = status === lvl;
          return (
            <button
              key={lvl}
              type="button"
              onClick={() => onSaveStatus(lvl)}
              title={`${lvl}`}
              className={`${
                compact ? "w-7 h-7 text-[11px]" : "w-8 h-8 text-xs"
              } rounded-full font-semibold tabular-nums cursor-pointer transition border ${
                active
                  ? "bg-[var(--reader-accent-soft)] border-[var(--reader-accent)] text-[var(--reader-ink)] font-bold"
                  : "border-transparent text-[var(--reader-muted)] hover:bg-[var(--reader-surface-2)] hover:text-[var(--reader-ink)]"
              }`}
            >
              {lvl}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => onSaveStatus(5)}
        title={`${t.popupMarkKnown} (K)`}
        className={`${
          compact ? "w-7 h-7" : "w-8 h-8"
        } rounded-full flex items-center justify-center cursor-pointer transition ${
          status === 5
            ? "bg-[var(--reader-accent)] text-white"
            : "text-[var(--reader-muted)] hover:bg-[var(--reader-accent-soft)] hover:text-[var(--reader-accent)]"
        }`}
      >
        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
      </button>
    </div>
  );

  // ============================================================================
  // LAYER 1: Single-line capsule (zero sentence occlusion, MWE "+ 合并下词", no POS)
  // ============================================================================
  if (!isLayer2Expanded) {
    const mobileSheetClass = isMobile
      ? "ling-sheet-enter fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-50 rounded-2xl border px-3.5 py-3 space-y-2.5"
      : "ling-popup-enter fixed z-50 rounded-2xl border px-3 py-2 space-y-2";

    return (
      <div
        style={{
          ...(isMobile ? {} : desktopStyle),
          backgroundColor: "var(--reader-surface)",
          color: "var(--reader-ink)",
          borderColor: "var(--reader-border)",
          boxShadow: "var(--reader-shadow)",
        }}
        onClick={(e) => e.stopPropagation()}
        className={mobileSheetClass}
      >
        {/* Row 1: Speaker + Single-line Short Meaning + Expand */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onPlayWord(false)}
            className="w-7 h-7 rounded-full bg-[var(--reader-surface-2)] hover:opacity-85 text-[var(--reader-ink)] flex items-center justify-center cursor-pointer shrink-0 transition"
            title={t.wordPronounce}
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={!canRenderLayer2}
            onClick={() => {
              if (canRenderLayer2) {
                setExpanded(true);
              }
            }}
            className={`min-w-0 flex-1 text-left ${
              canRenderLayer2 ? "cursor-pointer group" : "cursor-default"
            }`}
            title={hasVisibleLayer2Content ? x.popupExpandHint : undefined}
          >
            <div
              className={`text-[14px] font-semibold leading-snug transition ${
                hasVisibleLayer2Content ? "group-hover:text-[var(--reader-accent)]" : ""
              } ${isPhrase || isClassL ? "line-clamp-2 whitespace-normal" : "truncate"}`}
            >
              {fastLoading && !cleanMeaning ? (
                <span className="inline-flex items-center gap-1.5 text-[var(--reader-muted)] font-normal text-xs">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  {t.popupLookingUp}
                </span>
              ) : aiLoading && !cleanMeaning ? (
                <span className="inline-flex items-center gap-1.5 text-[var(--reader-accent)] font-normal text-xs">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  {t.popupAiExplaining}
                </span>
              ) : cleanMeaning ? (
                cleanMeaning
              ) : (
                <span className="text-[var(--reader-muted)] font-normal text-xs">
                  {isZh ? "AI 暂未返回释义，点下方重试" : "No AI meaning yet — retry below"}
                </span>
              )}
            </div>
          </button>

          {canMergeNext && onMergeNextWord && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMergeNextWord();
              }}
              title={
                isZh
                  ? `合并下词「${nextWordPreview || ""}」（也可 Shift+点击）`
                  : `Merge next word "${nextWordPreview || ""}" (or Shift+Click)`
              }
              className="h-7 px-2 rounded-full border border-[var(--reader-border-strong)] hover:bg-[var(--reader-surface-2)] text-[11px] font-medium text-[var(--reader-muted)] hover:text-[var(--reader-ink)] inline-flex items-center gap-0.5 cursor-pointer shrink-0 transition"
            >
              <Plus className="w-3 h-3" />
              <span>{isZh ? "合并下词" : "Merge"}</span>
            </button>
          )}

          {hasVisibleLayer2Content && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              title={t.popupMoreDetails}
              className="w-7 h-7 rounded-full hover:bg-[var(--reader-surface-2)] text-[var(--reader-muted)] hover:text-[var(--reader-ink)] flex items-center justify-center cursor-pointer shrink-0 transition"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          )}
        </div>

        {quotaReached && (
          <div className="pt-1.5 border-t border-[var(--reader-border)] flex items-center justify-between gap-2 flex-wrap text-[11px]">
            <span className="text-[var(--reader-muted)]">
              {isZh ? "今日免费 AI 额度已用完" : "Daily AI limit reached"}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {onUpgradePro && (
                <button
                  type="button"
                  onClick={onUpgradePro}
                  className="px-2 py-0.5 rounded-full bg-[var(--reader-accent)] text-white font-medium cursor-pointer hover:opacity-90 transition"
                >
                  {isZh ? "开通 Pro" : "Pro"}
                </button>
              )}
              {onConfigureApi && (
                <button
                  type="button"
                  onClick={onConfigureApi}
                  className="px-2 py-0.5 rounded-full bg-[var(--reader-surface-2)] text-[var(--reader-ink)] font-medium cursor-pointer hover:opacity-85 transition"
                >
                  {isZh ? "填 API" : "API Key"}
                </button>
              )}
              {onSwitchDictionaryMode && (
                <button
                  type="button"
                  onClick={onSwitchDictionaryMode}
                  className="px-2 py-0.5 rounded-full border border-[var(--reader-border-strong)] text-[var(--reader-muted)] hover:text-[var(--reader-ink)] font-medium cursor-pointer transition"
                >
                  {isZh ? "切词典" : "Dict"}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Row 2: Optional Output Pocket bookmark + 1-4 / Known Familiarity Strip */}
        {showCapsuleStatusStrip && !isClassL && (
          <div className="pt-1.5 pr-0.5 border-t border-[var(--reader-border)]">
            <div className="flex items-center justify-between gap-2">
              {onAddToPocket && (
                <div className="flex items-center pr-1.5 border-r border-[var(--reader-border)] shrink-0">
                  <button
                    type="button"
                    onClick={onAddToPocket}
                    title={inPocket ? x.popupPocketAdded : x.popupPocketAdd}
                    className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer shrink-0 transition ${
                      inPocket
                        ? "bg-[var(--reader-accent)] text-white"
                        : "text-[var(--reader-muted)] hover:bg-[var(--reader-surface-2)] hover:text-[var(--reader-ink)]"
                    }`}
                  >
                    {inPocket ? (
                      <BookmarkCheck className="w-3.5 h-3.5" />
                    ) : (
                      <BookmarkPlus className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              )}

              <div className="flex-1 min-w-0">{statusButtons(true)}</div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // LAYER 2: V3.5 8-Class Expandable Card (A / B / C / D / E / F / L)
  // ============================================================================
  const layer2ContainerClass = isMobile
    ? "ling-sheet-enter fixed inset-x-0 bottom-0 z-50 max-h-[76dvh] rounded-t-3xl border-t pb-[env(safe-area-inset-bottom)] flex flex-col overflow-hidden"
    : "ling-popup-enter fixed z-50 max-h-[calc(100dvh-144px)] rounded-2xl border flex flex-col overflow-hidden";

  return (
    <>
      {isMobile && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[1px]"
        />
      )}
      <div
        style={{
          ...(isMobile ? {} : desktopStyle),
          backgroundColor: "var(--reader-surface)",
          color: "var(--reader-ink)",
          borderColor: "var(--reader-border)",
          boxShadow: "var(--reader-shadow)",
        }}
        onClick={(e) => e.stopPropagation()}
        className={layer2ContainerClass}
      >
        {isMobile && (
          <div className="flex justify-center pt-2 pb-0.5 shrink-0">
            <span className="w-9 h-1 rounded-full bg-[var(--reader-border-strong)]" />
          </div>
        )}

        {/* Header: Term + Phonetic + Single-line Meaning + Controls */}
        <div className="px-3.5 py-2.5 border-b border-[var(--reader-border)] flex items-start justify-between gap-2 shrink-0">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="font-bold text-[15px] tracking-tight break-words">{term}</span>
              {phonetic && (
                <span className="text-[11px] font-mono text-[var(--reader-muted)]">
                  {phonetic}
                </span>
              )}
              {isPhrase && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-[var(--reader-surface-2)] text-[var(--reader-muted)]">
                  {isZh ? "短语" : "Phrase"}
                </span>
              )}
            </div>

            {!editing ? (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="mt-0.5 text-left text-[13px] font-semibold text-[var(--reader-accent)] hover:underline cursor-pointer"
                title={t.popupClickEdit}
              >
                {cleanMeaning || t.popupAddMeaning}
              </button>
            ) : (
              <input
                type="text"
                autoFocus
                value={meaning}
                onChange={(e) => onMeaningChange(e.target.value)}
                onBlur={() => setEditing(false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") setEditing(false);
                }}
                placeholder={t.meaningPlaceholder}
                className="mt-1 w-full rounded-lg bg-[var(--reader-surface-2)] border border-[var(--reader-border-strong)] px-2 py-1 text-xs font-medium text-[var(--reader-ink)] focus:outline-none"
              />
            )}
          </div>

          <div className="flex items-center gap-0.5 text-[var(--reader-muted)] shrink-0">
            <button
              type="button"
              onClick={() => onPlayWord(false)}
              className="w-7 h-7 rounded-full hover:bg-[var(--reader-surface-2)] hover:text-[var(--reader-ink)] flex items-center justify-center cursor-pointer transition"
              title={t.wordPronounce}
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onPlayWord(true)}
              className="h-6 px-1.5 rounded-md bg-[var(--reader-surface-2)] hover:text-[var(--reader-ink)] text-[10px] font-mono font-semibold cursor-pointer transition"
              title={isZh ? "0.85x 慢速发音" : "0.85x slow pronunciation"}
            >
              0.85x
            </button>
            <button
              type="button"
              onClick={onRefreshDictionary ?? onRunAiLookup}
              disabled={aiLoading}
              className="w-7 h-7 rounded-full hover:bg-[var(--reader-surface-2)] hover:text-[var(--reader-ink)] flex items-center justify-center cursor-pointer transition disabled:opacity-50"
              title={isZh ? "跳过缓存重新查词" : "Refresh lookup"}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${aiLoading ? "animate-spin text-[var(--reader-accent)]" : ""}`} />
            </button>
            {showLayer2Body && (
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="w-7 h-7 rounded-full hover:bg-[var(--reader-surface-2)] hover:text-[var(--reader-ink)] flex items-center justify-center cursor-pointer transition"
                title={t.popupCollapse}
              >
                <ChevronUp className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-full hover:bg-[var(--reader-surface-2)] hover:text-[var(--reader-ink)] flex items-center justify-center cursor-pointer transition"
              title={t.popupClose}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Class-specific V3.5 Layer 2 Content (omitted cleanly when Class A / no extra details) */}
        {showLayer2Body && (
        <div className="flex-1 min-h-0 overflow-y-auto ling-scroll px-3.5 py-2.5 space-y-2.5">
          {/* Quick Merge Next Word row if available */}
          {canMergeNext && onMergeNextWord && (
            <button
              type="button"
              onClick={onMergeNextWord}
              className="w-full py-1.5 px-3 rounded-xl border border-dashed border-[var(--reader-border-strong)] hover:bg-[var(--reader-surface-2)] text-xs text-[var(--reader-muted)] hover:text-[var(--reader-ink)] flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {isZh
                  ? `向右合并「${nextWordPreview || ""}」组成短语`
                  : `Merge "${nextWordPreview || ""}" into phrase`}
              </span>
            </button>
          )}

          {aiLoading && !hasLayer2Content && (
            <div className="flex items-center gap-2 py-1 text-xs text-[var(--reader-muted)]">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-[var(--reader-accent)]" />
              <span>{t.popupAiWorking}</span>
            </div>
          )}

          {/* F / L Class: Spatial Image Schema SVG at top */}
          {showSchemaDiagram && schemaIcon && (
            <div className="rounded-xl bg-[var(--reader-surface-2)]/75 border border-[var(--reader-border)] py-3 px-4 flex flex-col items-center justify-center gap-1">
              <SchemaDiagram
                icon={schemaIcon}
                className="text-[var(--reader-ink)] opacity-85"
                label={schemaIcon}
              />
            </div>
          )}

          {/* Class D: Unrelated homographs split with ① / ② + heteronym / auto-antonym / false-friend alerts */}
          {isClassD && !isClassA && (
            <div className="space-y-2.5">
              {otherHomonyms.length > 0 && (
                <div className="space-y-1.5">
                  <div className="rounded-xl bg-[var(--reader-accent-soft)] border border-[var(--reader-accent)]/25 px-3 py-2 text-[12.5px] leading-snug flex items-start gap-2">
                    <span className="font-bold text-[var(--reader-accent)] shrink-0">①</span>
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold">{cleanMeaning || term}</span>
                      <span className="ml-1.5 text-[10.5px] text-[var(--reader-accent)] font-medium">
                        {isZh ? "当前语境" : "this context"}
                      </span>
                    </div>
                  </div>
                  {otherHomonyms.slice(0, 4).map((h, idx) => (
                    <div
                      key={`${h.lemma}-${idx}`}
                      className="rounded-xl bg-[var(--reader-surface-2)]/65 px-3 py-2 text-[12.5px] leading-snug flex items-start gap-2 text-[var(--reader-muted)]"
                    >
                      <span className="font-bold shrink-0">
                        {CIRCLED_NUMS[idx + 1] ?? `${idx + 2}.`}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="text-[var(--reader-ink)] font-medium">
                          {stripStrayPos(h.brief_meaning)}
                        </span>
                        {h.phonetic && (
                          <span className="ml-1.5 font-mono text-[11px] opacity-80">
                            {h.phonetic}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {(pronunciationNote || autoAntonym || falseFriendAlert) && (
                <div className="rounded-xl bg-[var(--reader-surface-2)]/80 border border-[var(--reader-border)] px-3 py-2 space-y-1 text-[12px] leading-relaxed">
                  {pronunciationNote && (
                    <p>
                      <span className="font-semibold text-[var(--reader-ink)]">
                        {isZh ? "异音提醒：" : "Pronunciation: "}
                      </span>
                      <span className="text-[var(--reader-muted)]">{pronunciationNote}</span>
                    </p>
                  )}
                  {autoAntonym && (
                    <p>
                      <span className="font-semibold text-[var(--reader-ink)]">
                        {isZh ? "自反义提醒：" : "Contranym: "}
                      </span>
                      <span className="text-[var(--reader-muted)]">{autoAntonym}</span>
                    </p>
                  )}
                  {falseFriendAlert && (
                    <p className="font-medium text-[var(--reader-ink)]">{falseFriendAlert}</p>
                  )}
                </div>
              )}

              {singlePlainNote && !otherHomonyms.length && (
                <p className="text-[13px] leading-relaxed text-[var(--reader-ink)]">
                  {singlePlainNote}
                </p>
              )}
            </div>
          )}

          {/* Class B / E / F / L: Single plain-language paragraph */}
          {isSinglePlainNoteClass && !isClassD && singlePlainNote && (
            <div className="rounded-xl bg-[var(--reader-surface-2)]/65 px-3.5 py-2.5">
              <p className="text-[13px] leading-relaxed text-[var(--reader-ink)]">
                {singlePlainNote}
              </p>
            </div>
          )}

          {/* Class C (and legacy structured notes): 3-part layout */}
          {isClassC && !isClassD && !isSinglePlainNoteClass && !isClassA && (
            <div className="space-y-3">
              {/* Part 1: Core mental image */}
              {coreFramework && (
                <div className="rounded-xl bg-[var(--reader-surface-2)]/75 border border-[var(--reader-border)] px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--reader-muted)] mb-1">
                    {isZh ? "核心画面" : "Core Image"}
                  </div>
                  <p className="text-[13px] leading-relaxed font-medium text-[var(--reader-ink)]">
                    {coreFramework}
                  </p>
                </div>
              )}

              {/* Part 2: 2-4 common extensions with current-context marker */}
              {branches.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--reader-muted)]">
                    {isZh ? "常见延伸" : "Extensions"}
                  </div>
                  <ul className="space-y-1">
                    {(() => {
                      const visibleBranches = branches.slice(0, 4);
                      const cleanGlossChars = cleanMeaning
                        .replace(/[\s\p{P}\p{S}的了着过地得]/gu, "")
                        .toLowerCase();
                      const scoreBranchMatch = (br: string): number => {
                        if (!cleanGlossChars) return 0;
                        const cleanBr = stripContextBadge(br).toLowerCase();
                        const arrowParts = cleanBr.split(/[→=>＝]/);
                        const glossSide = (arrowParts[arrowParts.length - 1] || cleanBr).replace(
                          /[\s\p{P}\p{S}的了着过地得]/gu,
                          ""
                        );
                        if (!glossSide) return 0;
                        if (glossSide.includes(cleanGlossChars) || cleanGlossChars.includes(glossSide)) {
                          return 100;
                        }
                        let hits = 0;
                        for (const ch of new Set(cleanGlossChars)) {
                          if (glossSide.includes(ch)) hits += 1;
                        }
                        return hits / Math.max(1, cleanGlossChars.length);
                      };

                      const aiMarkedIdx = visibleBranches.findIndex((b) => isCurrentContextBranch(b));
                      let bestScoreIdx = -1;
                      let bestScore = 0;
                      visibleBranches.forEach((b, i) => {
                        const sc = scoreBranchMatch(b);
                        if (sc > bestScore) {
                          bestScore = sc;
                          bestScoreIdx = i;
                        }
                      });
                      const aiMarkedScore = aiMarkedIdx >= 0 ? scoreBranchMatch(visibleBranches[aiMarkedIdx]) : 0;
                      const resolvedActiveIdx =
                        bestScoreIdx >= 0 && bestScore >= 0.5 && (aiMarkedIdx < 0 || aiMarkedScore < 0.3)
                          ? bestScoreIdx
                          : aiMarkedIdx;

                      return visibleBranches.map((br, idx) => {
                        const active = idx === resolvedActiveIdx;
                        const cleanBranch = stripContextBadge(br);
                        return (
                          <li
                            key={idx}
                            className={`rounded-xl px-2.5 py-1.5 text-[12.5px] leading-snug flex items-start gap-2 ${
                              active
                                ? "bg-[var(--reader-accent-soft)] text-[var(--reader-ink)] font-medium border border-[var(--reader-accent)]/25"
                                : "text-[var(--reader-muted)]"
                            }`}
                          >
                            <span
                              className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                                active ? "bg-[var(--reader-accent)]" : "bg-[var(--reader-border-strong)]"
                              }`}
                            />
                            <span className="flex-1">{cleanBranch}</span>
                            {active && (
                              <span className="shrink-0 text-[10px] font-semibold text-[var(--reader-accent)] mt-0.5">
                                {isZh ? "当前" : "Here"}
                              </span>
                            )}
                          </li>
                        );
                      });
                    })()}
                  </ul>
                </div>
              )}

              {/* Part 3: Optional common collocations */}
              {(collocations.length > 0 || extraNote) && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--reader-muted)]">
                    {isZh ? "常用连用" : "Common Pairings"}
                  </div>
                  {collocations.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {collocations.map((col, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-lg bg-[var(--reader-surface-2)] text-[12px] text-[var(--reader-ink)]"
                        >
                          {col}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[12px] leading-relaxed text-[var(--reader-muted)]">
                      {extraNote}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Class A with contextual extraNote (proper noun / allusion / pairing note) */}
          {isClassA && extraNote && (
            <div className="rounded-xl bg-[var(--reader-surface-2)]/65 px-3.5 py-2.5">
              <p className="text-[13px] leading-relaxed text-[var(--reader-ink)]">
                {extraNote}
              </p>
            </div>
          )}

          {/* Plain fallback for unstructured non-A notes */}
          {!isClassA && !isClassC && !isClassD && !isSinglePlainNoteClass && rawFallback && (
            <div className="rounded-xl bg-[var(--reader-surface-2)]/65 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[var(--reader-ink)] whitespace-pre-wrap">
              {rawFallback}
            </div>
          )}

          {/* Subtle Note Edit row (refresh icon lives in header like YouTube popup) */}
          {hasLayer2Content && (
            <div className="flex items-center justify-end pt-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  const next = window.prompt(t.popupEditNotePrompt, grammarNote);
                  if (next !== null) onNoteChange(next);
                }}
                className="text-[var(--reader-muted)] hover:text-[var(--reader-ink)] cursor-pointer transition"
              >
                {t.popupEditNote}
              </button>
            </div>
          )}

          {/* Collapsible Base Dictionary Alternatives (POS-scrubbed) */}
          {dictionaries.length > 0 && (
            <div className="pt-2 border-t border-[var(--reader-border)]">
              <button
                type="button"
                onClick={() => setShowDicts((v) => !v)}
                className="w-full flex items-center justify-between text-[11px] font-medium text-[var(--reader-muted)] hover:text-[var(--reader-ink)] cursor-pointer transition"
              >
                <span>{t.popupBaseDictionary}</span>
                <span className="inline-flex items-center gap-1">
                  {onRefreshDictionary && showDicts && (
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        onRefreshDictionary();
                      }}
                      className="underline mr-1"
                    >
                      {fastLoading ? t.popupSearching : t.popupRefreshDictionary}
                    </span>
                  )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${showDicts ? "rotate-180" : ""}`}
                  />
                </span>
              </button>

              {showDicts && (
                <div className="mt-2 space-y-2">
                  {dictionaries.map((dict) => (
                    <div
                      key={dict.source}
                      className="rounded-xl bg-[var(--reader-surface-2)]/55 border border-[var(--reader-border)] p-2.5 space-y-1"
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--reader-muted)]">
                        {dict.label}
                      </div>
                      <div className="space-y-0.5">
                        {dict.entries.slice(0, 4).map((entry, idx) => {
                          const scrubbed = cleanFreeDictMeaning(entry) || stripStrayPos(entry);
                          if (!scrubbed) return null;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => onMeaningChange(scrubbed)}
                              className="w-full text-left rounded-lg px-2 py-1 text-[12px] leading-snug hover:bg-[var(--reader-accent-soft)] transition cursor-pointer"
                            >
                              {scrubbed}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        )}

        {/* Footer: 1 / 2 / 3 / 4 / ✓ Familiarity Grading */}
        {quotaReached && (
          <div className="px-3.5 py-1.5 border-t border-[var(--reader-border)] flex items-center justify-between gap-2 flex-wrap text-[11px] shrink-0">
            <span className="text-[var(--reader-muted)]">
              {isZh ? "今日免费 AI 额度已用完" : "Daily AI limit reached"}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {onUpgradePro && (
                <button
                  type="button"
                  onClick={onUpgradePro}
                  className="px-2 py-0.5 rounded-full bg-[var(--reader-accent)] text-white font-medium cursor-pointer hover:opacity-90 transition"
                >
                  {isZh ? "开通 Pro" : "Pro"}
                </button>
              )}
              {onConfigureApi && (
                <button
                  type="button"
                  onClick={onConfigureApi}
                  className="px-2 py-0.5 rounded-full bg-[var(--reader-surface-2)] text-[var(--reader-ink)] font-medium cursor-pointer hover:opacity-85 transition"
                >
                  {isZh ? "填 API" : "API Key"}
                </button>
              )}
              {onSwitchDictionaryMode && (
                <button
                  type="button"
                  onClick={onSwitchDictionaryMode}
                  className="px-2 py-0.5 rounded-full border border-[var(--reader-border-strong)] text-[var(--reader-muted)] hover:text-[var(--reader-ink)] font-medium cursor-pointer transition"
                >
                  {isZh ? "切词典" : "Dict"}
                </button>
              )}
            </div>
          </div>
        )}
        {!isClassL && (
          <div className="px-3.5 py-2 border-t border-[var(--reader-border)] bg-[var(--reader-surface-2)]/40 shrink-0">
            {statusButtons(false)}
          </div>
        )}
      </div>
    </>
  );
}
