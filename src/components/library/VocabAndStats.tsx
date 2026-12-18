"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Download,
  EyeOff,
  Filter,
  Flame,
  Layers,
  Loader2,
  Search,
  Sparkles,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { LearningTrendCharts } from "@/components/library/LearningTrendCharts";
import { SrsReviewModal } from "@/components/review/SrsReviewModal";
import {
  getLingqHistoryArchive,
  importLingqHistoryRawJson,
  LingqLangHistoryArchive,
  UserActivityStats,
} from "@/lib/gamification";
import { getLanguageLevelInfo, PROFICIENCY_PROFILES } from "@/lib/proficiency";
import { UIStrings } from "@/lib/i18n";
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
import { LookupResult, UILocale, VocabItem, VocabStatus } from "@/lib/types";

type VocabSubTab = "all" | "phrases" | "srs";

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
  t,
  uiLocale,
  onUpdateStatus,
  onBulkUpdateStatus,
  onVocabImported,
}: {
  userId?: string;
  activeLang: LanguageConfig;
  vocabList: VocabItem[];
  t: UIStrings;
  uiLocale?: UILocale;
  onUpdateStatus: (item: VocabItem, nextStatus: VocabStatus) => Promise<void>;
  onBulkUpdateStatus: (items: VocabItem[], mode: "plus" | "minus" | "known") => Promise<void>;
  onVocabImported?: () => Promise<void>;
}) {
  const isZh = uiLocale === "zh-CN" || uiLocale === "zh-TW";
  const [subTab, setSubTab] = useState<VocabSubTab>("all");
  const [query, setQuery] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [sortBy, setSortBy] = useState<"recent" | "alpha" | "status">("recent");
  const [statusFilter, setStatusFilter] = useState<number[]>([1, 2, 3, 4, 5]);
  const [selectedTerms, setSelectedTerms] = useState<Set<string>>(new Set());
  const [reviewOpen, setReviewOpen] = useState(false);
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
          error: isZh ? "未在文件中识别到有效词条。" : "No valid terms found in file.",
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
        message: isZh
          ? `导入完成！已同步 ${res.imported.toLocaleString()} 条 LingQ 词汇到当前云端账号。`
          : `Imported ${res.imported.toLocaleString()} LingQ terms into your account!`,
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

  const phrasesList = useMemo(() => vocabList.filter((v) => v.is_phrase), [vocabList]);
  const learningList = useMemo(
    () => vocabList.filter((v) => v.status >= 1 && v.status <= 4),
    [vocabList]
  );
  const knownList = useMemo(() => vocabList.filter((v) => v.status === 5), [vocabList]);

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
  const [showLevelTable, setShowLevelTable] = useState(false);
  const PAGE_SIZE = 80;
  const levelInfo = useMemo(
    () => getLanguageLevelInfo(activeLang.code, knownList.length),
    [activeLang.code, knownList.length]
  );

  const filtered = useMemo(() => {
    const base =
      subTab === "phrases" ? phrasesList : subTab === "srs" ? srsDueList : vocabList;
    const q = query.trim().toLowerCase();
    const out = base.filter((v) => {
      if (!statusFilter.includes(v.status)) return false;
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
  }, [subTab, phrasesList, srsDueList, vocabList, statusFilter, query, sortBy]);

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
      window.alert(
        isZh
          ? "请先前往「设置 → ✨ AI 翻译 API 与模板」填入你的 API Key 并启用自定义 AI。"
          : "Please configure your API Key in Settings -> Custom AI & Prompt first."
      );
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
      window.alert(
        isZh
          ? "当前没有待升级的 Status 1–3 黄词（或请勾选想重新生成的词条）。"
          : "No pending Status 1–3 words to upgrade (or select specific words first)."
      );
      return;
    }

    const ok = window.confirm(
      isZh
        ? `即将按你的 V2.0 模板批量升级 ${candidates.length} 个词条的释义与 Notes，是否开始？`
        : `Upgrade ${candidates.length} terms using your V2.0 AI prompt template?`
    );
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
        message: isZh
          ? `已完成 ${done} 个词条的 V2.0 模板升级！`
          : `Upgraded ${done} terms with your V2.0 template!`,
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
          <CountryFlag langCode={activeLang.code} size={26} />
          <div>
            <h1 className="font-serif text-2xl font-bold text-stone-950 tracking-tight">
              {t.navVocab} · {activeLang.nativeName}
            </h1>
            <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
              {isZh
                ? `共 ${vocabList.length} 条记录 · 学习中 ${learningList.length} · 已掌握 ${knownList.length}`
                : `${vocabList.length} terms · ${learningList.length} learning · ${knownList.length} known`}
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
                  ? isZh
                    ? `导入中 ${importingState.done}/${importingState.total || "..."}`
                    : `Importing ${importingState.done}/${importingState.total || "..."}`
                  : isZh
                    ? "导入 LingQ 词库"
                    : "Import LingQ"}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={runVocabV2BatchUpgrade}
            className={`h-9 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
              v2BatchState.running
                ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                : "border-blue-200 bg-[#edf4ff] hover:bg-[#ddeaff] text-[#1d4ed8]"
            }`}
          >
            {v2BatchState.running ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {v2BatchState.running
              ? isZh
                ? `停止升级 (${v2BatchState.done}/${v2BatchState.total})`
                : `Stop Upgrade (${v2BatchState.done}/${v2BatchState.total})`
              : isZh
                ? selectedItems.length > 0
                  ? `语境解析升级选中 (${selectedItems.length})`
                  : "语境解析批量升级"
                : selectedItems.length > 0
                  ? `Context Analysis Upgrade (${selectedItems.length})`
                  : "Context Analysis Batch Upgrade"}
          </button>
          <button
            type="button"
            onClick={exportAnkiTsv}
            className="h-9 px-3.5 rounded-xl border border-stone-200/90 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {isZh ? "导出 Anki" : "Export Anki"}
          </button>
          <button
            type="button"
            onClick={exportJsonBackup}
            className="h-9 px-3.5 rounded-xl border border-stone-200/90 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {isZh ? "备份 JSON" : "Backup JSON"}
          </button>
        </div>
      </div>

      {/* Per-Language Proficiency Ladder & Expandable All-Language Reference Table */}
      <div className="rounded-2xl border border-stone-200/85 bg-[#FAF8F5] px-4 py-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold">
              {levelInfo.current.level}
            </span>
            <span className="font-semibold text-stone-800 tabular-nums">
              {isZh
                ? `当前已掌握 ${knownList.length.toLocaleString()} 词`
                : `${knownList.length.toLocaleString()} known words`}
            </span>
            <span className="text-stone-500 tabular-nums">
              {levelInfo.current.next !== null
                ? isZh
                  ? `· 距下一级（${levelInfo.current.next.toLocaleString()} 词）还差 ${levelInfo.remaining.toLocaleString()} 词`
                  : `· ${levelInfo.remaining.toLocaleString()} words to next level (${levelInfo.current.next.toLocaleString()})`
                : isZh
                  ? "· 已达最高等级"
                  : "· Top mastery tier"}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowLevelTable((v) => !v)}
            className="text-xs font-semibold text-emerald-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            {showLevelTable
              ? isZh
                ? "收起各语种等级标准"
                : "Hide Level Chart"
              : isZh
                ? "查看各语种词汇量等级标准"
                : "View All-Language Level Chart"}
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${showLevelTable ? "rotate-180" : ""}`}
            />
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="h-2 w-full rounded-full bg-stone-200/80 overflow-hidden">
            <div
              className="h-full bg-emerald-600 rounded-full transition-all"
              style={{ width: `${levelInfo.progressPct}%` }}
            />
          </div>
          <div className="grid grid-cols-6 gap-1 text-[10px] text-stone-500 tabular-nums">
            {levelInfo.tiers.map((tier) => {
              const reached = knownList.length >= tier.min;
              return (
                <div
                  key={tier.short}
                  className={`${
                    tier.level === levelInfo.current.level
                      ? "font-bold text-emerald-800"
                      : reached
                        ? "text-stone-700"
                        : "text-stone-400"
                  }`}
                >
                  <div>{tier.short}</div>
                  <div>{tier.min.toLocaleString()}+</div>
                </div>
              );
            })}
          </div>
        </div>

        {showLevelTable && (
          <div className="pt-2 border-t border-stone-200/80 space-y-2">
            <p className="text-[11px] text-stone-500">
              {isZh
                ? "计数口径：按表层词形统计（与 LingQ 词库标准一致），不同语种因动词变位与词形膨胀差异采用独立门槛。"
                : "Counting method: surface word forms (compatible with LingQ), calibrated per language family for inflection density."}
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px] border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500">
                    <th className="py-1.5 pe-3 font-semibold">{isZh ? "语种分组" : "Language Group"}</th>
                    <th className="py-1.5 px-2 font-semibold text-right">Beg 1</th>
                    <th className="py-1.5 px-2 font-semibold text-right">Beg 2</th>
                    <th className="py-1.5 px-2 font-semibold text-right">Int 1</th>
                    <th className="py-1.5 px-2 font-semibold text-right">Int 2</th>
                    <th className="py-1.5 px-2 font-semibold text-right">Adv 1</th>
                    <th className="py-1.5 ps-2 font-semibold text-right">Adv 2</th>
                  </tr>
                </thead>
                <tbody>
                  {PROFICIENCY_PROFILES.map((prof) => {
                    const isCurrent = prof.groupId === levelInfo.profile.groupId;
                    return (
                      <tr
                        key={prof.groupId}
                        className={`border-b border-stone-100 last:border-b-0 ${
                          isCurrent ? "bg-emerald-50/70 font-semibold text-emerald-950" : "text-stone-700"
                        }`}
                      >
                        <td className="py-1.5 pe-3">
                          <div>{isZh ? prof.labelZh : prof.labelEn}</div>
                          <div className="text-[10px] font-normal text-stone-400">
                            {isZh ? prof.morphologyNoteZh : prof.morphologyNoteEn}
                          </div>
                        </td>
                        {prof.thresholds.map((num, idx) => (
                          <td key={idx} className="py-1.5 px-2 text-right">
                            {num.toLocaleString()}+
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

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
                ? isZh
                  ? `正在同步 LingQ 词库到云端（${importingState.done.toLocaleString()} / ${importingState.total.toLocaleString()}）...`
                  : `Syncing LingQ vocabulary (${importingState.done.toLocaleString()} / ${importingState.total.toLocaleString()})...`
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
              { id: "all", label: isZh ? `全部 (${vocabList.length})` : `All (${vocabList.length})` },
              {
                id: "phrases",
                label: isZh ? `短语 (${phrasesList.length})` : `Phrases (${phrasesList.length})`,
              },
              {
                id: "srs",
                label: isZh
                  ? `半熟词 (${learningList.length})`
                  : `Learning (${learningList.length})`,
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
              placeholder={isZh ? "搜索词条、释义或例句..." : "Search terms..."}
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
            {isZh ? "筛选" : "Filters"}
          </button>

          <button
            type="button"
            onClick={() => {
              setActionsOpen((v) => !v);
              setFilterOpen(false);
            }}
            className="h-9 px-3 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 inline-flex items-center gap-1 transition cursor-pointer"
          >
            {isZh ? "批量操作" : "More Actions"}
            <ChevronDown className="w-3.5 h-3.5" />
          </button>

          {/* Filters Popover */}
          {filterOpen && (
            <div className="absolute end-0 top-11 w-72 bg-white border border-stone-200/90 rounded-2xl shadow-xl p-4 z-40 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-stone-900">
                  {isZh ? "词汇筛选与排序" : "Vocabulary Filters"}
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
                  {isZh ? "排序方式" : "Sort By"}
                </label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as "recent" | "alpha" | "status")}
                  className="w-full h-8 px-2.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-800 focus:outline-none focus:border-stone-400"
                >
                  <option value="recent">{isZh ? "最近添加" : "Recent"}</option>
                  <option value="alpha">{isZh ? "字母顺序 A–Z" : "A–Z"}</option>
                  <option value="status">{isZh ? "熟悉度 (1→5)" : "Status (1→5)"}</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold text-stone-500">
                  {isZh ? "熟悉度状态" : "Status"}
                </span>
                {(
                  [
                    { val: 1, label: isZh ? "1 - 初见生词" : "1 - New" },
                    { val: 2, label: isZh ? "2 - 印象模糊" : "2 - Can't Remember" },
                    { val: 3, label: isZh ? "3 - 基本认识" : "3 - Not Sure" },
                    { val: 4, label: isZh ? "4 - 接近掌握" : "4 - Learned" },
                    { val: 5, label: isZh ? "✓ - 已掌握熟词" : "✓ - Known words" },
                    { val: -1, label: isZh ? "✕ - 已忽略词汇" : "✕ - Ignored words" },
                  ] as const
                ).map((s) => (
                  <label
                    key={s.val}
                    className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={statusFilter.includes(s.val)}
                      onChange={(e) =>
                        setStatusFilter((prev) =>
                          e.target.checked ? [...prev, s.val] : prev.filter((x) => x !== s.val)
                        )
                      }
                      className="accent-stone-900"
                    />
                    <span>{s.label}</span>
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
                {isZh
                  ? `熟悉度 +1（已选 ${selectedItems.length}）`
                  : `Status +1 (${selectedItems.length})`}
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
                {isZh
                  ? `熟悉度 -1（已选 ${selectedItems.length}）`
                  : `Status -1 (${selectedItems.length})`}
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
                {isZh
                  ? `批量设为已掌握（${selectedItems.length}）`
                  : `Make Known (${selectedItems.length})`}
              </button>
              <div className="my-1 h-px bg-stone-100" />
              <button
                type="button"
                onClick={exportAnkiTsv}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-stone-50 cursor-pointer"
              >
                {isZh
                  ? `导出所选至 Anki（${selectedItems.length || filtered.length}）`
                  : `Export Selected for Anki (${selectedItems.length || filtered.length})`}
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
            {isZh
              ? "在阅读器中点击任意蓝词并保存释义后，词条将自动汇总到这里。"
              : "Click any blue word in the Reader to save its meaning and track mastery here."}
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
              <span>{isZh ? "词条" : "TERM"}</span>
            </div>
            <div className="col-span-3">{isZh ? "释义" : "MEANING"}</div>
            <div className="col-span-3">{isZh ? "原句语境" : "SOURCE TEXT"}</div>
            <div className="col-span-3 text-right">{isZh ? "熟悉度" : "STATUS"}</div>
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
                        aria-label={isZh ? "朗读" : "Speak"}
                        className="p-1 rounded-full text-stone-400 hover:text-stone-900 hover:bg-stone-100 transition cursor-pointer shrink-0"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {item.is_phrase && (
                        <span className="px-2 py-0.5 rounded-md bg-stone-100 text-[10px] font-semibold text-stone-600">
                          {isZh ? "短语" : "Phrase"}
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

                {/* 6 Circular LingQ Status Controls */}
                <div className="md:col-span-3 flex items-center md:justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => onUpdateStatus(item, -1)}
                    title={isZh ? "忽略" : "Ignore"}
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
                    title={isZh ? "已掌握" : "Known"}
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
                {isZh
                  ? `第 ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(
                      safePage * PAGE_SIZE,
                      filtered.length
                    )} 条，共 ${filtered.length.toLocaleString()} 条（每页 ${PAGE_SIZE} 条）`
                  : `Showing ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(
                      safePage * PAGE_SIZE,
                      filtered.length
                    )} of ${filtered.length.toLocaleString()}`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 disabled:opacity-40 font-semibold cursor-pointer"
                >
                  {isZh ? "上一页" : "Prev"}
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
                  {isZh ? "下一页" : "Next"}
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
    </section>
  );
}

export function StatsView({
  userId,
  activeLang,
  activity,
  knownCount,
  weightScore,
  t,
  uiLocale,
  onHistoryImported,
}: {
  userId?: string;
  activeLang: LanguageConfig;
  activity: UserActivityStats;
  knownCount: number;
  weightScore: number;
  t: UIStrings;
  uiLocale?: UILocale;
  onHistoryImported?: () => void;
}) {
  const isZh = uiLocale === "zh-CN" || uiLocale === "zh-TW";
  const [archive, setArchive] = useState<LingqLangHistoryArchive | null>(() =>
    userId ? getLingqHistoryArchive(userId, activeLang.code) : null
  );
  const [chartType, setChartType] = useState<"line" | "bar">("line");
  const [chartMetric, setChartMetric] = useState<"reading" | "listening" | "known" | "coins">("reading");
  const [chartRange, setChartRange] = useState<"6m" | "12m" | "all">("all");
  const [hoveredPeriod, setHoveredPeriod] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<{ msg?: string; err?: string }>({});
  const historyInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setArchive(userId ? getLingqHistoryArchive(userId, activeLang.code) : null);
  }, [userId, activeLang.code]);

  async function handleHistoryFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !userId) return;
    try {
      const raw = await file.text();
      const res = importLingqHistoryRawJson(userId, raw);
      setArchive(getLingqHistoryArchive(userId, activeLang.code));
      onHistoryImported?.();
      setImportNotice({
        msg: isZh
          ? `导入成功！已同步 ${res.importedLangs.length} 个语种（${res.importedLangs.join(", ")}）全历史学习档案：共 ${res.totalStudyHours} 小时 · ${res.totalReadWords.toLocaleString()} 阅读词数。`
          : `Imported ${res.importedLangs.length} languages (${res.importedLangs.join(", ")}): ${res.totalStudyHours}h · ${res.totalReadWords.toLocaleString()} words read.`,
      });
    } catch (err) {
      setImportNotice({
        err: err instanceof Error ? err.message : isZh ? "解析学习历史文件失败" : "Failed to parse file",
      });
    }
  }

  const goalPct = Math.min(
    100,
    Math.round((activity.todayCoins / Math.max(1, activity.dailyGoal)) * 100)
  );
  const recentMonths = useMemo(() => {
    if (!archive) return [];
    if (chartRange === "6m") return archive.monthly.slice(-6);
    if (chartRange === "12m") return archive.monthly.slice(-12);
    return archive.monthly;
  }, [archive, chartRange]);

  const metricMeta = {
    reading: {
      label: isZh ? "阅读词数" : "Words Read",
      color: "#10b981",
      format: (v: number) => `${Math.round(v).toLocaleString()} ${isZh ? "词" : "words"}`,
      get: (m: LingqLangHistoryArchive["monthly"][number]) => m.readingWords,
    },
    listening: {
      label: isZh ? "听力时长" : "Listening",
      color: "#0284c7",
      format: (v: number) => `${v.toFixed(1)}h`,
      get: (m: LingqLangHistoryArchive["monthly"][number]) => m.listeningHours,
    },
    known: {
      label: isZh ? "新增熟词" : "Known Added",
      color: "#16a34a",
      format: (v: number) => `+${Math.round(v).toLocaleString()}`,
      get: (m: LingqLangHistoryArchive["monthly"][number]) => m.knownAdded,
    },
    coins: {
      label: isZh ? "获得金币" : "Coins",
      color: "#d97706",
      format: (v: number) => `${Math.round(v).toLocaleString()}`,
      get: (m: LingqLangHistoryArchive["monthly"][number]) => m.coinsEarned,
    },
  }[chartMetric];

  const chartValues = recentMonths.map((m) => metricMeta.get(m));
  const maxChartVal = Math.max(1, ...chartValues);
  const formatYM = (period: string) => {
    const clean = period.replace(/\//g, "-").trim();
    const parts = clean.split("-");
    if (parts.length >= 2) return `${parts[0]}-${parts[1].padStart(2, "0")}`;
    return clean;
  };
  const hoveredMonth =
    recentMonths.find((m) => m.period === hoveredPeriod) ??
    recentMonths[recentMonths.length - 1] ??
    null;

  return (
    <section className="space-y-6 pt-1 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <CountryFlag langCode={activeLang.code} size={26} />
          <div>
            <h1 className="font-serif text-2xl font-bold text-stone-950 tracking-tight">
              {activeLang.nativeName} · {isZh ? "学习统计与金币" : "Activity & Coins"}
            </h1>
            <p className="text-xs text-stone-500 mt-0.5">
              {isZh
                ? "记录每日精读投入、连胜天数、词汇权重与 LingQ 全历史档案"
                : "Track daily reading coins, streak momentum, vocabulary weights & LingQ history"}
            </p>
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
              className="h-9 px-3.5 rounded-xl border border-emerald-200 bg-emerald-50/80 hover:bg-emerald-100/80 text-xs font-semibold text-emerald-900 inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {isZh ? "导入 LingQ 学习数据" : "Import LingQ History"}
            </button>
          </>
        )}
      </div>

      {(importNotice.msg || importNotice.err) && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2 ${
            importNotice.err
              ? "bg-red-50 border-red-200 text-red-800"
              : "bg-emerald-50/80 border-emerald-200 text-emerald-900"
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

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="bg-white border border-stone-200/85 rounded-2xl p-4 space-y-2 shadow-2xs">
          <div className="text-xs font-medium text-stone-500">
            {isZh ? "今日金币" : "Today Coins"}
          </div>
          <div className="text-2xl font-black text-amber-600 tabular-nums">
            {activity.todayCoins}
            <span className="text-xs font-semibold text-stone-400 ml-1">
              / {activity.dailyGoal}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-stone-100 overflow-hidden">
            <div
              className="h-full bg-amber-500 transition-all"
              style={{ width: `${goalPct}%` }}
            />
          </div>
        </div>

        <div className="bg-white border border-stone-200/85 rounded-2xl p-4 space-y-2 shadow-2xs">
          <div className="text-xs font-medium text-stone-500">
            {isZh ? "连续学习" : "Streak"}
          </div>
          <div className="text-2xl font-black text-stone-950 flex items-center gap-1.5 tabular-nums">
            <Flame className="w-5 h-5 text-orange-500 fill-orange-500" />
            <span>
              {activity.streakDays}
              <span className="text-xs font-semibold text-stone-500 ml-0.5">
                {isZh ? "天" : "d"}
              </span>
            </span>
          </div>
        </div>

        <div className="bg-white border border-stone-200/85 rounded-2xl p-4 space-y-2 shadow-2xs">
          <div className="text-xs font-medium text-stone-500">{t.knownWords}</div>
          <div className="text-2xl font-black text-emerald-700 tabular-nums">
            {knownCount.toLocaleString()}
          </div>
        </div>

        <div className="bg-white border border-stone-200/85 rounded-2xl p-4 space-y-2 shadow-2xs">
          <div className="text-xs font-medium text-stone-500">
            {isZh ? "词汇权重分" : "Vocab Weight"}
          </div>
          <div className="text-2xl font-black text-sky-700 tabular-nums">
            {weightScore.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Imported LingQ Lifetime History Dashboard */}
      {archive && (
        <div className="bg-white border border-stone-200/85 rounded-2xl p-5 space-y-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-bold text-stone-950">
                {isZh ? "LingQ 全历史累计档案" : "LingQ All-Time Archive"}
              </h2>
              <p className="text-[11px] text-stone-400">
                {isZh
                  ? `数据快照：${formatYM(archive.exportedAt.slice(0, 7))}`
                  : `Snapshot: ${formatYM(archive.exportedAt.slice(0, 7))}`}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-[11px] font-semibold tabular-nums">
              {archive.wpm} WPM
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-[#fafaf9] border border-stone-200/70 px-4 py-3">
              <div className="text-[11px] font-semibold text-stone-500">
                {isZh ? "总学习时长" : "Total Study Time"}
              </div>
              <div className="text-xl font-black text-stone-950 mt-0.5 tabular-nums">
                {archive.studyHours.toLocaleString()}h
              </div>
              <div className="text-[10px] text-stone-400 mt-0.5 tabular-nums">
                {isZh
                  ? `阅读 ${archive.readingHours}h · 听力 ${archive.listeningHours}h`
                  : `Read ${archive.readingHours}h · Listen ${archive.listeningHours}h`}
              </div>
            </div>

            <div className="rounded-xl bg-[#fafaf9] border border-stone-200/70 px-4 py-3">
              <div className="text-[11px] font-semibold text-stone-500">
                {isZh ? "累计阅读词数" : "Total Words Read"}
              </div>
              <div className="text-xl font-black text-emerald-700 mt-0.5 tabular-nums">
                {archive.readWords.toLocaleString()}
              </div>
            </div>

            <div className="rounded-xl bg-[#fafaf9] border border-stone-200/70 px-4 py-3">
              <div className="text-[11px] font-semibold text-stone-500">
                {isZh ? "累计听力时长" : "Total Listening"}
              </div>
              <div className="text-xl font-black text-sky-700 mt-0.5 tabular-nums">
                {archive.listeningHours.toLocaleString()}h
              </div>
            </div>

            <div className="rounded-xl bg-[#fafaf9] border border-stone-200/70 px-4 py-3">
              <div className="text-[11px] font-semibold text-stone-500">
                {isZh ? "累计历史金币" : "Lifetime Coins"}
              </div>
              <div className="text-xl font-black text-amber-600 mt-0.5 tabular-nums">
                {archive.earnedCoins.toLocaleString()}
              </div>
            </div>

            <div className="rounded-xl bg-[#fafaf9] border border-stone-200/70 px-4 py-3">
              <div className="text-[11px] font-semibold text-stone-500">
                {isZh ? "累计创建词卡" : "LingQs Created"}
              </div>
              <div className="text-xl font-black text-stone-900 mt-0.5 tabular-nums">
                {archive.cardsCreated.toLocaleString()}
              </div>
            </div>

            <div className="rounded-xl bg-[#fafaf9] border border-stone-200/70 px-4 py-3">
              <div className="text-[11px] font-semibold text-stone-500">
                {isZh ? "累计学会词卡" : "LingQs Learned"}
              </div>
              <div className="text-xl font-black text-emerald-700 mt-0.5 tabular-nums">
                {archive.cardsLearned.toLocaleString()}
              </div>
            </div>
          </div>

          {recentMonths.length > 0 && (
            <div className="space-y-3.5 pt-3 border-t border-stone-100">
              {/* Interactive Chart Controls: Metric + Range + Line/Bar Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-xl bg-stone-100 text-[11px] font-semibold">
                  {(
                    [
                      { id: "reading", label: isZh ? "阅读词数" : "Reading" },
                      { id: "listening", label: isZh ? "听力时长" : "Listening" },
                      { id: "known", label: isZh ? "新增熟词" : "Known" },
                      { id: "coins", label: isZh ? "金币" : "Coins" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setChartMetric(item.id)}
                      className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                        chartMetric === item.id
                          ? "bg-white text-stone-950 shadow-2xs"
                          : "text-stone-500 hover:text-stone-800"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-stone-100 text-[11px] font-semibold">
                    {(
                      [
                        { id: "6m", label: isZh ? "近 6 月" : "6M" },
                        { id: "12m", label: isZh ? "近 12 月" : "12M" },
                        { id: "all", label: isZh ? "全部" : "All" },
                      ] as const
                    ).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setChartRange(r.id)}
                        className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                          chartRange === r.id
                            ? "bg-white text-stone-950 shadow-2xs"
                            : "text-stone-500 hover:text-stone-800"
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-stone-100 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setChartType("line")}
                      className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                        chartType === "line"
                          ? "bg-white text-stone-950 shadow-2xs"
                          : "text-stone-500 hover:text-stone-800"
                      }`}
                    >
                      {isZh ? "折线图" : "Line"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartType("bar")}
                      className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                        chartType === "bar"
                          ? "bg-white text-stone-950 shadow-2xs"
                          : "text-stone-500 hover:text-stone-800"
                      }`}
                    >
                      {isZh ? "柱状图" : "Bar"}
                    </button>
                  </div>
                </div>
              </div>

              {/* Active / Hovered Month Summary Readout */}
              {hoveredMonth && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#fafaf9] border border-stone-200/70 text-xs tabular-nums">
                  <span className="font-bold text-stone-800">
                    {formatYM(hoveredMonth.period)}
                  </span>
                  <div className="flex flex-wrap items-center gap-3 text-stone-600">
                    <span className="font-bold" style={{ color: metricMeta.color }}>
                      {metricMeta.label}：{metricMeta.format(metricMeta.get(hoveredMonth))}
                    </span>
                    <span className="text-stone-300">·</span>
                    <span>
                      {isZh ? "阅读" : "Read"} {hoveredMonth.readingWords.toLocaleString()}
                    </span>
                    <span>
                      {isZh ? "听力" : "Listen"} {hoveredMonth.listeningHours}h
                    </span>
                    <span>
                      +{hoveredMonth.knownAdded.toLocaleString()} {isZh ? "熟词" : "known"}
                    </span>
                  </div>
                </div>
              )}

              {/* Chart Canvas */}
              {chartType === "line" ? (
                <div className="w-full pt-2">
                  {(() => {
                    const W = 720;
                    const H = 180;
                    const padX = 24;
                    const padTop = 16;
                    const padBottom = 14;
                    const plotW = W - padX * 2;
                    const plotH = H - padTop - padBottom;
                    const n = recentMonths.length;
                    const pts = recentMonths.map((m, i) => {
                      const val = metricMeta.get(m);
                      const x = n === 1 ? W / 2 : padX + (i / (n - 1)) * plotW;
                      const y = padTop + plotH - (val / maxChartVal) * plotH;
                      return { x, y, val, m };
                    });
                    const lineD = pts
                      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                      .join(" ");
                    const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

                    return (
                      <>
                        <svg
                          viewBox={`0 0 ${W} ${H}`}
                          className="w-full h-44 overflow-visible"
                          role="img"
                          aria-label={metricMeta.label}
                        >
                          <defs>
                            <linearGradient id="lektioLineGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={metricMeta.color} stopOpacity="0.22" />
                              <stop offset="100%" stopColor={metricMeta.color} stopOpacity="0.01" />
                            </linearGradient>
                          </defs>
                          {/* Subtle horizontal guide lines */}
                          {[0, 0.5, 1].map((frac) => {
                            const gy = padTop + plotH * (1 - frac);
                            return (
                              <line
                                key={frac}
                                x1={padX}
                                y1={gy}
                                x2={W - padX}
                                y2={gy}
                                stroke="#e7e5e4"
                                strokeDasharray="3 3"
                                strokeWidth="1"
                              />
                            );
                          })}
                          <path d={areaD} fill="url(#lektioLineGrad)" />
                          <path
                            d={lineD}
                            fill="none"
                            stroke={metricMeta.color}
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          {pts.map((p) => {
                            const isActive = hoveredMonth?.period === p.m.period;
                            return (
                              <g
                                key={p.m.period}
                                onMouseEnter={() => setHoveredPeriod(p.m.period)}
                                className="cursor-pointer"
                              >
                                <circle cx={p.x} cy={p.y} r="14" fill="transparent" />
                                <circle
                                  cx={p.x}
                                  cy={p.y}
                                  r={isActive ? 5.5 : 3.5}
                                  fill="#ffffff"
                                  stroke={metricMeta.color}
                                  strokeWidth={isActive ? 3 : 2}
                                />
                              </g>
                            );
                          })}
                        </svg>
                        <div className="flex items-center justify-between px-2 pt-1 text-[10px] font-mono text-stone-400">
                          {recentMonths.map((m, idx) => {
                            const step = recentMonths.length > 12 ? 2 : 1;
                            const show = idx % step === 0 || idx === recentMonths.length - 1;
                            return (
                              <span
                                key={m.period}
                                onMouseEnter={() => setHoveredPeriod(m.period)}
                                className={`cursor-pointer transition ${
                                  hoveredMonth?.period === m.period
                                    ? "text-stone-900 font-bold"
                                    : ""
                                }`}
                              >
                                {show ? formatYM(m.period) : ""}
                              </span>
                            );
                          })}
                        </div>
                      </>
                    );
                  })()}
                </div>
              ) : (
                <div className="h-44 flex items-end gap-1.5 sm:gap-2 pt-3">
                  {recentMonths.map((m) => {
                    const val = metricMeta.get(m);
                    const pct = Math.max(4, Math.round((val / maxChartVal) * 100));
                    const isActive = hoveredMonth?.period === m.period;
                    return (
                      <div
                        key={m.period}
                        onMouseEnter={() => setHoveredPeriod(m.period)}
                        className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end cursor-pointer"
                      >
                        <div className="w-full flex-1 flex items-end">
                          <div
                            className="w-full rounded-t-lg transition-all"
                            style={{
                              height: `${pct}%`,
                              backgroundColor: metricMeta.color,
                              opacity: isActive ? 1 : 0.72,
                            }}
                          />
                        </div>
                        <span
                          className={`text-[10px] font-mono truncate max-w-full ${
                            isActive ? "text-stone-900 font-bold" : "text-stone-400"
                          }`}
                        >
                          {formatYM(m.period)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="bg-[#faf8f0] border border-stone-200/80 rounded-2xl p-5 space-y-2.5 text-xs text-stone-600">
        <div className="font-bold text-stone-900 flex items-center gap-1.5 text-sm">
          <Sparkles className="w-4 h-4 text-emerald-600" />
          <span>{isZh ? "金币与词汇权重规则" : "Scoring & Word Weight Rules"}</span>
        </div>
        <ul className="space-y-1.5 leading-relaxed list-disc list-inside">
          <li>
            {isZh
              ? "新建生词卡（蓝词 → 状态 1–4）：+10 金币"
              : "Create a LingQ (Blue → Status 1–4): +10 Coins"}
          </li>
          <li>
            {isZh
              ? "提升熟悉度（1→2、2→3、3→4）：+5 金币"
              : "Level up a LingQ (1→2, 2→3, 3→4): +5 Coins"}
          </li>
          <li>
            {isZh
              ? "标记已掌握（或翻页一键熟词）：每词 +5 金币"
              : "Mark a word Known (or Turn-Page Auto-Known): +5 Coins / word"}
          </li>
          <li>
            {isZh
              ? "词汇权重分：状态 1 = 1 分，状态 2 = 2 分，状态 3 = 3 分，状态 4 = 4 分，已掌握 = 5 分"
              : "Word Weights: Status 1 = 1, Status 2 = 2, Status 3 = 3, Status 4 = 4, Known = 5"}
          </li>
        </ul>
      </div>

      <LearningTrendCharts userId={userId || ""} langCode={activeLang.code} t={t} />
    </section>
  );
}
