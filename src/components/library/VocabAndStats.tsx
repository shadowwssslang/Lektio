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
  Search,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { SrsReviewModal } from "@/components/review/SrsReviewModal";
import { UserActivityStats } from "@/lib/gamification";
import { UIStrings } from "@/lib/i18n";
import { LanguageConfig } from "@/lib/languages";
import { UILocale, VocabItem, VocabStatus } from "@/lib/types";

type VocabSubTab = "all" | "phrases" | "srs";

export function VocabListView({
  activeLang,
  vocabList,
  t,
  uiLocale,
  onUpdateStatus,
  onBulkUpdateStatus,
}: {
  activeLang: LanguageConfig;
  vocabList: VocabItem[];
  t: UIStrings;
  uiLocale?: UILocale;
  onUpdateStatus: (item: VocabItem, nextStatus: VocabStatus) => Promise<void>;
  onBulkUpdateStatus: (items: VocabItem[], mode: "plus" | "minus" | "known") => Promise<void>;
}) {
  const isZh = uiLocale === "zh-CN";
  const [subTab, setSubTab] = useState<VocabSubTab>("all");
  const [query, setQuery] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [sortBy, setSortBy] = useState<"recent" | "alpha" | "status">("recent");
  const [statusFilter, setStatusFilter] = useState<number[]>([1, 2, 3, 4, 5]);
  const [selectedTerms, setSelectedTerms] = useState<Set<string>>(new Set());
  const [reviewOpen, setReviewOpen] = useState(false);
  const toolbarRef = useRef<HTMLDivElement | null>(null);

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

  const allChecked =
    filtered.length > 0 && filtered.every((v) => selectedTerms.has(v.normalized_term));

  function toggleAll() {
    if (allChecked) {
      setSelectedTerms(new Set());
    } else {
      setSelectedTerms(new Set(filtered.map((v) => v.normalized_term)));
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

  function exportAnkiTsv() {
    const rows = (selectedItems.length > 0 ? selectedItems : filtered).map(
      (v) =>
        `${v.term}\t${v.phonetic ? `${v.phonetic} — ` : ""}${v.meaning}\t${v.context_sentence.replace(/\t|\n/g, " ")}`
    );
    const blob = new Blob([rows.join("\n")], { type: "text/tab-separated-values;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lingflow-${activeLang.code}-anki.tsv`;
    a.click();
    URL.revokeObjectURL(url);
    setActionsOpen(false);
  }

  async function speakWord(text: string) {
    try {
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
      const audio = new Audio(url);
      audio.play().catch(() => {});
    } catch {
      // ignore
    }
  }

  const reviewDeck = srsDueList.slice(0, 15);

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

        <div className="flex items-center gap-2">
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
            disabled={reviewDeck.length === 0}
            onClick={() => setReviewOpen(true)}
            className="h-9 px-4 rounded-xl bg-stone-950 hover:bg-stone-800 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer tabular-nums"
          >
            <Layers className="w-3.5 h-3.5 text-emerald-400" />
            {isZh ? `开始 SRS 复习 (${reviewDeck.length})` : `SRS Review (${reviewDeck.length})`}
          </button>
        </div>
      </div>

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
                  ? `待复习 SRS (${srsDueList.length})`
                  : `Due for Review (${srsDueList.length})`,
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

          {filtered.map((item) => {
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
        </div>
      )}

      {/* Full 4-Mode SRS Review Modal */}
      <SrsReviewModal
        open={reviewOpen}
        deck={reviewDeck}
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
  activeLang,
  activity,
  knownCount,
  weightScore,
  t,
  uiLocale,
}: {
  activeLang: LanguageConfig;
  activity: UserActivityStats;
  knownCount: number;
  weightScore: number;
  t: UIStrings;
  uiLocale?: UILocale;
}) {
  const isZh = uiLocale === "zh-CN";
  const goalPct = Math.min(
    100,
    Math.round((activity.todayCoins / Math.max(1, activity.dailyGoal)) * 100)
  );

  return (
    <section className="space-y-6 pt-1 max-w-3xl">
      <div className="flex items-center gap-3">
        <CountryFlag langCode={activeLang.code} size={26} />
        <div>
          <h1 className="font-serif text-2xl font-bold text-stone-950 tracking-tight">
            {activeLang.nativeName} · {isZh ? "学习统计与金币" : "Activity & Coins"}
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            {isZh
              ? "记录每日精读投入、连胜天数与词汇掌握权重"
              : "Track daily reading coins, streak momentum, and vocabulary weights"}
          </p>
        </div>
      </div>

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
    </section>
  );
}
