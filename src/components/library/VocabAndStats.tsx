"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  Download,
  EyeOff,
  Filter,
  Headphones,
  Layers,
  Loader2,
  PenLine,
  Search,
  Sparkles,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { LearningTrendCharts, type TrendMetricId } from "@/components/library/LearningTrendCharts";
import { MicroStoryReviewModal } from "@/components/library/MicroStoryReviewModal";
import ProficiencyPanel from "@/components/library/ProficiencyPanel";
import { QuoteLockerModal } from "@/components/library/QuoteLockerModal";
import { SentenceStreamModal } from "@/components/library/SentenceStreamModal";
import { listSavedQuotes } from "@/lib/quoteStore";

import { SrsReviewModal } from "@/components/review/SrsReviewModal";
import type { FsrsCard } from "@/lib/srs/fsrs6";
import {
  fetchCloudLingqHistoryArchive,
  getLingqHistoryArchive,
  importLingqHistoryRawJson,
  isCountedKnownWord,
  LingqLangHistoryArchive,
  UserActivityStats,
} from "@/lib/gamification";
import { UIStrings } from "@/lib/i18n";
import { getSettingsStrings } from "@/lib/i18n-settings";
import {
  isCustomAiReady,
  loadCustomAiConfig,
  loadV2UpgradedSet,
  markV2UpgradedTerms,
  resolveActivePromptTemplate,
} from "@/lib/aiLookupConfig";
import { loadReaderBehavior } from "@/components/settings/SettingsView";
import { LanguageConfig } from "@/lib/languages";
import { bulkImportVocabItems, BulkVocabImportEntry, upsertVocabItem } from "@/lib/storage";
import {
  clearImplicitKnownLocal,
  getImplicitKnownMap,
  revertImplicitKnownStateInSupabase,
} from "@/lib/readingLogic";
import { useUiTheme } from "@/lib/uiTheme";
import { Lesson, LookupResult, UILocale, VocabItem, VocabStatus } from "@/lib/types";

type VocabSubTab = "all" | "phrases" | "srs" | "implicit";

function parseLingqExportFile(fileName: string, rawText: string): BulkVocabImportEntry[] {
  const entries: BulkVocabImportEntry[] = [];
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".json") || rawText.trim().startsWith("{")) {
    const parsed = JSON.parse(rawText) as {
      cards?: Array<{
        term?: string;
        level?: string | number;
        raw_status?: number;
        raw_extended_status?: number | null;
        is_phrase?: boolean;
        meaning?: string;
        fragment?: string;
        srs_due_date?: string | null;
      }>;
      known_words_all?: string[];
      implicit_white_words?: string[];
    };

    if (Array.isArray(parsed.cards)) {
      for (const c of parsed.cards) {
        const term = (c.term || "").trim();
        if (!term) continue;
        let status: VocabStatus = 1;
        const lvl = String(c.level ?? "").toLowerCase();
        if (lvl === "known" || (c.raw_status === 3 && c.raw_extended_status === 3)) {
          status = 5;
        } else if (lvl === "4" || c.raw_status === 3) {
          status = 4;
        } else if (lvl === "3" || c.raw_status === 2) {
          status = 3;
        } else if (lvl === "2" || c.raw_status === 1) {
          status = 2;
        } else {
          status = 1;
        }
        entries.push({
          term,
          is_phrase: Boolean(c.is_phrase),
          status,
          meaning: c.meaning || "",
          context_sentence: c.fragment || "",
          next_review_at: c.srs_due_date || null,
        });
      }
    }

    const knownArrays = [
      ...(Array.isArray(parsed.known_words_all) ? parsed.known_words_all : []),
      ...(Array.isArray(parsed.implicit_white_words) ? parsed.implicit_white_words : []),
    ];
    for (const w of knownArrays) {
      const term = String(w || "").trim();
      if (!term) continue;
      entries.push({ term, status: 5 });
    }
    return entries;
  }

  // Plain text known-words export (comma or newline separated, ignoring # markdown headers)
  for (const line of rawText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    for (const part of trimmed.split(/[,，]/)) {
      const term = part.trim();
      if (term) entries.push({ term, status: 5 });
    }
  }
  return entries;
}

