"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, CheckCircle2, Loader2, RotateCcw, Sparkles, X } from "lucide-react";
import { bulkDeleteKnownSeedWords, bulkMarkWordsKnown } from "@/lib/storage";
import { normalizeTerm } from "@/lib/tokenizer";
import { LanguageConfig } from "@/lib/languages";
import { UILocale, VocabItem } from "@/lib/types";

interface TierDef {
  id: "1k" | "2.5k" | "4k";
  count: number;
  titleZh: string;
  titleEn: string;
  badgeZh: string;
  badgeEn: string;
  coverageZh: string;
  coverageEn: string;
  sampleWords: string[];
}

export const QUICK_KNOWN_SUPPORTED_LANGS = new Set(["en", "es", "it", "fr", "de"]);

const SAMPLES_BY_LANG: Record<string, { "1k": string[]; "2.5k": string[]; "4k": string[] }> = {
  en: {
    "1k": ["because", "different", "remember", "decided", "between", "usually", "outside", "morning", "already", "believe", "continue", "decision"],
    "2.5k": ["afford", "avoid", "concern", "familiar", "improve", "manage", "notice", "ordinary", "reduce", "despite", "provide", "conference"],
    "4k": ["abandon", "accurate", "consistent", "distinguish", "gradual", "hesitate", "interpret", "moderate", "persist", "temporary", "effective", "proposal"],
  },
  es: {
    "1k": ["porque", "siempre", "después", "tiempo", "mismo", "ahora", "todavía", "trabajo", "verdad", "momento", "personas", "entender"],
    "2.5k": ["evitar", "conseguir", "decisión", "suficiente", "aparecer", "mantener", "preocupar", "diferente", "oportunidad", "recuerdo", "necesario", "seguridad"],
    "4k": ["abandonar", "preciso", "constante", "distinguir", "gradual", "dudar", "interpretar", "moderar", "persistir", "temporal", "eficaz", "propuesta"],
  },
  it: {
    "1k": ["perché", "sempre", "tempo", "stesso", "ancora", "lavoro", "verità", "momento", "persone", "capire", "adesso", "giorno"],
    "2.5k": ["evitare", "riuscire", "decisione", "abbastanza", "apparire", "mantenere", "preoccupare", "diverso", "occasione", "ricordo", "necessario", "sicurezza"],
    "4k": ["abbandonare", "preciso", "costante", "distinguere", "graduale", "esitare", "interpretare", "moderato", "persistere", "temporaneo", "efficace", "proposta"],
  },
  fr: {
    "1k": ["parce", "toujours", "temps", "encore", "travail", "vérité", "moment", "personnes", "comprendre", "maintenant", "jamais", "histoire"],
    "2.5k": ["éviter", "réussir", "décision", "suffisant", "apparaître", "maintenir", "inquiéter", "différent", "occasion", "souvenir", "nécessaire", "sécurité"],
    "4k": ["abandonner", "précis", "constant", "distinguer", "progressif", "hésiter", "interpréter", "modéré", "persister", "temporaire", "efficace", "proposition"],
  },
  de: {
    "1k": ["immer", "wieder", "vielleicht", "wirklich", "warum", "arbeit", "wahrheit", "moment", "menschen", "verstehen", "bleiben", "einfach"],
    "2.5k": ["vermeiden", "erreichen", "entscheidung", "ausreichend", "erscheinen", "behalten", "sorgen", "verschieden", "gelegenheit", "erinnerung", "notwendig", "sicherheit"],
    "4k": ["aufgeben", "genau", "konstant", "unterscheiden", "allmählich", "zögern", "deuten", "mäßig", "beharren", "vorübergehend", "wirksam", "vorschlag"],
  },
};

