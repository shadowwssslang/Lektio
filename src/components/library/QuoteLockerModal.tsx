"use client";

import React, { useMemo, useRef, useState } from "react";
import { Bookmark, Copy, Check, Download, Search, Trash2, Upload, Volume2, X } from "lucide-react";
import {
  exportSavedQuotesJson,
  importSavedQuotesJson,
  listSavedQuotes,
  removeSavedQuote,
  type SavedQuote,
} from "@/lib/quoteStore";

interface QuoteLockerModalProps {
  open: boolean;
  onClose: () => void;
  langCode: string;
  uiLocale?: string;
  onSpeak: (text: string) => void;
}

export function QuoteLockerModal({
  open,
  onClose,
  langCode,
  uiLocale = "zh-CN",
  onSpeak,
}: QuoteLockerModalProps) {
  const useZh = uiLocale.toLowerCase().startsWith("zh");
  const [refreshTick, setRefreshTick] = useState(0);
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const quotes = useMemo(() => {
    void refreshTick;
    return open ? listSavedQuotes(langCode) : [];
  }, [open, langCode, refreshTick]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return quotes;
    return quotes.filter(
      (item) =>
        item.text.toLowerCase().includes(q) ||
        (item.translation || "").toLowerCase().includes(q) ||
        (item.lessonTitle || "").toLowerCase().includes(q)
    );
  }, [quotes, query]);

  if (!open) return null;

  const handleCopy = (item: SavedQuote) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(item.text).catch(() => {});
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((cur) => (cur === item.id ? null : cur)), 1500);
    }
  };

  const handleDelete = (id: string) => {
    removeSavedQuote(id, langCode);
    setRefreshTick((n) => n + 1);
  };

  const handleExport = () => {
    const blob = new Blob([exportSavedQuotesJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lektio-quotes-${langCode}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMsg(useZh ? "已导出备份 JSON" : "Exported JSON backup");
    setTimeout(() => setBackupMsg(null), 2000);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    file.text().then((txt) => {
      try {
        const res = importSavedQuotesJson(txt, langCode);
        setRefreshTick((n) => n + 1);
        setBackupMsg(useZh ? `已导入 ${res.added} 条好句` : `Imported ${res.added} sentences`);
      } catch {
        setBackupMsg(useZh ? "导入失败：JSON 格式无效" : "Import failed: invalid JSON");
      }
      setTimeout(() => setBackupMsg(null), 2500);
    });
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[88vh] sm:max-h-[82vh] flex flex-col bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-stone-200 overflow-hidden pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-stone-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Bookmark className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-stone-900 truncate">
                {useZh ? "好句收藏夹" : "Saved Sentences"}
              </h2>
              <p className="text-xs text-stone-500">
                {useZh
                  ? `已收录 ${quotes.length} 条地道原句，随时回听复读`
                  : `${quotes.length} saved sentences ready to replay`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {backupMsg && <span className="text-[11px] font-semibold text-emerald-700 mr-1">{backupMsg}</span>}
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title={useZh ? "导入备份" : "Import backup"}
              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-stone-200 text-xs font-semibold text-stone-600 hover:bg-stone-100 transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{useZh ? "导入" : "Import"}</span>
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={quotes.length === 0}
              title={useZh ? "导出备份" : "Export backup"}
              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-stone-200 text-xs font-semibold text-stone-600 hover:bg-stone-100 disabled:opacity-40 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{useZh ? "导出" : "Export"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-10 h-10 rounded-full flex items-center justify-center text-stone-500 hover:bg-stone-100 hover:text-stone-900 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search */}
        {quotes.length > 0 && (
          <div className="px-5 py-3 border-b border-stone-100 bg-stone-50/70">
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={useZh ? "搜索好句、译文或来源书名..." : "Search sentences, notes, or titles..."}
                className="w-full h-10 pl-10 pr-4 rounded-xl border border-stone-200 bg-white text-sm text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
        )}

        {/* List */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {filtered.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-stone-100 text-stone-400 flex items-center justify-center mx-auto">
                <Bookmark className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-stone-700">
                {quotes.length === 0
                  ? useZh
                    ? "还没有收藏的句子"
                    : "No saved sentences yet"
                  : useZh
                    ? "没有匹配的收藏句子"
                    : "No matching sentences"}
              </p>
              <p className="text-xs text-stone-500 max-w-xs mx-auto leading-relaxed">
                {useZh
                  ? "阅读文章时，点单句右侧的书签按钮即可一键收进这里。"
                  : "Tap the bookmark icon next to any sentence while reading to save it here."}
              </p>
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs hover:border-stone-300 transition space-y-2"
              >
                <p className="text-[15px] leading-relaxed font-medium text-stone-900">{item.text}</p>
                {item.translation && (
                  <p className="text-xs leading-relaxed text-stone-500">{item.translation}</p>
                )}
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-stone-100">
                  <span className="text-[11px] text-stone-400 truncate">
                    {item.lessonTitle || (useZh ? "阅读摘录" : "Reader excerpt")}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSpeak(item.text)}
                      title={useZh ? "朗读原句" : "Listen"}
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-stone-600 hover:bg-emerald-50 hover:text-emerald-700 transition cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(item)}
                      title={useZh ? "复制句子" : "Copy"}
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-stone-600 hover:bg-stone-100 hover:text-stone-900 transition cursor-pointer"
                    >
                      {copiedId === item.id ? (
                        <Check className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      title={useZh ? "移除收藏" : "Remove"}
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-stone-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