export function VocabListView({
  userId,
  activeLang,
  vocabList,
  vocabMap,
  fsrsCards,
  lessons = [],
  t,
  uiLocale,
  onOpenPocket,
  onUpdateStatus,
  onBulkUpdateStatus,
  onVocabImported,
}: {
  userId?: string;
  activeLang: LanguageConfig;
  vocabList: VocabItem[];
  vocabMap?: Record<string, VocabItem>;
  fsrsCards?: Record<string, FsrsCard>;
  lessons?: readonly Pick<Lesson, "id" | "title" | "content" | "audio_url">[];
  t: UIStrings;
  uiLocale?: UILocale;
  onOpenPocket?: () => void;
  onUpdateStatus: (item: VocabItem, nextStatus: VocabStatus) => Promise<void>;
  onBulkUpdateStatus: (items: VocabItem[], mode: "plus" | "minus" | "known") => Promise<void>;
  onVocabImported?: () => Promise<void>;
}) {
  const { theme } = useUiTheme();
  const s = getSettingsStrings(uiLocale);
  const useZhLabels = uiLocale === "zh-CN" || uiLocale === "zh-TW";
  const [subTab, setSubTab] = useState<VocabSubTab>("all");
  const [query, setQuery] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [sortBy, setSortBy] = useState<"recent" | "alpha" | "status">("recent");
  const [statusFilter, setStatusFilter] = useState<number[]>([1, 2, 3, 4, 5]);
  const [selectedTerms, setSelectedTerms] = useState<Set<string>>(new Set());
  const [reviewOpen, setReviewOpen] = useState(false);
  const [microStoryOpen, setMicroStoryOpen] = useState(false);
  const [sentenceStreamOpen, setSentenceStreamOpen] = useState(false);
  const [quoteLockerOpen, setQuoteLockerOpen] = useState(false);
  const savedQuoteCount = useMemo(
    () => listSavedQuotes(activeLang.code).length,
    [activeLang.code, quoteLockerOpen]
  );

  const [reviewSessionDeck, setReviewSessionDeck] = useState<VocabItem[]>([]);
  const [reviewSessionId, setReviewSessionId] = useState(0);
  const [v2BatchState, setV2BatchState] = useState<{
    running: boolean;
    done: number;
    total: number;
    currentTerm?: string;
    message?: string;
  }>({ running: false, done: 0, total: 0 });
  const v2AbortRef = useRef<AbortController | null>(null);
  const speakAudioRef = useRef<HTMLAudioElement | null>(null);
  const speakUrlRef = useRef<string | null>(null);
  const [importingState, setImportingState] = useState<{
    running: boolean;
    done: number;
    total: number;
    message?: string;
    error?: string;
  }>({ running: false, done: 0, total: 0 });
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const lingqFileInputRef = useRef<HTMLInputElement | null>(null);

  async function handleLingqFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !userId) return;

    setImportingState({ running: true, done: 0, total: 0, message: "", error: "" });
    try {
      const rawText = await file.text();
      const entries = parseLingqExportFile(file.name, rawText);
      if (entries.length === 0) {
        setImportingState({
          running: false,
          done: 0,
          total: 0,
          error: s.vocabNoValidTerms,
        });
        return;
      }

      const res = await bulkImportVocabItems({
        userId,
        languageCode: activeLang.code,
        entries,
        onProgress: (done, total) => {
          setImportingState({ running: true, done, total });
        },
      });

      await onVocabImported?.();
      setImportingState({
        running: false,
        done: res.imported,
        total: res.imported,
        message: s.vocabImportDone(res.imported),
        error: res.failedBatches > 0 ? res.lastError : undefined,
      });
    } catch (err) {
      setImportingState({
        running: false,
        done: 0,
        total: 0,
        error: err instanceof Error ? err.message : "Import failed",
      });
    }
  }

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
        setActionsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const [implicitKnownTick, setImplicitKnownTick] = useState(0);
  const implicitKnownMap = useMemo(() => {
    void implicitKnownTick;
    return userId ? getImplicitKnownMap(userId, activeLang.code) : {};
  }, [userId, activeLang.code, implicitKnownTick]);

  const enrichedVocabList = useMemo(
    () =>
      vocabList.map((v) => {
        const localTs = implicitKnownMap[v.normalized_term];
        if (v.is_implicit_known || (localTs && v.status === 5)) {
          return {
            ...v,
            is_implicit_known: true,
            implicit_known_at: v.implicit_known_at || localTs || v.updated_at || null,
          };
        }
        return v;
      }),
    [vocabList, implicitKnownMap]
  );

  const phrasesList = useMemo(() => enrichedVocabList.filter((v) => v.is_phrase), [enrichedVocabList]);
  const learningList = useMemo(
    () => enrichedVocabList.filter((v) => !v.is_phrase && v.status >= 1 && v.status <= 4),
    [enrichedVocabList]
  );
  const knownList = useMemo(() => enrichedVocabList.filter(isCountedKnownWord), [enrichedVocabList]);
  const implicitKnownList = useMemo(
    () =>
      enrichedVocabList
        .filter((v) => v.is_implicit_known && v.status === 5)
        .slice()
        .sort((a, b) =>
          (b.implicit_known_at || b.updated_at || "").localeCompare(
            a.implicit_known_at || a.updated_at || ""
          )
        ),
    [enrichedVocabList]
  );

  async function handleRevertImplicitKnown(item: VocabItem) {
    if (userId) {
      clearImplicitKnownLocal(userId, activeLang.code, item.normalized_term);
      setImplicitKnownTick((n) => n + 1);
      void revertImplicitKnownStateInSupabase({
        userId,
        lang: activeLang.code,
        normalizedTerm: item.normalized_term,
      });
    }
    await onUpdateStatus({ ...item, is_implicit_known: false }, 1);
  }

  const srsDueList = useMemo(() => {
    const now = Date.now();
    return learningList.slice().sort((a, b) => {
      const ta = a.next_review_at ? Date.parse(a.next_review_at) : 0;
      const tb = b.next_review_at ? Date.parse(b.next_review_at) : 0;
      const dueA = ta <= now ? 0 : 1;
      const dueB = tb <= now ? 0 : 1;
      if (dueA !== dueB) return dueA - dueB;
      return ta - tb;
    });
  }, [learningList]);

  const [page, setPage] = useState(1);
  const PAGE_SIZE = 80;

  const filtered = useMemo(() => {
    const base =
      subTab === "phrases"
        ? phrasesList
        : subTab === "srs"
          ? srsDueList
          : subTab === "implicit"
            ? implicitKnownList
            : enrichedVocabList;
    const q = query.trim().toLowerCase();
    const out = base.filter((v) => {
      if (subTab !== "implicit" && !statusFilter.includes(v.status)) return false;
      if (!q) return true;
      return (
        v.term.toLowerCase().includes(q) ||
        v.meaning.toLowerCase().includes(q) ||
        v.context_sentence.toLowerCase().includes(q)
      );
    });
    if (sortBy === "alpha") out.sort((a, b) => a.term.localeCompare(b.term));
    else if (sortBy === "status") out.sort((a, b) => a.status - b.status);
    return out;
  }, [subTab, phrasesList, srsDueList, implicitKnownList, enrichedVocabList, statusFilter, query, sortBy]);

  useEffect(() => {
    setPage(1);
  }, [subTab, query, statusFilter, sortBy, activeLang.code]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedItems = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  const allChecked =
    pagedItems.length > 0 && pagedItems.every((v) => selectedTerms.has(v.normalized_term));

  function toggleAll() {
    if (allChecked) {
      setSelectedTerms(new Set());
    } else {
      setSelectedTerms(new Set(pagedItems.map((v) => v.normalized_term)));
    }
  }

  function toggleOne(norm: string) {
    setSelectedTerms((prev) => {
      const next = new Set(prev);
      if (next.has(norm)) next.delete(norm);
      else next.add(norm);
      return next;
    });
  }

  const selectedItems = useMemo(
    () => vocabList.filter((v) => selectedTerms.has(v.normalized_term)),
    [vocabList, selectedTerms]
  );

  function exportJsonBackup() {
    const list = selectedItems.length > 0 ? selectedItems : vocabList;
    const payload = {
      exported_at: new Date().toISOString(),
      language: activeLang.code,
      total: list.length,
      items: list,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lektio-${activeLang.code}-vocab-backup.json`;
    a.click();
    URL.revokeObjectURL(url);
    setActionsOpen(false);
  }

  function exportAnkiTsv() {
    const rows = (selectedItems.length > 0 ? selectedItems : filtered).map(
      (v) =>
        `${v.term}\t${v.phonetic ? `${v.phonetic} — ` : ""}${v.meaning}\t${v.context_sentence.replace(/\t|\n/g, " ")}`
    );
    const blob = new Blob([rows.join("\n")], { type: "text/tab-separated-values;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lektio-${activeLang.code}-anki.tsv`;
    a.click();
    URL.revokeObjectURL(url);
    setActionsOpen(false);
  }

  useEffect(() => {
    return () => {
      if (speakAudioRef.current) {
        speakAudioRef.current.pause();
        speakAudioRef.current = null;
      }
      if (speakUrlRef.current) {
        URL.revokeObjectURL(speakUrlRef.current);
        speakUrlRef.current = null;
      }
    };
  }, []);

  async function speakWord(text: string) {
    try {
      if (speakAudioRef.current) {
        speakAudioRef.current.pause();
        speakAudioRef.current = null;
      }
      if (speakUrlRef.current) {
        URL.revokeObjectURL(speakUrlRef.current);
        speakUrlRef.current = null;
      }
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          lang: activeLang.code,
          voice: activeLang.voices[0]?.id,
        }),
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      speakUrlRef.current = url;
      const audio = new Audio(url);
      speakAudioRef.current = audio;
      const cleanup = () => {
        if (speakUrlRef.current === url) {
          URL.revokeObjectURL(url);
          speakUrlRef.current = null;
        }
      };
      audio.onended = cleanup;
      audio.onerror = cleanup;
      audio.play().catch(cleanup);
    } catch {
      // ignore
    }
  }

  function startSrsSession() {
    const limit = Math.max(5, loadReaderBehavior().cardsPerSession || 15);
    const snapshot = srsDueList.slice(0, limit);
    if (snapshot.length === 0) return;
    setReviewSessionDeck(snapshot);
    setReviewSessionId((n) => n + 1);
    setReviewOpen(true);
  }

  async function runVocabV2BatchUpgrade() {
    if (!userId) return;
    if (v2BatchState.running) {
      v2AbortRef.current?.abort();
      v2AbortRef.current = null;
      setV2BatchState((s) => ({ ...s, running: false, currentTerm: undefined }));
      return;
    }

    const cfg = loadCustomAiConfig();
    if (!isCustomAiReady(cfg)) {
      window.alert(s.vocabNeedAiKeyAlert);
      return;
    }

    const upgradedSet = loadV2UpgradedSet(userId, activeLang.code);
    const candidates =
      selectedItems.length > 0
        ? selectedItems
        : learningList
            .filter((v) => v.status >= 1 && v.status <= 3 && !upgradedSet.has(v.normalized_term))
            .slice(0, 30);

    if (candidates.length === 0) {
      window.alert(s.vocabNoPendingUpgradeAlert);
      return;
    }

    const ok = window.confirm(s.vocabConfirmUpgrade(candidates.length));
    if (!ok) return;

    const ctrl = new AbortController();
    v2AbortRef.current = ctrl;
    const promptTemplate = resolveActivePromptTemplate(cfg);
    const notesKey = `lektio_vocab_notes_v1_${userId}_${activeLang.code}`;
    setV2BatchState({
      running: true,
      done: 0,
      total: candidates.length,
      currentTerm: candidates[0]?.term,
      message: "",
    });

    let done = 0;
    try {
      for (const item of candidates) {
        if (ctrl.signal.aborted) break;
        setV2BatchState((s) => ({ ...s, currentTerm: item.term }));
        try {
          const res = await fetch("/api/lookup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: ctrl.signal,
            body: JSON.stringify({
              term: item.term,
              sentence: item.context_sentence || item.term,
              targetLang: activeLang.code,
              uiLocale: uiLocale || "zh-CN",
              mode: "ai",
              customAi: {
                baseUrl: cfg.baseUrl,
                apiKey: cfg.apiKey,
                model: cfg.model,
                promptTemplate,
              },
            }),
          });
          if (ctrl.signal.aborted) break;
          if (res.ok) {
            const data: LookupResult = await res.json();
            if (!data.skip && data.meaning) {
              await upsertVocabItem(userId, {
                language_code: activeLang.code,
                term: item.term,
                normalized_term: item.normalized_term,
                is_phrase: item.is_phrase,
                status: item.status,
                meaning: data.meaning.trim(),
                phonetic: (data.phonetic || item.phonetic || "").trim(),
                context_sentence: item.context_sentence,
              });
              if (data.grammarNote && typeof window !== "undefined") {
                try {
                  const raw = window.localStorage.getItem(notesKey);
                  const map: Record<string, string> = raw ? JSON.parse(raw) : {};
                  map[item.normalized_term] = data.grammarNote.trim();
                  window.localStorage.setItem(notesKey, JSON.stringify(map));
                } catch {
                  // ignore
                }
              }
              markV2UpgradedTerms(userId, activeLang.code, [item.normalized_term]);
            }
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") break;
        }
        done++;
        setV2BatchState((s) => ({ ...s, done }));
        if (done < candidates.length && !ctrl.signal.aborted) {
          await new Promise((r) => setTimeout(r, 750));
        }
      }
      await onVocabImported?.();
      setV2BatchState({
        running: false,
        done,
        total: candidates.length,
        message: s.vocabUpgradeDone(done),
      });
    } finally {
      if (v2AbortRef.current === ctrl) {
        v2AbortRef.current = null;
        setV2BatchState((s) => ({ ...s, running: false, currentTerm: undefined }));
      }
    }
  }

  return (
    <section className="space-y-5 pt-1">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <CountryFlag langCode={activeLang.code} size={28} />
          <div>
            <div className="flex items-baseline gap-2.5">
              <h1 className={`text-2xl font-bold tracking-tight ${theme.headingText}`}>
                {useZhLabels ? "词库与复习" : t.navVocab}
              </h1>
              <span className={`text-[11px] font-bold uppercase tracking-widest ${theme.mutedText}`}>
                / VOCABULARY & REVIEW · {activeLang.nativeName}
              </span>
            </div>
            <p className={`text-xs mt-0.5 tabular-nums ${theme.mutedText}`}>
              {useZhLabels
                ? `共 ${vocabList.length.toLocaleString()} 条记录 · 在学 ${learningList.length.toLocaleString()} · 已掌握 ${knownList.length.toLocaleString()}`
                : `${vocabList.length.toLocaleString()} entries · ${learningList.length.toLocaleString()} active · ${knownList.length.toLocaleString()} known`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {userId && (
            <>
              <input
                ref={lingqFileInputRef}
                type="file"
                accept=".json,.txt"
                onChange={handleLingqFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={importingState.running}
                onClick={() => lingqFileInputRef.current?.click()}
                className="h-9 px-3.5 rounded-xl border border-emerald-200 bg-emerald-50/80 hover:bg-emerald-100/80 disabled:opacity-50 text-xs font-semibold text-emerald-900 inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                {importingState.running ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {importingState.running
                  ? s.vocabImporting(importingState.done, importingState.total || "...")
                  : useZhLabels
                    ? "导入完整词卡"
                    : "Import Cards"}
              </button>
            </>
          )}
          {v2BatchState.running && (
            <button
              type="button"
              onClick={runVocabV2BatchUpgrade}
              className="h-9 px-3.5 rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {s.vocabStopUpgrade(v2BatchState.done, v2BatchState.total)}
            </button>
          )}
          <button
            type="button"
            onClick={exportAnkiTsv}
            className="h-9 px-3.5 rounded-xl border border-stone-200/90 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {s.vocabExportAnki}
          </button>
          <button
            type="button"
            onClick={exportJsonBackup}
            className="h-9 px-3.5 rounded-xl border border-stone-200/90 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {s.vocabBackupJson}
          </button>
        </div>
      </div>

      {/* Modern 4-Card Contextual Review Studio (Single Home for Story / Stream / Sentences / Quotes) */}
      {vocabMap && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() => setMicroStoryOpen(true)}
            className={`group text-left rounded-2xl p-4.5 border transition hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between gap-3 ${theme.divider} ${theme.card}`}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className={`w-9 h-9 rounded-xl inline-flex items-center justify-center ${theme.subCard} ${theme.accentText}`}>
                  <BookOpen className="w-4.5 h-4.5" />
                </span>
                <span className={`text-[11px] font-semibold tabular-nums ${theme.mutedText}`}>
                  {useZhLabels ? `${learningList.length} 个在学词` : `${learningList.length} active`}
                </span>
              </div>
              <div>
                <div className={`text-[15px] font-bold tracking-tight ${theme.headingText}`}>
                  {useZhLabels ? "微故事" : "Micro-Story"}
                </div>
                <p className={`text-xs leading-relaxed mt-1 ${theme.mutedText}`}>
                  {useZhLabels
                    ? "把近期生词编成一篇 2 分钟短文，在故事里自然记住。"
                    : "Weave your recent words into a 2-minute story for effortless recall."}
                </p>
              </div>
            </div>
            <div className={`inline-flex items-center gap-1 text-xs font-semibold ${theme.accentText} group-hover:translate-x-0.5 transition`}>
              <span>{useZhLabels ? "生成一篇故事" : "Generate story"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSentenceStreamOpen(true)}
            className={`group text-left rounded-2xl p-4.5 border transition hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between gap-3 ${theme.divider} ${theme.card}`}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className={`w-9 h-9 rounded-xl inline-flex items-center justify-center ${theme.subCard} text-sky-500`}>
                  <Headphones className="w-4.5 h-4.5" />
                </span>
                <span className={`text-[11px] font-semibold ${theme.mutedText}`}>
                  {useZhLabels ? "原声例句" : "Real Audio"}
                </span>
              </div>
              <div>
                <div className={`text-[15px] font-bold tracking-tight ${theme.headingText}`}>
                  {useZhLabels ? "原声刷句" : "Sentence Stream"}
                </div>
                <p className={`text-xs leading-relaxed mt-1 ${theme.mutedText}`}>
                  {useZhLabels
                    ? "只挑「只差这 1 个词就全懂」的真实原声句，边听边过。"
                    : "Real sentences where every surrounding word is already known."}
                </p>
              </div>
            </div>
            <div className={`inline-flex items-center gap-1 text-xs font-semibold ${theme.accentText} group-hover:translate-x-0.5 transition`}>
              <span>{useZhLabels ? "开始刷句" : "Start listening"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenPocket?.()}
            disabled={!onOpenPocket}
            className={`group text-left rounded-2xl p-4.5 border transition hover:-translate-y-0.5 cursor-pointer disabled:opacity-50 flex flex-col justify-between gap-3 ${theme.divider} ${theme.card}`}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className={`w-9 h-9 rounded-xl inline-flex items-center justify-center ${theme.subCard} text-amber-500`}>
                  <PenLine className="w-4.5 h-4.5" />
                </span>
                <span className={`text-[11px] font-semibold ${theme.mutedText}`}>
                  {useZhLabels ? "主动输出" : "Active Use"}
                </span>
              </div>
              <div>
                <div className={`text-[15px] font-bold tracking-tight ${theme.headingText}`}>
                  {useZhLabels ? "随手造句" : "Sentence Builder"}
                </div>
                <p className={`text-xs leading-relaxed mt-1 ${theme.mutedText}`}>
                  {useZhLabels
                    ? "用刚眼熟的词写一句自己的话，把看懂变成真正会用。"
                    : "Write one quick line with words you just recognized to lock them in."}
                </p>
              </div>
            </div>
            <div className={`inline-flex items-center gap-1 text-xs font-semibold ${theme.accentText} group-hover:translate-x-0.5 transition`}>
              <span>{useZhLabels ? "去写一句" : "Write a line"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setQuoteLockerOpen(true)}
            className={`group text-left rounded-2xl p-4.5 border transition hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between gap-3 ${theme.divider} ${theme.card}`}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className={`w-9 h-9 rounded-xl inline-flex items-center justify-center ${theme.subCard} text-emerald-600`}>
                  <Bookmark className="w-4.5 h-4.5" />
                </span>
                <span className={`text-[11px] font-semibold tabular-nums ${theme.mutedText}`}>
                  {useZhLabels ? `${savedQuoteCount} 条收藏` : `${savedQuoteCount} saved`}
                </span>
              </div>
              <div>
                <div className={`text-[15px] font-bold tracking-tight ${theme.headingText}`}>
                  {useZhLabels ? "好句收藏" : "Saved Quotes"}
                </div>
                <p className={`text-xs leading-relaxed mt-1 ${theme.mutedText}`}>
                  {useZhLabels
                    ? "阅读时顺手存下的地道原句，随时回听复读。"
                    : "Natural sentences you bookmarked while reading, ready to replay."}
                </p>
              </div>
            </div>
            <div className={`inline-flex items-center gap-1 text-xs font-semibold ${theme.accentText} group-hover:translate-x-0.5 transition`}>
              <span>{useZhLabels ? "打开语录库" : "Open quotes"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </button>
        </div>
      )}

      {/* LingQ Import Progress / Result Banner */}
      {(importingState.running || importingState.message || importingState.error) && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs space-y-2 ${
            importingState.error
              ? "bg-red-50 border-red-200 text-red-800"
              : "bg-emerald-50/70 border-emerald-200/80 text-emerald-900"
          }`}
        >
          <div className="flex items-center justify-between gap-2 font-semibold">
            <span>
              {importingState.running
                ? s.vocabSyncingBanner(importingState.done, importingState.total)
                : importingState.error || importingState.message}
            </span>
            {!importingState.running && (
              <button
                type="button"
                onClick={() => setImportingState({ running: false, done: 0, total: 0 })}
                className="opacity-60 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {importingState.running && importingState.total > 0 && (
            <div className="h-1.5 w-full rounded-full bg-emerald-200/70 overflow-hidden">
              <div
                className="h-full bg-emerald-600 transition-all duration-200"
                style={{
                  width: `${Math.min(100, Math.round((importingState.done / importingState.total) * 100))}%`,
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* Sub-Tabs & Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-200/80">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-stone-100/90">
          {(
            [
              { id: "all", label: s.vocabTabAll(vocabList.length) },
              { id: "phrases", label: s.vocabTabPhrases(phrasesList.length) },
              { id: "srs", label: s.vocabTabLearning(learningList.length) },
              {
                id: "implicit",
                label: useZhLabels
                  ? `最近自动标熟 (${implicitKnownList.length})`
                  : `Auto-known (${implicitKnownList.length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer tabular-nums ${
                subTab === tab.id
                  ? "bg-white text-stone-950 shadow-2xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div ref={toolbarRef} className="flex flex-wrap items-center gap-2 relative">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={s.vocabSearchPlaceholder}
              className="h-9 w-48 sm:w-56 ps-8 pe-3 rounded-xl border border-stone-200 bg-white text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-stone-400 transition"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setFilterOpen((v) => !v);
              setActionsOpen(false);
            }}
            className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
              filterOpen
                ? "bg-stone-950 text-white border-stone-950"
                : "bg-white border-stone-200 text-stone-700 hover:bg-stone-50"
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            {s.vocabFiltersBtn}
          </button>

          <button
            type="button"
            onClick={() => {
              setActionsOpen((v) => !v);
              setFilterOpen(false);
            }}
            className="h-9 px-3 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 inline-flex items-center gap-1 transition cursor-pointer"
          >
            {s.vocabMoreActionsBtn}
            <ChevronDown className="w-3.5 h-3.5" />
          </button>

          {/* Filters Popover */}
          {filterOpen && (
            <div className="absolute end-0 top-11 w-72 bg-white border border-stone-200/90 rounded-2xl shadow-xl p-4 z-40 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-stone-900">
                  {s.vocabFiltersHeading}
                </span>
                <button
                  type="button"
                  onClick={() => setFilterOpen(false)}
                  className="text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                  {s.vocabSortByLabel}
                </label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as "recent" | "alpha" | "status")}
                  className="w-full h-8 px-2.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-800 focus:outline-none focus:border-stone-400"
                >
                  <option value="recent">{s.vocabSortRecent}</option>
                  <option value="alpha">{s.vocabSortAlpha}</option>
                  <option value="status">{s.vocabSortStatus}</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold text-stone-500">
                  {s.vocabStatusFilterLabel}
                </span>
                {(
                  [
                    { val: 1, label: s.vocabStatus1 },
                    { val: 2, label: s.vocabStatus2 },
                    { val: 3, label: s.vocabStatus3 },
                    { val: 4, label: s.vocabStatus4 },
                    { val: 5, label: s.vocabStatus5 },
                    { val: -1, label: s.vocabStatusIgnored },
                  ] as const
                ).map((st) => (
                  <label
                    key={st.val}
                    className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={statusFilter.includes(st.val)}
                      onChange={(e) =>
                        setStatusFilter((prev) =>
                          e.target.checked ? [...prev, st.val] : prev.filter((x) => x !== st.val)
                        )
                      }
                      className="accent-stone-900"
                    />
                    <span>{st.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Bulk More Actions Popover */}
          {actionsOpen && (
            <div className="absolute end-0 top-11 w-60 bg-white border border-stone-200/90 rounded-2xl shadow-xl p-1.5 z-40 text-xs font-medium text-stone-700">
              <button
                type="button"
                disabled={selectedItems.length === 0}
                onClick={async () => {
                  await onBulkUpdateStatus(selectedItems, "plus");
                  setActionsOpen(false);
                }}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
              >
                {s.vocabBulkPlus(selectedItems.length)}
              </button>
              <button
                type="button"
                disabled={selectedItems.length === 0}
                onClick={async () => {
                  await onBulkUpdateStatus(selectedItems, "minus");
                  setActionsOpen(false);
                }}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
              >
                {s.vocabBulkMinus(selectedItems.length)}
              </button>
              <button
                type="button"
                disabled={selectedItems.length === 0}
                onClick={async () => {
                  await onBulkUpdateStatus(selectedItems, "known");
                  setActionsOpen(false);
                }}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-40 cursor-pointer"
              >
                {s.vocabBulkKnown(selectedItems.length)}
              </button>
              <div className="my-1 h-px bg-stone-100" />
              <button
                type="button"
                onClick={() => {
                  setActionsOpen(false);
                  void runVocabV2BatchUpgrade();
                }}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-blue-50 hover:text-blue-700 flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {v2BatchState.running
                    ? s.vocabStopUpgrade(v2BatchState.done, v2BatchState.total)
                    : selectedItems.length > 0
                      ? s.vocabUpgradeSelected(selectedItems.length)
                      : s.vocabUpgradeBatch}
                </span>
              </button>
              <button
                type="button"
                onClick={exportAnkiTsv}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-stone-50 cursor-pointer"
              >
                {s.vocabBulkExportAnki(selectedItems.length || filtered.length)}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Vocabulary Table */}
      {filtered.length === 0 ? (
        <div className="bg-[#fafaf9] border border-dashed border-stone-300/90 rounded-2xl p-12 text-center space-y-2">
          <p className="text-sm font-medium text-stone-600">{t.clickWordHint}</p>
          <p className="text-xs text-stone-400">
            {s.vocabEmptyHint}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {/* Column Header */}
          <div className="hidden md:grid grid-cols-12 gap-3 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-400">
            <div className="col-span-3 flex items-center gap-3">
              <input
                type="checkbox"
                checked={allChecked}
                onChange={toggleAll}
                className="accent-stone-900 cursor-pointer"
              />
              <span>{s.vocabColTerm}</span>
            </div>
            <div className="col-span-3">{s.vocabColMeaning}</div>
            <div className="col-span-3">{s.vocabColSource}</div>
            <div className="col-span-3 text-right">{s.vocabColStatus}</div>
          </div>

          {pagedItems.map((item) => {
            const checked = selectedTerms.has(item.normalized_term);
            return (
              <div
                key={item.normalized_term}
                className={`grid grid-cols-1 md:grid-cols-12 gap-3 items-center bg-white border rounded-2xl px-4 py-3.5 transition ${
                  checked
                    ? "border-stone-400 bg-[#fafaf9]"
                    : "border-stone-200/85 hover:border-stone-300"
                }`}
              >
                {/* Checkbox + Term + Tags */}
                <div className="md:col-span-3 flex items-start gap-3 min-w-0">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleOne(item.normalized_term)}
                    className="mt-1 accent-stone-900 cursor-pointer"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-serif font-bold text-[15px] text-stone-950 truncate">
                        {item.term}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakWord(item.term)}
                        aria-label={s.vocabSpeakAria}
                        className="p-1 rounded-full text-stone-400 hover:text-stone-900 hover:bg-stone-100 transition cursor-pointer shrink-0"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {item.is_phrase && (
                        <span className="px-2 py-0.5 rounded-md bg-stone-100 text-[10px] font-semibold text-stone-600">
                          {s.vocabPhraseBadge}
                        </span>
                      )}
                      {item.is_implicit_known && item.status === 5 && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-[10px] font-semibold text-emerald-700">
                          {useZhLabels ? "自动标熟" : "Auto-known"}
                        </span>
                      )}
                      {item.phonetic && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-[10px] font-mono text-emerald-700">
                          {item.phonetic}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Meaning */}
                <div className="md:col-span-3 text-xs font-medium text-stone-700 line-clamp-2 leading-relaxed">
                  {item.meaning || <span className="text-stone-300">—</span>}
                </div>

                {/* Source Text */}
                <div
                  dir={activeLang.rtl ? "rtl" : "ltr"}
                  className="md:col-span-3 text-xs italic text-stone-500 line-clamp-2 leading-relaxed"
                >
                  {item.context_sentence ? `“${item.context_sentence}”` : "—"}
                </div>

                {/* 6 Circular LingQ Status Controls + one-click revert for auto-known */}
                <div className="md:col-span-3 flex flex-wrap items-center md:justify-end gap-1">
                  {item.is_implicit_known && item.status === 5 && (
                    <button
                      type="button"
                      onClick={() => handleRevertImplicitKnown(item)}
                      className="px-2 py-1 me-1 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-[11px] font-semibold text-stone-700 transition cursor-pointer"
                    >
                      {useZhLabels ? "改回学习中" : "To learning"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onUpdateStatus(item, -1)}
                    title={s.vocabIgnoreTitle}
                    className={`w-7 h-7 rounded-full flex items-center justify-center border transition cursor-pointer ${
                      item.status === -1
                        ? "bg-stone-900 text-white border-stone-900"
                        : "bg-white text-stone-400 border-stone-200 hover:bg-stone-100"
                    }`}
                  >
                    <EyeOff className="w-3 h-3" />
                  </button>
                  {([1, 2, 3, 4] as VocabStatus[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => onUpdateStatus(item, lvl)}
                      className={`w-7 h-7 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                        item.status === lvl
                          ? "bg-[#bce4c6] text-[#13361f] border-[#68be84]"
                          : "bg-white text-stone-600 border-stone-200 hover:bg-stone-50"
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => onUpdateStatus(item, 5)}
                    title={s.vocabKnownTitle}
                    className={`w-7 h-7 rounded-full flex items-center justify-center border transition cursor-pointer ${
                      item.status === 5
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-white text-stone-500 border-stone-200 hover:bg-emerald-50 hover:text-emerald-700"
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-3 px-1 text-xs text-stone-600">
              <span>
                {s.vocabPagingInfo(
                  (safePage - 1) * PAGE_SIZE + 1,
                  Math.min(safePage * PAGE_SIZE, filtered.length),
                  filtered.length,
                  PAGE_SIZE
                )}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 disabled:opacity-40 font-semibold cursor-pointer"
                >
                  {s.vocabPrevPage}
                </button>
                <span className="font-semibold tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 disabled:opacity-40 font-semibold cursor-pointer"
                >
                  {s.vocabNextPage}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Full 4-Mode SRS Review Modal (snapshot deck prevents mid-session card skipping) */}
      <SrsReviewModal
        key={`srs-session-${reviewSessionId}`}
        open={reviewOpen}
        deck={reviewSessionDeck}
        allVocab={vocabList}
        uiLocale={uiLocale}
        onSpeak={speakWord}
        onRate={onUpdateStatus}
        onClose={() => setReviewOpen(false)}
      />

      {vocabMap && (
        <>
          <MicroStoryReviewModal
            key={`vocab-story-${activeLang.code}`}
            open={microStoryOpen}
            onClose={() => setMicroStoryOpen(false)}
            userId={userId || "anon"}
            langCode={activeLang.code}
            uiLocale={uiLocale || "zh-CN"}
            vocabMap={vocabMap}
            fsrsCards={fsrsCards}
          />
          <SentenceStreamModal
            key={`vocab-stream-${activeLang.code}-${sentenceStreamOpen ? 1 : 0}`}
            open={sentenceStreamOpen}
            onClose={() => setSentenceStreamOpen(false)}
            userId={userId || "anon"}
            langCode={activeLang.code}
            uiLocale={uiLocale || "zh-CN"}
            vocabMap={vocabMap}
            fsrsCards={fsrsCards}
            lessons={lessons}
          />
          <QuoteLockerModal
            key={`vocab-quotes-${activeLang.code}-${quoteLockerOpen ? 1 : 0}`}
            open={quoteLockerOpen}
            onClose={() => setQuoteLockerOpen(false)}
            langCode={activeLang.code}
            uiLocale={uiLocale || "zh-CN"}
            onSpeak={speakWord}
          />
        </>
      )}
    </section>
  );
}

export function StatsView({
  userId,
  activeLang,
  activity,
  knownCount,
  learningCount = 0,
  t,
  uiLocale,
  initialMetric,
  onHistoryImported,
  onRecommendLifeLesson,
}: {
  userId?: string;
  activeLang: LanguageConfig;
  activity: UserActivityStats;
  knownCount: number;
  learningCount?: number;
  weightScore?: number;
  t: UIStrings;
  uiLocale?: UILocale;
  initialMetric?: TrendMetricId;
  onHistoryImported?: () => void;
  onRecommendLifeLesson?: () => void;
}) {
  const { theme } = useUiTheme();
  const s = getSettingsStrings(uiLocale);
  const useZhLabels = uiLocale === "zh-CN" || uiLocale === "zh-TW";
  const [archive, setArchive] = useState<LingqLangHistoryArchive | null>(() =>
    userId ? getLingqHistoryArchive(userId, activeLang.code) : null
  );
  const [historyRefreshTick, setHistoryRefreshTick] = useState(0);
  const [importNotice, setImportNotice] = useState<{ msg?: string; err?: string }>({});
  const historyInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setArchive(userId ? getLingqHistoryArchive(userId, activeLang.code) : null);
    if (!userId) return;
    let active = true;
    void fetchCloudLingqHistoryArchive(userId, activeLang.code).then(
      ({ archive: cloudArchive, coinsUpdated }) => {
        if (!active || !cloudArchive) return;
        setArchive(cloudArchive);
        if (coinsUpdated) {
          onHistoryImported?.();
        }
      }
    );
    return () => {
      active = false;
    };
  }, [userId, activeLang.code, onHistoryImported]);

  async function handleHistoryFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !userId) return;
    try {
      const raw = await file.text();
      const res = importLingqHistoryRawJson(userId, raw);
      setArchive(getLingqHistoryArchive(userId, activeLang.code));
      setHistoryRefreshTick((n) => n + 1);
      onHistoryImported?.();
      setImportNotice({
        msg: s.statsHistoryImported(
          res.importedLangs.length,
          res.importedLangs.join(", "),
          res.totalStudyHours,
          res.totalReadWords
        ),
      });
    } catch (err) {
      setImportNotice({
        err: err instanceof Error ? err.message : s.statsHistoryParseFailed,
      });
    }
  }

  const formatYM = (period: string) => {
    const clean = period.replace(/\//g, "-").trim();
    const parts = clean.split("-");
    if (parts.length >= 2) return `${parts[0]}-${parts[1].padStart(2, "0")}`;
    return clean;
  };

  const [selectedMetric, setSelectedMetric] = useState<TrendMetricId | undefined>(initialMetric);
  useEffect(() => {
    if (initialMetric) setSelectedMetric(initialMetric);
  }, [initialMetric]);

  return (
    <div className={`${theme.isDark ? "bg-[#0B121C]/40" : theme.id === "mint" ? "bg-[#F6F7F9]" : ""} -mx-3 sm:-mx-4 px-3 sm:px-6 pt-5 pb-10 rounded-3xl`}>
      <section className="space-y-5 max-w-5xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CountryFlag langCode={activeLang.code} size={26} />
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className={`font-serif text-2xl font-bold tracking-tight ${theme.headingText}`}>
                {useZhLabels ? "能力与统计" : "Proficiency & Stats"}
              </h1>
              <span className={`text-[11px] font-bold uppercase tracking-widest ${theme.mutedText}`}>
                / LEARNING PROFILE · {activeLang.nativeName}
              </span>
            </div>
          </div>

          {userId && (
            <>
              <input
                ref={historyInputRef}
                type="file"
                accept=".json"
                onChange={handleHistoryFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => historyInputRef.current?.click()}
                className="h-9 px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/75 shadow-[0_1px_2px_rgba(15,23,42,0.04)] text-xs font-medium text-slate-600 inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-slate-400" />
                {useZhLabels ? "导入数据" : s.statsImportHistoryBtn}
              </button>
            </>
          )}
        </div>

        {(importNotice.msg || importNotice.err) && (
          <div
            className={`rounded-2xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${
              importNotice.err
                ? "bg-red-50 text-red-700"
                : `${theme.card} ${theme.accentText}`
            }`}
          >
            <span>{importNotice.err || importNotice.msg}</span>
            <button
              type="button"
              onClick={() => setImportNotice({})}
              className="opacity-60 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Lektio 2.0 2x2 Proficiency Bento Dashboard (Sole Home for Proficiency & Calibration) */}
        <ProficiencyPanel
          userId={userId}
          langCode={activeLang.code}
          langNativeName={activeLang.nativeName}
          useZhLabels={useZhLabels}
          activeLearningCount={learningCount}
          graduatedCount={knownCount}
          onRecommendLifeLesson={onRecommendLifeLesson}
        />

        {/* Unified Input Trends + Daily & Historical Drill-Down */}
        <LearningTrendCharts
          userId={userId || ""}
          langCode={activeLang.code}
          t={t}
          uiLocale={uiLocale}
          initialMetric={selectedMetric}
          refreshKey={historyRefreshTick}
          wpm={archive?.wpm}
          streakDays={activity.streakDays}
          todayCoins={activity.todayCoins}
          dailyGoal={activity.dailyGoal}
        />

        {/* Compact 4-Column Lifetime Milestones Strip */}
        {archive && (
          <div className={`rounded-3xl p-5 sm:p-6 space-y-4 ${theme.card}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-baseline gap-2.5">
                <h2 className={`text-[15px] font-bold tracking-tight ${theme.headingText}`}>
                  {useZhLabels ? "生涯累计里程碑" : "Lifetime Milestones"}
                </h2>
                <span className={`text-[11px] font-medium ${theme.mutedText}`}>
                  {s.statsArchiveSnapshot(formatYM(archive.exportedAt.slice(0, 7)))}
                </span>
              </div>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${theme.accentPill}`}>
                {archive.wpm} WPM
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className={`rounded-2xl px-4 py-3.5 ${theme.subCard}`}>
                <div className={`text-[11px] font-medium ${theme.mutedText}`}>
                  {s.statsTotalStudyTime}
                </div>
                <div className={`text-2xl leading-none font-extrabold tracking-tight mt-2 tabular-nums ${theme.headingText}`}>
                  {archive.studyHours.toLocaleString()}h
                </div>
                <div className={`text-[10.5px] mt-1.5 tabular-nums ${theme.mutedText}`}>
                  {s.statsReadListenSplit(archive.readingHours, archive.listeningHours)}
                </div>
              </div>

              <div className={`rounded-2xl px-4 py-3.5 ${theme.subCard}`}>
                <div className={`text-[11px] font-medium ${theme.mutedText}`}>
                  {s.statsTotalWordsRead}
                </div>
                <div className={`text-2xl leading-none font-extrabold tracking-tight mt-2 tabular-nums ${theme.headingText}`}>
                  {archive.readWords.toLocaleString()}
                </div>
                <div className={`text-[10.5px] mt-1.5 ${theme.mutedText}`}>
                  {useZhLabels ? "真实累计阅读输入" : "Total words read"}
                </div>
              </div>

              <div className={`rounded-2xl px-4 py-3.5 ${theme.subCard}`}>
                <div className={`text-[11px] font-medium ${theme.mutedText}`}>
                  {s.statsTotalListening}
                </div>
                <div className={`text-2xl leading-none font-extrabold tracking-tight mt-2 tabular-nums ${theme.headingText}`}>
                  {archive.listeningHours.toLocaleString()}h
                </div>
                <div className={`text-[10.5px] mt-1.5 ${theme.mutedText}`}>
                  {useZhLabels ? "沉浸听力累计" : "Total audio input"}
                </div>
              </div>

              <div className={`rounded-2xl px-4 py-3.5 ${theme.subCard}`}>
                <div className={`text-[11px] font-medium ${theme.mutedText}`}>
                  {useZhLabels ? "平均阅读速度" : "Reading Speed"}
                </div>
                <div className={`text-2xl leading-none font-extrabold tracking-tight mt-2 tabular-nums ${theme.headingText}`}>
                  {archive.wpm} <span className="text-xs font-semibold opacity-65">WPM</span>
                </div>
                <div className={`text-[10.5px] mt-1.5 ${theme.mutedText}`}>
                  {useZhLabels ? "词 / 分钟" : "Words per minute"}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className={`rounded-2xl p-6 text-xs ${theme.card} ${theme.bodyText}`}>
          <div className={`font-semibold flex items-center gap-1.5 text-[14px] mb-3 ${theme.headingText}`}>
            <Sparkles className={`w-3.5 h-3.5 ${theme.accentText}`} />
            <span>{s.statsRulesTitle}</span>
          </div>
          <ul className="divide-y divide-slate-100 leading-relaxed">
            <li className="py-2.5 first:pt-0 last:pb-0">{s.statsRule1}</li>
            <li className="py-2.5 first:pt-0 last:pb-0">{s.statsRule2}</li>
            <li className="py-2.5 first:pt-0 last:pb-0">{s.statsRule3}</li>
            <li className="py-2.5 first:pt-0 last:pb-0">{s.statsRule4}</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