function buildTiersForLang(langBase: string): TierDef[] {
  const samples = SAMPLES_BY_LANG[langBase] || SAMPLES_BY_LANG.en;
  return [
    {
      id: "1k",
      count: 1000,
      titleZh: "基础 1,000 高频词形",
      titleEn: "Top 1,000 Wordforms",
      badgeZh: "覆盖约 75% 日常语料",
      badgeEn: "~75% daily coverage",
      coverageZh: "清掉最高频基础蓝词，适合初学已有基本语法与入门词汇的读者。",
      coverageEn: "Clears the highest-frequency basics for learners with an elementary foundation.",
      sampleWords: samples["1k"],
    },
    {
      id: "2.5k",
      count: 2500,
      titleZh: "日常 2,500 高频词形",
      titleEn: "Top 2,500 Wordforms",
      badgeZh: "覆盖约 85% 日常语料",
      badgeEn: "~85% daily coverage",
      coverageZh: "清掉常见对话、视频与一般文章里的基础词形，保留真正的中高阶生词。推荐中级起步。",
      coverageEn: "Clears common conversational & article wordforms while keeping true mid/upper blind spots.",
      sampleWords: samples["2.5k"],
    },
    {
      id: "4k",
      count: 4000,
      titleZh: "进阶 4,000 高频词形",
      titleEn: "Top 4,000 Wordforms",
      badgeZh: "覆盖约 90% 播客/小说",
      badgeEn: "~90% podcast/novel coverage",
      coverageZh: "适合中高级/长期看原版视频的读者，仅清掉真实高频词形，中低频词留待阅读中自然暴露。",
      coverageEn: "For upper-intermediate readers; clears real high-frequency wordforms without inflating rare words.",
      sampleWords: samples["4k"],
    },
  ];
}

const PASS_THRESHOLD = 9; // 9 / 12 = 75%

interface UndoRecord {
  tierId: string;
  tierLabel: string;
  createdAt: string;
  terms: string[];
}

function undoStorageKey(userId: string, langCode: string) {
  return `lektio_quick_known_undo_${userId}_${langCode.split("-")[0].toLowerCase()}`;
}

