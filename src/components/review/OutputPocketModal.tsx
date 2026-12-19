"use client";

import { useState } from "react";
import { Check, Plus, Sparkles, Trash2, Volume2, X } from "lucide-react";
import {
  makePocketItemId,
  removeOutputPocketItem,
  upsertOutputPocketItem,
  type OutputPocketItem,
} from "@/lib/localDb";
import { normalizeTerm } from "@/lib/tokenizer";

interface OutputPocketModalProps {
  open: boolean;
  userId: string;
  languageCode: string;
  items: OutputPocketItem[];
  isZh: boolean;
  onSpeak?: (text: string) => void;
  onChange: (next: OutputPocketItem[]) => void;
  onPracticed?: () => void;
  onClose: () => void;
}

export function OutputPocketModal({
  open,
  userId,
  languageCode,
  items,
  isZh,
  onSpeak,
  onChange,
  onPracticed,
  onClose,
}: OutputPocketModalProps) {
  const [newTerm, setNewTerm] = useState("");
  const [newMeaning, setNewMeaning] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [justSavedId, setJustSavedId] = useState<string | null>(null);

  if (!open) return null;

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const term = newTerm.trim();
    if (!term) return;
    const normalizedTerm = normalizeTerm(term) || term.toLowerCase();
    const id = makePocketItemId(userId, languageCode, normalizedTerm);
    const existing = items.find((x) => x.id === id);
    const item: OutputPocketItem = existing
      ? {
          ...existing,
          meaning: newMeaning.trim() || existing.meaning,
        }
      : {
          id,
          userId,
          languageCode,
          term,
          normalizedTerm,
          meaning: newMeaning.trim(),
          contextSentence: "",
          userSentence: "",
          practicedCount: 0,
          createdAt: new Date().toISOString(),
          lastPracticedAt: null,
        };
    await upsertOutputPocketItem(item);
    const next = [item, ...items.filter((x) => x.id !== id)];
    onChange(next);
    setNewTerm("");
    setNewMeaning("");
  }

  async function handlePractice(item: OutputPocketItem) {
    const userSentence = (drafts[item.id] ?? item.userSentence ?? "").trim();
    const updated: OutputPocketItem = {
      ...item,
      userSentence,
      practicedCount: item.practicedCount + 1,
      lastPracticedAt: new Date().toISOString(),
    };
    await upsertOutputPocketItem(updated);
    onChange(items.map((x) => (x.id === item.id ? updated : x)));
    setJustSavedId(item.id);
    setTimeout(() => setJustSavedId((cur) => (cur === item.id ? null : cur)), 1400);
    onPracticed?.();
  }

  async function handleDelete(id: string) {
    await removeOutputPocketItem(id);
    onChange(items.filter((x) => x.id !== id));
  }

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full max-h-[84vh] flex flex-col border border-stone-200/90 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200/80 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              <h2 className="text-base font-bold text-stone-950">
                {isZh ? "输出口袋 · Output Pocket" : "Output Pocket"}
              </h2>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 tabular-nums">
                {items.length}
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-0.5">
              {isZh
                ? "把阅读中想真正用起来的表达收进来，每天挑 3–5 个各造 1 句自然人话。"
                : "Collect high-value expressions from reading and write one natural sentence for 3–5 items daily."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isZh ? "关闭" : "Close"}
            className="p-1.5 rounded-full hover:bg-stone-100 text-stone-500 hover:text-stone-900 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Add Form */}
        <form onSubmit={handleAdd} className="px-6 py-3 bg-stone-50/70 border-b border-stone-200/70 flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={newTerm}
            onChange={(e) => setNewTerm(e.target.value)}
            placeholder={isZh ? "输入想练的表达 / 短语..." : "Add expression or phrase..."}
            className="flex-1 h-9 px-3 rounded-xl border border-stone-200 bg-white text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-500"
          />
          <input
            type="text"
            value={newMeaning}
            onChange={(e) => setNewMeaning(e.target.value)}
            placeholder={isZh ? "简短释义（可选）" : "Short meaning (optional)"}
            className="sm:w-44 h-9 px-3 rounded-xl border border-stone-200 bg-white text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-500"
          />
          <button
            type="submit"
            disabled={!newTerm.trim()}
            className="h-9 px-3.5 rounded-xl bg-stone-950 hover:bg-stone-800 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center justify-center gap-1 transition cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isZh ? "收入口袋" : "Add"}</span>
          </button>
        </form>

        {/* Pocket List */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {items.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <div className="text-sm font-semibold text-stone-700">
                {isZh ? "口袋还是空的" : "Your Output Pocket is empty"}
              </div>
              <p className="text-xs text-stone-500 max-w-sm mx-auto">
                {isZh
                  ? "阅读时点击任意词或短语，在查词气泡里点一下“口袋”图标，或直接在上方手动添加。"
                  : "Tap the Pocket icon inside any word popup while reading, or add an expression above."}
              </p>
            </div>
          ) : (
            items.map((item) => {
              const draft = drafts[item.id] ?? item.userSentence ?? "";
              const saved = justSavedId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-stone-200/90 bg-white p-4 space-y-2.5 hover:border-stone-300 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-[15px] text-stone-950">{item.term}</span>
                        {item.meaning && (
                          <span className="text-xs text-stone-600">{item.meaning}</span>
                        )}
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 tabular-nums">
                          {isZh ? `已练 ${item.practicedCount} 次` : `${item.practicedCount}× practiced`}
                        </span>
                      </div>
                      {item.contextSentence && (
                        <p className="text-xs text-stone-500 italic mt-1 line-clamp-2">
                          “{item.contextSentence}”
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {onSpeak && (
                        <button
                          type="button"
                          onClick={() => onSpeak(item.term)}
                          className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-500 hover:text-stone-900 transition cursor-pointer"
                          title={isZh ? "朗读" : "Speak"}
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="p-1.5 rounded-lg hover:bg-red-50 text-stone-400 hover:text-red-600 transition cursor-pointer"
                        title={isZh ? "移出口袋" : "Remove"}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) =>
                        setDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handlePractice(item);
                        }
                      }}
                      placeholder={
                        isZh
                          ? "用这个表达写 1 句你自己的话..."
                          : "Write 1 personal sentence using this expression..."
                      }
                      className="flex-1 h-9 px-3 rounded-xl border border-stone-200 bg-stone-50/60 focus:bg-white text-xs text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-500 transition"
                    />
                    <button
                      type="button"
                      onClick={() => handlePractice(item)}
                      className={`h-9 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer shrink-0 ${
                        saved
                          ? "bg-emerald-600 text-white"
                          : "bg-stone-900 hover:bg-stone-800 text-white"
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {saved
                          ? isZh
                            ? "已打卡"
                            : "Logged"
                          : isZh
                            ? "练过一次"
                            : "Practice"}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