function loadUndoRecord(userId: string, langCode: string): UndoRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(undoStorageKey(userId, langCode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UndoRecord;
    if (!parsed || !Array.isArray(parsed.terms) || parsed.terms.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveUndoRecord(userId: string, langCode: string, rec: UndoRecord | null) {
  if (typeof window === "undefined") return;
  try {
    const key = undoStorageKey(userId, langCode);
    if (!rec) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(rec));
  } catch {
    // ignore quota errors
  }
}

export function QuickKnownModal({
  open,
  onClose,
  userId,
  activeLang,
  vocabList,
  uiLocale,
  onCompleted,
}: {
  open: boolean;
  onClose: () => void;
  userId: string;
  activeLang: LanguageConfig;
  vocabList: VocabItem[];
  uiLocale?: UILocale;
  onCompleted?: () => Promise<void>;
}) {
  const isZh = !uiLocale || uiLocale === "zh-CN" || uiLocale === "zh-TW";
  const langBase = activeLang.code.split("-")[0].toLowerCase();
  const tiers = useMemo(() => buildTiersForLang(langBase), [langBase]);
  const [tab, setTab] = useState<"quiz" | "tier">("quiz");
  const [checkedWords, setCheckedWords] = useState<Set<string>>(() => new Set());
  const [pickedTierId, setPickedTierId] = useState<"1k" | "2.5k" | "4k">("2.5k");
  const [wordlist, setWordlist] = useState<string[] | null>(null);
  const [loadedLang, setLoadedLang] = useState<string>("");
  const [loadingList, setLoadingList] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [notice, setNotice] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [undoRec, setUndoRec] = useState<UndoRecord | null>(null);

  const existingNormSet = useMemo(() => {
    const set = new Set<string>();
    for (const v of vocabList) {
      if (v.normalized_term) set.add(v.normalized_term);
    }
    return set;
  }, [vocabList]);

  useEffect(() => {
    if (!open) return;
    setNotice("");
    setError("");
    setUndoRec(loadUndoRecord(userId, activeLang.code));
    if (wordlist && loadedLang === langBase) return;
    setCheckedWords(new Set());
    setWordlist(null);
    setLoadingList(true);
    fetch(`/wordlists/${langBase}-top-4000.txt`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((txt) => {
        const list = txt
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);
        setWordlist(list);
        setLoadedLang(langBase);
      })
      .catch(() => {
        setError(isZh ? "当前语种词频表尚未就绪或加载失败。" : "Frequency wordlist is not available for this language yet.");
      })
      .finally(() => setLoadingList(false));
  }, [open, userId, activeLang.code, langBase, wordlist, loadedLang, isZh]);

  const quizRecommendedTier = useMemo<TierDef | null>(() => {
    let best: TierDef | null = null;
    for (const tier of tiers) {
      const hits = tier.sampleWords.filter((w) => checkedWords.has(w)).length;
      if (hits >= PASS_THRESHOLD) {
        best = tier;
      } else {
        break;
      }
    }
    return best;
  }, [tiers, checkedWords]);

  const activeTier = useMemo<TierDef | null>(() => {
    if (tab === "quiz") return quizRecommendedTier;
    return tiers.find((t) => t.id === pickedTierId) || null;
  }, [tab, quizRecommendedTier, tiers, pickedTierId]);

  const pendingNewCount = useMemo(() => {
    if (!activeTier || !wordlist) return null;
    let count = 0;
    for (const w of wordlist.slice(0, activeTier.count)) {
      const norm = normalizeTerm(w);
      if (norm && !existingNormSet.has(norm)) count++;
    }
    return count;
  }, [activeTier, wordlist, existingNormSet]);

  if (!open) return null;

  function toggleWord(word: string) {
    setCheckedWords((prev) => {
      const next = new Set(prev);
      if (next.has(word)) next.delete(word);
      else next.add(word);
      return next;
    });
  }

  function toggleTierAll(tier: TierDef) {
    setCheckedWords((prev) => {
      const next = new Set(prev);
      const allSelected = tier.sampleWords.every((w) => next.has(w));
      for (const w of tier.sampleWords) {
        if (allSelected) next.delete(w);
        else next.add(w);
      }
      return next;
    });
  }

  async function handleApply() {
    if (!activeTier || !wordlist || running) return;
    setError("");
    setNotice("");

    const toInsert: { term: string; normalized: string; contextSentence: string }[] = [];
    const seen = new Set<string>();
    for (const raw of wordlist.slice(0, activeTier.count)) {
      const norm = normalizeTerm(raw);
      if (!norm || seen.has(norm) || existingNormSet.has(norm)) continue;
      seen.add(norm);
      toInsert.push({ term: raw, normalized: norm, contextSentence: "" });
    }

    if (toInsert.length === 0) {
      setNotice(
        isZh
          ? `前 ${activeTier.count.toLocaleString()} 高频词形都已在你的词库中，无需重复写入。`
          : `All top ${activeTier.count.toLocaleString()} wordforms are already in your vocabulary.`
      );
      return;
    }

    setRunning(true);
    setProgress({
      done: 0,
      total: toInsert.length,
      label: isZh ? "正在批量标熟" : "Marking known",
    });

    try {
      const CHUNK = 250;
      const insertedNorms: string[] = [];
      for (let i = 0; i < toInsert.length; i += CHUNK) {
        const chunk = toInsert.slice(i, i + CHUNK);
        await bulkMarkWordsKnown(userId, activeLang.code, chunk);
        for (const item of chunk) insertedNorms.push(item.normalized);
        setProgress({
          done: Math.min(toInsert.length, i + chunk.length),
          total: toInsert.length,
          label: isZh ? "正在批量标熟" : "Marking known",
        });
      }

      const rec: UndoRecord = {
        tierId: activeTier.id,
        tierLabel: isZh ? activeTier.titleZh : activeTier.titleEn,
        createdAt: new Date().toISOString(),
        terms: insertedNorms,
      };
      saveUndoRecord(userId, activeLang.code, rec);
      setUndoRec(rec);

      await onCompleted?.();
      setNotice(
        isZh
          ? `已将 ${insertedNorms.length.toLocaleString()} 个未遇高频词形标为 K（学习中与已忽略词汇未受影响）。`
          : `Marked ${insertedNorms.length.toLocaleString()} new wordforms as Known (learning & ignored words untouched).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : isZh ? "批量标熟失败，请重试。" : "Bulk mark failed.");
    } finally {
      setRunning(false);
      setProgress(null);
    }
  }

  async function handleUndo() {
    if (!undoRec || running) return;
    setError("");
    setNotice("");
    setRunning(true);
    setProgress({
      done: 0,
      total: undoRec.terms.length,
      label: isZh ? "正在撤销上次标熟" : "Undoing last seed",
    });
    try {
      await bulkDeleteKnownSeedWords(userId, activeLang.code, undoRec.terms, (done, total) => {
        setProgress({
          done,
          total,
          label: isZh ? "正在撤销上次标熟" : "Undoing last seed",
        });
      });
      const count = undoRec.terms.length;
      saveUndoRecord(userId, activeLang.code, null);
      setUndoRec(null);
      await onCompleted?.();
      setNotice(
        isZh
          ? `已撤销上次批量标熟的 ${count.toLocaleString()} 个词（你后续点回学习的词已保留）。`
          : `Reverted ${count.toLocaleString()} seeded words (words moved to learning were kept).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : isZh ? "撤销失败，请重试。" : "Undo failed.");
    } finally {
      setRunning(false);
      setProgress(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/45 backdrop-blur-[2px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !running) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[88vh] rounded-2xl bg-white border border-stone-200/90 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-200/80 flex items-start justify-between gap-3 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-700" />
              <h2 className="font-serif text-lg font-bold text-stone-950">
                {isZh ? "快速标熟（K）· 真实高频词形" : "Quick Mark Known (K) · Real Wordforms"}
              </h2>
            </div>
            <p className="text-xs text-stone-500 mt-1">
              {isZh
                ? "直接按真实语料词形（wordform）口径标熟，0 假词不灌水；只处理未遇蓝词，绝不覆盖学习中词汇。"
                : "Uses real corpus wordforms (zero fake inflections). Only marks unseen words; learning words are never touched."}
            </p>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            aria-label={isZh ? "关闭" : "Close"}
            className="w-8 h-8 rounded-full flex items-center justify-center text-stone-400 hover:text-stone-900 hover:bg-stone-100 transition cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 pt-3 pb-2 bg-[#fafaf9] border-b border-stone-200/70 flex gap-2 shrink-0">
          <button
            type="button"
            disabled={running}
            onClick={() => setTab("quiz")}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold transition cursor-pointer ${
              tab === "quiz"
                ? "bg-white text-stone-950 border border-stone-200 shadow-2xs"
                : "text-stone-500 hover:text-stone-800"
            }`}
          >
            {isZh ? "30 秒词频分级自测" : "30-Sec Frequency Check"}
          </button>
          <button
            type="button"
            disabled={running}
            onClick={() => setTab("tier")}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold transition cursor-pointer ${
              tab === "tier"
                ? "bg-white text-stone-950 border border-stone-200 shadow-2xs"
                : "text-stone-500 hover:text-stone-800"
            }`}
          >
            {isZh ? "直接选高频词形档位" : "Pick Wordform Tier"}
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-3.5 flex-1">
          {undoRec && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="text-xs text-amber-950 leading-relaxed">
                {isZh
                  ? `上次已批量标熟「${undoRec.tierLabel}」（新增 ${undoRec.terms.length.toLocaleString()} 词）。觉得标多了可随时撤销：`
                  : `Last seeded "${undoRec.tierLabel}" (${undoRec.terms.length.toLocaleString()} words). You can undo safely:`}
              </div>
              <button
                type="button"
                disabled={running}
                onClick={handleUndo}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-100/60 text-xs font-semibold text-amber-900 transition cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {isZh ? "一键撤销" : "Undo"}
              </button>
            </div>
          )}

          {tab === "quiz" ? (
            <div className="space-y-3">
              {tiers.map((tier) => {
                const hits = tier.sampleWords.filter((w) => checkedWords.has(w)).length;
                const passed = hits >= PASS_THRESHOLD;
                const allOn = hits === tier.sampleWords.length;
                return (
                  <div
                    key={tier.id}
                    className={`rounded-2xl border p-4 transition ${
                      passed
                        ? "border-emerald-200 bg-emerald-50/50"
                        : "border-stone-200/90 bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-stone-950">
                          {isZh ? tier.titleZh : tier.titleEn}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                            passed
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-stone-100 text-stone-500"
                          }`}
                        >
                          {hits}/{tier.sampleWords.length} ·{" "}
                          {passed
                            ? isZh
                              ? "已达标"
                              : "Passed"
                            : isZh
                              ? tier.badgeZh
                              : tier.badgeEn}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={running}
                        onClick={() => toggleTierAll(tier)}
                        className="px-2.5 py-1 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-[11px] font-semibold text-stone-700 transition cursor-pointer"
                      >
                        {allOn ? (isZh ? "清空本档" : "Clear") : isZh ? "全会" : "All known"}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {tier.sampleWords.map((w) => {
                        const on = checkedWords.has(w);
                        return (
                          <button
                            key={w}
                            type="button"
                            disabled={running}
                            onClick={() => toggleWord(w)}
                            className={`px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                              on
                                ? "bg-stone-950 text-white border-stone-950"
                                : "bg-white text-stone-600 border-stone-200 hover:border-stone-400"
                            }`}
                          >
                            {w}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              <p className="text-[11.5px] text-stone-500 leading-relaxed bg-stone-50 rounded-xl px-3.5 py-2.5">
                {isZh
                  ? "规则：单档勾选 ≥ 9/12（75%）即视为掌握该高频段；宁保守不灌水，4,000 词形以上的进阶词留待阅读时自然暴露，避免误埋假熟词。"
                  : "Rule: ≥ 9/12 (75%) passes a band. Kept conservative on purpose so words beyond top 4,000 stay visible while reading."}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {tiers.map((tier) => {
                const selected = pickedTierId === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    disabled={running}
                    onClick={() => setPickedTierId(tier.id)}
                    className={`w-full text-left rounded-2xl border p-4 transition cursor-pointer ${
                      selected
                        ? "border-emerald-600 bg-emerald-50/50"
                        : "border-stone-200/90 bg-white hover:border-stone-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-stone-950">
                          {isZh ? tier.titleZh : tier.titleEn}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-stone-100 text-[11px] font-semibold text-stone-600">
                          {isZh ? tier.badgeZh : tier.badgeEn}
                        </span>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          selected
                            ? "bg-emerald-700 border-emerald-700 text-white"
                            : "border-stone-300 bg-white"
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 mt-1.5 leading-relaxed">
                      {isZh ? tier.coverageZh : tier.coverageEn}
                    </p>
                  </button>
                );
              })}
              <p className="text-[11.5px] text-stone-500 leading-relaxed bg-stone-50 rounded-xl px-3.5 py-2.5">
                {isZh
                  ? "词表来自真实英文字幕语料词频（含 went / going / didn't / people 等真实词形），与 Lektio 右上角 Known 词形计数 100% 一致；阅读中随时可以把个别不熟的词点回黄色学习态。"
                  : "Sourced from real English subtitle wordform frequencies (100% aligned with Lektio's Known wordform counter). Any word can be clicked back to learning anytime."}
              </p>
            </div>
          )}

          {progress && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-900 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {progress.label}...
                </span>
                <span>
                  {progress.done.toLocaleString()} / {progress.total.toLocaleString()}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-emerald-100 overflow-hidden">
                <div
                  className="h-full bg-emerald-700 transition-all duration-150"
                  style={{
                    width: `${progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0}%`,
                  }}
                />
              </div>
            </div>
          )}

          {notice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              <span>{notice}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-stone-200/80 bg-white flex items-center justify-between gap-3 flex-wrap shrink-0">
          <div className="text-xs text-stone-600 tabular-nums">
            {loadingList ? (
              isZh ? "正在加载真实高频词形表..." : "Loading wordform list..."
            ) : activeTier ? (
              isZh ? (
                <>
                  目标：<strong className="text-stone-950">{activeTier.titleZh}</strong>
                  {pendingNewCount !== null && (
                    <span className="text-stone-500">
                      {" "}
                      （本次新增 {pendingNewCount.toLocaleString()} 个未遇词）
                    </span>
                  )}
                </>
              ) : (
                <>
                  Target: <strong className="text-stone-950">{activeTier.titleEn}</strong>
                  {pendingNewCount !== null && (
                    <span className="text-stone-500">
                      {" "}
                      ({pendingNewCount.toLocaleString()} new)
                    </span>
                  )}
                </>
              )
            ) : isZh ? (
              "请在上方勾选你认识的词（每档 ≥ 9/12 即达标）"
            ) : (
              "Select words you know above (≥ 9/12 passes a band)"
            )}
          </div>
          <button
            type="button"
            disabled={!activeTier || !wordlist || running || loadingList || pendingNewCount === 0}
            onClick={handleApply}
            className="h-9 px-4 rounded-xl bg-stone-950 hover:bg-stone-800 disabled:opacity-40 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
          >
            {running && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {activeTier
              ? pendingNewCount === 0
                ? isZh
                  ? "该档已全部标熟"
                  : "Already Known"
                : isZh
                  ? `一键标为 K（+${(pendingNewCount ?? activeTier.count).toLocaleString()}）`
                  : `Mark K (+${(pendingNewCount ?? activeTier.count).toLocaleString()})`
              : isZh
                ? "请先勾选档位"
                : "Select a tier"}
          </button>
        </div>
      </div>
    </div>
  );
}
