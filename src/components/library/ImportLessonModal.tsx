"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Download,
  FileArchive,
  FileText,
  Film,
  Globe,
  Headphones,
  Loader2,
  SkipForward,
  Tv,
  Type,
  Upload,
  X,
} from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import {
  type BatchBookResult,
  type BatchImportSummary,
  runBrowserBatchImport,
} from "@/lib/browserBatchImport";
import { parseEpubToCourse } from "@/lib/epubParser";
import { UIStrings } from "@/lib/i18n";
import { LanguageConfig } from "@/lib/languages";
import { COMMUNITY_QQ_GROUP_ID, COMMUNITY_QQ_GROUP_URL, FREE_IMPORT_LIMIT } from "@/lib/plan";
import { countWords } from "@/lib/tokenizer";
import { CourseRecord } from "@/lib/types";

interface ImportLessonModalProps {
  open: boolean;
  initialMode?: "wizard" | "bulk";
  activeLang: LanguageConfig;
  userId?: string;
  isPaidUser?: boolean;
  existingImportCount?: number;
  t: UIStrings;
  onClose: () => void;
  onSubmit: (title: string, content: string, sourceUrl?: string) => Promise<void>;
  onBulkSubmit?: (items: { title: string; content: string }[]) => Promise<void>;
  onEpubCourseSubmit?: (course: CourseRecord) => Promise<void>;
  onPrivatePackSubmit?: (
    courses: CourseRecord[],
    onProgress: (done: number, total: number) => void
  ) => Promise<{ coursesCount: number; lessonsAdded: number; error?: string }>;
  onBatchImportComplete?: () => Promise<void> | void;
}

/** Strip SRT/VTT subtitle timestamps and indices into clean readable text */
function cleanSubtitleText(raw: string, fileName: string): string {
  if (!/\.(srt|vtt)$/i.test(fileName)) return raw.trim();
  return raw
    .replace(/^WEBVTT.*$/gim, "")
    .replace(/^\d+\s*$/gm, "")
    .replace(/\d{2}:\d{2}:\d{2}[.,]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[.,]\d{3}.*$/gm, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function ImportLessonModal({
  open,
  initialMode = "wizard",
  activeLang,
  userId,
  isPaidUser = false,
  existingImportCount = 0,
  t,
  onClose,
  onSubmit,
  onBulkSubmit,
  onEpubCourseSubmit,
  onPrivatePackSubmit,
  onBatchImportComplete,
}: ImportLessonModalProps) {
  const [mode, setMode] = useState<"wizard" | "bulk" | "url" | "youtube">(initialMode);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [sourceUrl, setSourceUrl] = useState<string | undefined>(undefined);
  const [creating, setCreating] = useState(false);

  // Remote URL / YouTube / EPUB state
  const [remoteInput, setRemoteInput] = useState("");
  const [fetchingRemote, setFetchingRemote] = useState(false);
  const [importError, setImportError] = useState("");

  // Bulk files state (subtitle .srt/.vtt + browser batch ebook .zip/.epub/.txt/.md)
  const [bulkItems, setBulkItems] = useState<{ title: string; content: string }[]>([]);
  const [batchFiles, setBatchFiles] = useState<File[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchResults, setBatchResults] = useState<BatchBookResult[]>([]);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number }>({
    current: 0,
    total: 0,
  });
  const [batchSummary, setBatchSummary] = useState<BatchImportSummary | null>(null);
  const [packProgress, setPackProgress] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const epubInputRef = useRef<HTMLInputElement | null>(null);
  const packInputRef = useRef<HTMLInputElement | null>(null);
  const bulkInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  function resetAndClose() {
    setMode(initialMode);
    setStep(1);
    setTitle("");
    setContent("");
    setSourceUrl(undefined);
    setRemoteInput("");
    setImportError("");
    setBulkItems([]);
    setBatchFiles([]);
    setIsDragOver(false);
    setBatchRunning(false);
    setBatchResults([]);
    setBatchProgress({ current: 0, total: 0 });
    setBatchSummary(null);
    onClose();
  }

  async function handlePrivatePackChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !onPrivatePackSubmit) return;
    setFetchingRemote(true);
    setImportError("");
    setPackProgress("Reading private course pack...");
    try {
      const parsed = JSON.parse(await file.text()) as { courses?: CourseRecord[] };
      const courses = Array.isArray(parsed.courses) ? parsed.courses : [];
      if (courses.length === 0) {
        throw new Error("No courses found in this JSON pack.");
      }
      const res = await onPrivatePackSubmit(courses, (done, total) => {
        setPackProgress(`Uploading private lessons to your cloud account: ${done} / ${total}...`);
      });
      if (res.error) {
        setImportError(res.error);
      } else {
        resetAndClose();
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Failed to import private pack.");
    } finally {
      setFetchingRemote(false);
      setPackProgress("");
    }
  }

  function guardFreeImportLimit(incomingCount = 1): boolean {
    if (isPaidUser) return true;
    if (existingImportCount + incomingCount > FREE_IMPORT_LIMIT) {
      setImportError(
        `免费版累计可导入 ${FREE_IMPORT_LIMIT} 篇内容（当前已有 ${existingImportCount} 篇）。升级 Pro 即可解锁无限 EPUB / 网页 / YouTube 导入。`
      );
      return false;
    }
    return true;
  }

  async function handleEpubChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!guardFreeImportLimit(1)) {
      e.target.value = "";
      return;
    }
    setFetchingRemote(true);
    setImportError("");
    try {
      const course = await parseEpubToCourse(file, activeLang.code);
      if (onEpubCourseSubmit) {
        await onEpubCourseSubmit(course);
        resetAndClose();
      } else {
        const ch1 = course.chapters[0];
        setTitle(ch1.title);
        setContent(ch1.content);
        setStep(3);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Failed to parse .epub file.");
    } finally {
      setFetchingRemote(false);
      e.target.value = "";
    }
  }

  async function handleFetchRemote(kind: "url" | "youtube") {
    if (!remoteInput.trim()) return;
    setFetchingRemote(true);
    setImportError("");
    try {
      const endpoint = kind === "youtube" ? "/api/import/youtube" : "/api/import/url";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: remoteInput.trim(), lang: activeLang.code }),
      });
      const data = await res.json();
      if (!res.ok || !data.content) {
        throw new Error(data.error || "Import failed");
      }
      setTitle(data.title || remoteInput.trim());
      setContent(data.content);
      setSourceUrl(data.sourceUrl || remoteInput.trim());
      setMode("wizard");
      setStep(3);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Could not fetch content.");
    } finally {
      setFetchingRemote(false);
    }
  }

  async function handleSingleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const raw = await file.text();
    const cleaned = cleanSubtitleText(raw, file.name);
    setTitle(file.name.replace(/\.[^.]+$/, ""));
    setContent(cleaned);
    setStep(2);
  }

  async function queueBulkFiles(incoming: File[]) {
    if (incoming.length === 0) return;
    setImportError("");
    setBatchSummary(null);
    setBatchResults([]);

    const ebookFiles: File[] = [];
    const subtitleFiles: File[] = [];
    for (const f of incoming) {
      const name = f.name.toLowerCase();
      if (name.endsWith(".zip") || name.endsWith(".epub") || name.endsWith(".txt") || name.endsWith(".md")) {
        ebookFiles.push(f);
      } else if (name.endsWith(".srt") || name.endsWith(".vtt")) {
        subtitleFiles.push(f);
      }
    }

    if (ebookFiles.length > 0) {
      setBatchFiles((prev) => {
        const seen = new Set(prev.map((p) => `${p.name}:${p.size}`));
        const next = [...prev];
        for (const f of ebookFiles) {
          const k = `${f.name}:${f.size}`;
          if (!seen.has(k)) {
            seen.add(k);
            next.push(f);
          }
        }
        return next;
      });
    }

    if (subtitleFiles.length > 0) {
      const loaded: { title: string; content: string }[] = [];
      for (const f of subtitleFiles) {
        const raw = await f.text();
        const cleaned = cleanSubtitleText(raw, f.name);
        if (cleaned) {
          loaded.push({ title: f.name.replace(/\.[^.]+$/, ""), content: cleaned });
        }
      }
      if (loaded.length > 0) {
        setBulkItems((prev) => [...prev, ...loaded]);
      }
    }
  }

  async function handleBulkFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    await queueBulkFiles(files);
  }

  async function handleBulkDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (batchRunning) return;
    const files = Array.from(e.dataTransfer.files || []);
    await queueBulkFiles(files);
  }

  async function handleStartBatchImport() {
    if (batchFiles.length === 0 || batchRunning) return;
    if (!guardFreeImportLimit(batchFiles.length)) return;
    setBatchRunning(true);
    setImportError("");
    setBatchSummary(null);
    setBatchResults([]);
    setBatchProgress({ current: 0, total: batchFiles.length });
    try {
      const summary = await runBrowserBatchImport({
        files: batchFiles,
        fallbackUserId: userId || "local",
        languageCode: activeLang.code,
        onUpdate: (results, current, total) => {
          setBatchResults(results);
          setBatchProgress({ current, total });
        },
      });
      setBatchSummary(summary);
      setBatchFiles([]);
      if (summary.successCount > 0 && onBatchImportComplete) {
        await onBatchImportComplete();
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "批量导入失败，请稍后重试。");
    } finally {
      setBatchRunning(false);
    }
  }

  async function handleFinalImport() {
    if (!title.trim() || !content.trim()) return;
    if (!guardFreeImportLimit(1)) return;
    setCreating(true);
    try {
      await onSubmit(title, content, sourceUrl);
      resetAndClose();
    } finally {
      setCreating(false);
    }
  }

  async function handleBulkImportConfirm() {
    if (bulkItems.length === 0) return;
    setCreating(true);
    try {
      if (onBulkSubmit) {
        await onBulkSubmit(bulkItems);
      } else {
        for (const item of bulkItems) {
          await onSubmit(item.title, item.content);
        }
      }
      resetAndClose();
    } finally {
      setCreating(false);
    }
  }

  const wordCount = content.trim() ? countWords(content, activeLang.bcp47) : 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl max-w-3xl w-full border border-slate-200 overflow-hidden my-auto">
        {/* Top Bar with Back + Mode Toggle / 3-Step Horizontal Stepper */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {mode === "wizard" && step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2) : 1))}
                className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <CountryFlag langCode={activeLang.code} size={20} />
                <span className="text-xs font-extrabold text-slate-900">
                  {activeLang.nativeName}
                </span>
              </div>
            )}
          </div>

          {mode === "wizard" ? (
            /* Exact LingQ 3-Step Stepper: 1 Select Source -> 2 Add Content -> 3 Review & Import */
            <div className="hidden sm:flex items-center gap-3 text-xs font-bold">
              {(
                [
                  { n: 1, label: "Select Source" },
                  { n: 2, label: "Add Content" },
                  { n: 3, label: "Review & Import" },
                ] as const
              ).map((s, idx) => (
                <div key={s.n} className="flex items-center gap-2">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-extrabold ${
                      step > s.n
                        ? "bg-[#38a169] text-white"
                        : step === s.n
                        ? "bg-blue-600 text-white"
                        : "border border-slate-300 text-slate-400"
                    }`}
                  >
                    {step > s.n ? <Check className="w-3.5 h-3.5" /> : s.n}
                  </span>
                  <span className={step === s.n ? "text-slate-900" : "text-slate-400"}>
                    {s.label}
                  </span>
                  {idx < 2 && <span className="w-5 h-px bg-slate-200" />}
                </div>
              ))}
            </div>
          ) : (
            <span className="text-sm font-extrabold text-slate-900">Bulk Lesson Import</span>
          )}

          <button
            type="button"
            onClick={resetAndClose}
            className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* BODY */}
        <div className="p-6 sm:p-8">
          {mode === "url" || mode === "youtube" ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-slate-900">
                  {mode === "youtube" ? "Import YouTube Video Subtitles" : "Import Web Article by URL"}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setImportError("");
                    setMode("wizard");
                  }}
                  className="text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  ← Back
                </button>
              </div>
              <p className="text-xs text-slate-500">
                {mode === "youtube"
                  ? "Paste any YouTube URL with captions/subtitles. Lektio automatically extracts the transcript and formats paragraphs."
                  : "Paste any blog, news, or article URL. Lektio extracts the clean readable text automatically."}
              </p>
              <input
                type="url"
                autoFocus
                value={remoteInput}
                onChange={(e) => setRemoteInput(e.target.value)}
                placeholder={
                  mode === "youtube"
                    ? "https://www.youtube.com/watch?v=..."
                    : "https://example.com/article"
                }
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:border-slate-500"
              />
              {importError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                  {importError}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setMode("wizard")}
                  className="px-4 py-2 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  disabled={!remoteInput.trim() || fetchingRemote}
                  onClick={() => handleFetchRemote(mode)}
                  className="px-6 py-2 rounded-lg bg-[#38a169] hover:bg-[#2f855a] disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {fetchingRemote && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {fetchingRemote ? "Fetching..." : "Extract & Review"}
                </button>
              </div>
            </div>
          ) : mode === "bulk" ? (
            /* Paper-and-Ink Browser Batch Import (.zip / .epub / .txt / .md + .srt / .vtt) */
            <div className="space-y-5 rounded-2xl bg-[#FAFAF9] text-[#0C0A09] dark:bg-[#1C1B19] dark:text-[#E2DDD3] p-5 border border-[#0C0A09]/10 dark:border-[#E2DDD3]/12">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-extrabold tracking-tight text-[#0C0A09] dark:text-[#E2DDD3]">
                    网页端批量导入（纯浏览器本地解析）
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border border-[#0C0A09]/15 dark:border-[#E2DDD3]/20 text-[#0C0A09]/70 dark:text-[#E2DDD3]/75">
                    仅写入你的私人书库
                  </span>
                </div>
                <p className="text-xs text-[#0C0A09]/65 dark:text-[#E2DDD3]/65 leading-relaxed">
                  拖入 <code className="px-1 py-0.5 rounded bg-[#0C0A09]/5 dark:bg-[#E2DDD3]/10">.zip</code> 压缩包或多选{" "}
                  <code className="px-1 py-0.5 rounded bg-[#0C0A09]/5 dark:bg-[#E2DDD3]/10">.epub</code> /{" "}
                  <code className="px-1 py-0.5 rounded bg-[#0C0A09]/5 dark:bg-[#E2DDD3]/10">.txt</code> /{" "}
                  <code className="px-1 py-0.5 rounded bg-[#0C0A09]/5 dark:bg-[#E2DDD3]/10">.md</code>
                  ，自动递归解压、分章、提取封面、标定 B1–C2 难度并按书名去重。目标语种：{activeLang.nativeName}。
                </p>
              </div>

              <input
                ref={bulkInputRef}
                type="file"
                multiple
                accept=".zip,.epub,.txt,.md,.srt,.vtt"
                onChange={handleBulkFileChange}
                className="hidden"
              />

              <div
                onClick={() => !batchRunning && bulkInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!batchRunning) setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleBulkDrop}
                className={`border-2 border-dashed rounded-2xl p-8 text-center space-y-2 transition ${
                  batchRunning
                    ? "border-[#0C0A09]/15 dark:border-[#E2DDD3]/15 opacity-60 cursor-not-allowed"
                    : isDragOver
                    ? "border-[#0C0A09] dark:border-[#E2DDD3] bg-[#0C0A09]/5 dark:bg-[#E2DDD3]/8 cursor-pointer"
                    : "border-[#0C0A09]/20 dark:border-[#E2DDD3]/20 hover:border-[#0C0A09]/45 dark:hover:border-[#E2DDD3]/45 bg-transparent cursor-pointer"
                }`}
              >
                <div className="mx-auto w-10 h-10 rounded-full border border-[#0C0A09]/15 dark:border-[#E2DDD3]/20 flex items-center justify-center">
                  {batchRunning ? (
                    <Loader2 className="w-5 h-5 animate-spin text-[#0C0A09] dark:text-[#E2DDD3]" />
                  ) : (
                    <FileArchive className="w-5 h-5 text-[#0C0A09] dark:text-[#E2DDD3]" />
                  )}
                </div>
                <div className="text-sm font-bold text-[#0C0A09] dark:text-[#E2DDD3]">
                  {batchRunning
                    ? "正在浏览器端批量解析与写入..."
                    : "拖入 .zip 或点击多选 .epub / .txt / .md"}
                </div>
                <div className="text-[11px] text-[#0C0A09]/55 dark:text-[#E2DDD3]/55">
                  自动忽略 __MACOSX/ 与 ._ 隐藏文件 · 无封面或上传受限会自动静默降级
                </div>
              </div>

              {importError && (
                <div className="px-3.5 py-2.5 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{importError}</span>
                </div>
              )}

              {/* Selected ebook files queue before start */}
              {batchFiles.length > 0 && !batchRunning && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#0C0A09]/70 dark:text-[#E2DDD3]/70">
                    <span>已选待处理文件（{batchFiles.length}）</span>
                    <button
                      type="button"
                      onClick={() => setBatchFiles([])}
                      className="underline hover:opacity-80 cursor-pointer"
                    >
                      清空列表
                    </button>
                  </div>
                  <div className="max-h-36 overflow-y-auto rounded-xl border border-[#0C0A09]/12 dark:border-[#E2DDD3]/15 divide-y divide-[#0C0A09]/8 dark:divide-[#E2DDD3]/10 text-xs">
                    {batchFiles.map((f, idx) => (
                      <div key={`${f.name}-${idx}`} className="px-3.5 py-2 flex items-center justify-between gap-3">
                        <span className="font-semibold truncate">{f.name}</span>
                        <span className="text-[11px] text-[#0C0A09]/50 dark:text-[#E2DDD3]/50 shrink-0 tabular-nums">
                          {f.size > 1024 * 1024
                            ? `${(f.size / (1024 * 1024)).toFixed(1)} MB`
                            : `${Math.max(1, Math.round(f.size / 1024))} KB`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Live progress bar & per-book result list */}
              {(batchRunning || batchResults.length > 0) && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>
                        {batchRunning
                          ? `处理进度：${batchProgress.current} / ${batchProgress.total}`
                          : batchSummary
                          ? `导入完成：成功 ${batchSummary.successCount} · 已存在跳过 ${batchSummary.skippedCount} · 损坏跳过 ${batchSummary.corruptedCount}`
                          : "处理结果"}
                      </span>
                      {batchProgress.total > 0 && (
                        <span className="tabular-nums text-[11px] text-[#0C0A09]/60 dark:text-[#E2DDD3]/60">
                          {Math.min(
                            100,
                            Math.round((batchProgress.current / batchProgress.total) * 100)
                          )}
                          %
                        </span>
                      )}
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#0C0A09]/10 dark:bg-[#E2DDD3]/15 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0C0A09] dark:bg-[#E2DDD3] transition-all duration-300"
                        style={{
                          width: `${
                            batchProgress.total > 0
                              ? Math.min(
                                  100,
                                  Math.round((batchProgress.current / batchProgress.total) * 100)
                                )
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="max-h-56 overflow-y-auto rounded-xl border border-[#0C0A09]/12 dark:border-[#E2DDD3]/15 divide-y divide-[#0C0A09]/8 dark:divide-[#E2DDD3]/10 text-xs">
                    {batchResults.map((item) => (
                      <div key={item.id} className="px-3.5 py-2.5 flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            {item.status === "processing" && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-[#0C0A09] dark:text-[#E2DDD3]" />
                            )}
                            {item.status === "success" && (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#0C0A09] dark:text-[#E2DDD3]" />
                            )}
                            {item.status === "skipped_exists" && (
                              <SkipForward className="w-3.5 h-3.5 shrink-0 text-[#0C0A09]/55 dark:text-[#E2DDD3]/55" />
                            )}
                            {item.status === "corrupted" && (
                              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-600 dark:text-red-400" />
                            )}
                            {item.status === "pending" && (
                              <span className="w-2 h-2 rounded-full bg-[#0C0A09]/25 dark:bg-[#E2DDD3]/25 shrink-0 ml-0.5" />
                            )}
                            <span className="font-bold truncate">{item.title || item.fileName}</span>
                            {item.level && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold border border-[#0C0A09]/20 dark:border-[#E2DDD3]/25 shrink-0">
                                {item.level}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#0C0A09]/60 dark:text-[#E2DDD3]/60 pl-5">
                            {item.stage
                              ? item.stage
                              : item.status === "success"
                              ? `已写入 ${item.chaptersCount ?? 0} 章 · ${(item.totalWords ?? 0).toLocaleString()} 词${
                                  item.coverUploaded ? " · 含封面" : ""
                                }`
                              : item.reason || item.fileName}
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                            item.status === "success"
                              ? "bg-[#0C0A09] text-[#FAFAF9] dark:bg-[#E2DDD3] dark:text-[#1C1B19]"
                              : item.status === "corrupted"
                              ? "border border-red-300 dark:border-red-500/40 text-red-700 dark:text-red-300"
                              : "border border-[#0C0A09]/15 dark:border-[#E2DDD3]/20 text-[#0C0A09]/65 dark:text-[#E2DDD3]/65"
                          }`}
                        >
                          {item.status === "success"
                            ? "成功"
                            : item.status === "skipped_exists"
                            ? "已存在跳过"
                            : item.status === "corrupted"
                            ? "损坏跳过"
                            : item.status === "processing"
                            ? "处理中"
                            : "等待中"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Optional legacy .srt/.vtt subtitle queue */}
              {bulkItems.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#0C0A09]/70 dark:text-[#E2DDD3]/70">
                    字幕文件队列（.srt / .vtt，{bulkItems.length}）
                  </div>
                  <div className="max-h-28 overflow-y-auto border border-[#0C0A09]/12 dark:border-[#E2DDD3]/15 rounded-xl divide-y divide-[#0C0A09]/8 dark:divide-[#E2DDD3]/10 text-xs">
                    {bulkItems.map((it, idx) => (
                      <div key={idx} className="px-3.5 py-2 flex items-center justify-between">
                        <span className="font-bold truncate">{it.title}</span>
                        <span className="text-[#0C0A09]/50 dark:text-[#E2DDD3]/50 tabular-nums">
                          {countWords(it.content, activeLang.bcp47)} words
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  disabled={batchRunning}
                  onClick={() => setMode("wizard")}
                  className="text-xs font-bold text-[#0C0A09]/70 dark:text-[#E2DDD3]/75 hover:underline disabled:opacity-40 cursor-pointer"
                >
                  ← 返回单本导入向导
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={batchRunning}
                    onClick={resetAndClose}
                    className="px-4 py-2 rounded-lg text-xs font-bold border border-[#0C0A09]/15 dark:border-[#E2DDD3]/20 text-[#0C0A09] dark:text-[#E2DDD3] hover:bg-[#0C0A09]/5 dark:hover:bg-[#E2DDD3]/8 disabled:opacity-40 cursor-pointer"
                  >
                    {batchSummary ? "完成并关闭" : t.cancel}
                  </button>
                  {bulkItems.length > 0 && (
                    <button
                      type="button"
                      disabled={creating || batchRunning}
                      onClick={handleBulkImportConfirm}
                      className="px-4 py-2 rounded-lg border border-[#0C0A09]/25 dark:border-[#E2DDD3]/30 text-xs font-bold disabled:opacity-40 cursor-pointer"
                    >
                      {creating ? "导入字幕中..." : `导入字幕 (${bulkItems.length})`}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={batchFiles.length === 0 || batchRunning}
                    onClick={handleStartBatchImport}
                    className="px-5 py-2 rounded-lg bg-[#0C0A09] text-[#FAFAF9] dark:bg-[#E2DDD3] dark:text-[#1C1B19] hover:opacity-90 disabled:opacity-35 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {batchRunning && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {batchRunning
                      ? "批量导入中..."
                      : `开始批量导入 (${batchFiles.length})`}
                  </button>
                </div>
              </div>
            </div>
          ) : step === 1 ? (
            /* STEP 1: Exact LingQ "Real progress starts with real content." 3-Column Green-Bordered Selector */
            <div className="space-y-6">
              <div className="text-center space-y-1.5">
                <h2 className="text-2xl font-extrabold text-slate-900">
                  Real progress starts with{" "}
                  <span className="text-blue-600">real content.</span>
                </h2>
                <p className="text-xs text-slate-500">
                  Choose a source to import into your {activeLang.nativeName} library.
                </p>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.srt,.vtt,.md"
                onChange={handleSingleFileChange}
                className="hidden"
              />
              <input
                ref={epubInputRef}
                type="file"
                accept=".epub"
                onChange={handleEpubChange}
                className="hidden"
              />
              <input
                ref={packInputRef}
                type="file"
                accept=".json"
                onChange={handlePrivatePackChange}
                className="hidden"
              />
              {importError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                  {importError}
                </div>
              )}
              {fetchingRemote && (
                <div className="px-3.5 py-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-700 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {packProgress || "Parsing .epub chapters..."}
                </div>
              )}

              <div className="rounded-2xl border border-[#78b88a] bg-[#fafdf9] p-5 grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* Col 1: Do it Yourself */}
                <div className="space-y-2.5">
                  <div className="text-xs font-extrabold text-slate-700 px-1">Do it Yourself</div>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-xs font-bold text-slate-800 transition cursor-pointer"
                  >
                    <Type className="w-4 h-4 text-blue-600" />
                    Type or Paste
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-xs font-bold text-slate-800 transition cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-emerald-600" />
                    Text & Subtitles (.txt/.srt)
                  </button>
                  <button
                    type="button"
                    onClick={() => epubInputRef.current?.click()}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-xs font-bold text-slate-800 transition cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4 text-indigo-600" />
                    Ebook (.epub → Auto Chapters)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("bulk")}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-xs font-bold text-slate-800 transition cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-amber-600" />
                    批量导入 (.zip / .epub / .txt / .md)
                  </button>
                  {onPrivatePackSubmit && (
                    <button
                      type="button"
                      onClick={() => packInputRef.current?.click()}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 hover:border-emerald-400 text-xs font-bold text-emerald-900 transition cursor-pointer"
                    >
                      <Upload className="w-4 h-4 text-emerald-700" />
                      导入私有课程包 (.json · 仅本人可见)
                    </button>
                  )}
                </div>

                {/* Col 2: Streaming Platforms */}
                <div className="space-y-2.5">
                  <div className="text-xs font-extrabold text-slate-700 px-1">
                    Streaming Platforms
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setImportError("");
                      setRemoteInput("");
                      setMode("youtube");
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-xs font-bold text-slate-800 transition cursor-pointer"
                  >
                    <Film className="w-4 h-4 text-red-600" />
                    YouTube URL (Auto Subtitles)
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-xs font-bold text-slate-800 transition cursor-pointer"
                  >
                    <Tv className="w-4 h-4 text-red-500" />
                    Netflix / Video .srt
                  </button>
                </div>

                {/* Col 3: Podcasts & Web */}
                <div className="space-y-2.5">
                  <div className="text-xs font-extrabold text-slate-700 px-1">Podcasts & Web</div>
                  <button
                    type="button"
                    onClick={() => {
                      setImportError("");
                      setRemoteInput("");
                      setMode("url");
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-xs font-bold text-slate-800 transition cursor-pointer"
                  >
                    <Globe className="w-4 h-4 text-sky-600" />
                    Web Article / Blog URL
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-xs font-bold text-slate-800 transition cursor-pointer"
                  >
                    <Headphones className="w-4 h-4 text-purple-600" />
                    Podcast Transcript
                  </button>
                </div>
              </div>

              {/* Extension Detection Status / Chrome Web Store Review Notice */}
              {typeof document !== "undefined" &&
              document.documentElement?.dataset?.lektioExtVersion ? (
                <div className="rounded-xl border border-emerald-200/90 bg-emerald-50/80 px-3.5 py-2.5 flex items-center gap-2 text-[11px] font-semibold text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    已检测到 Lektio 插件 v
                    {document.documentElement.dataset.lektioExtVersion}
                    （自动同步能力分与 L2→L1 降级）
                  </span>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-200/90 bg-amber-50/80 px-3.5 py-2.5 flex items-start gap-2.5">
                  <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-200/80 text-[10px] font-black text-amber-900">
                    i
                  </span>
                  <p className="text-[11px] text-amber-950/90 leading-relaxed">
                    <strong className="font-extrabold text-amber-950">Chrome 应用商店版本已提交审核中</strong>
                    （预计约 1–2 周内审核完成，届时 Chrome / Edge 用户可直接商店一键安装、自动更新）。
                    现在就想体验的话，可以直接使用下方的一键脚本或手动压缩包安装。
                  </p>
                </div>
              )}

              {/* Free Browser Extension Download Card (Chrome / Edge, zero store fee) */}
              <div className="rounded-2xl border border-stone-200/90 bg-stone-50/80 p-4 space-y-3">
                <div className="text-xs font-extrabold text-stone-900 flex items-center gap-2 flex-wrap">
                  <span>Lektio 浏览器扩展（Chrome / Edge 免费版 v2.7.4）</span>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                    YouTube 多语言字幕侧栏 & 双向词库同步 · 一键导入精读
                  </span>
                </div>

                {/* Separated 2-column download cards: pure extension zip vs. Windows one-click updater script */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Card 1: Pure Extension Files (.zip) */}
                  <div className="rounded-xl bg-white border border-stone-200/80 p-3.5 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-stone-900">
                          插件文件包（.zip）
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 text-[10px] font-semibold">
                          Win / Mac 通用
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 leading-relaxed">
                        纯扩展程序文件，不含脚本。解压到任意固定目录 → 浏览器扩展页开{" "}
                        <strong className="text-stone-700">开发者模式</strong> →{" "}
                        <strong className="text-stone-700">加载已解压的扩展程序</strong>。
                      </p>
                    </div>
                    <a
                      href="/downloads/Lektio-Companion-latest.zip"
                      download="Lektio-Companion-v2.7.4.zip"
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-950 hover:bg-stone-800 text-white text-xs font-bold transition whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      下载插件文件包 v2.7.4 (.zip)
                    </a>
                  </div>

                  {/* Card 2: Windows One-Click Update / Install Script (.bat) */}
                  <div className="rounded-xl bg-white border border-stone-200/80 p-3.5 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-stone-900">
                          Windows 一键更新脚本（.bat）
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-semibold">
                          自动拉取最新版
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 leading-relaxed">
                        双击自动下载并覆盖解压到{" "}
                        <code className="px-1 rounded bg-stone-100 text-stone-700">C:\LektioExt</code>{" "}
                        并打开扩展页（若提示拦截点 <strong className="text-stone-700">保留 / 仍要运行</strong>；更新后点{" "}
                        <strong className="text-stone-700">↻</strong> + <strong className="text-stone-700">F5</strong>）。
                      </p>
                    </div>
                    <a
                      href="/downloads/Lektio-OneClick-Install.bat"
                      download="Lektio-Update.bat"
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-900 text-xs font-bold transition whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      下载一键更新脚本 (.bat)
                    </a>
                  </div>
                </div>

                <div className="pt-1 flex items-center justify-between gap-2 text-[11px] text-stone-500">
                  <span>安装或同步遇到问题？进群直接发截图反馈：</span>
                  <a
                    href={COMMUNITY_QQ_GROUP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-emerald-700 hover:text-emerald-800 underline underline-offset-2 whitespace-nowrap"
                  >
                    QQ 种子群 {COMMUNITY_QQ_GROUP_ID}
                  </a>
                </div>
              </div>
            </div>
          ) : step === 2 ? (
            /* STEP 2: Add Content */
            <div className="space-y-4">
              <h2 className="text-lg font-extrabold text-slate-900">Type or paste any text</h2>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.newLessonTitle}
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold focus:outline-none focus:border-slate-500"
              />
              <textarea
                rows={8}
                dir={activeLang.rtl ? "rtl" : "ltr"}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={t.newLessonContent}
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm leading-relaxed focus:outline-none focus:border-slate-500"
              />
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  disabled={!content.trim()}
                  onClick={() => {
                    if (!title.trim()) {
                      setTitle(content.trim().slice(0, 36));
                    }
                    setStep(3);
                  }}
                  className="px-7 py-2.5 rounded-full bg-[#38a169] hover:bg-[#2f855a] disabled:opacity-40 text-white text-sm font-bold shadow-xs cursor-pointer"
                >
                  Review & Import
                </button>
              </div>
            </div>
          ) : (
            /* STEP 3: Review & Import */
            <div className="space-y-5">
              <h2 className="text-lg font-extrabold text-slate-900">Review & Import</h2>
              <div className="rounded-2xl bg-[#faf8f0] border border-black/5 p-5 space-y-2">
                <div className="font-serif text-xl font-bold text-slate-900">{title}</div>
                <div className="text-xs font-semibold text-slate-500">
                  {activeLang.nativeName} · {wordCount} words · Native Voice:{" "}
                  {activeLang.voices[0]?.label}
                </div>
                <p
                  dir={activeLang.rtl ? "rtl" : "ltr"}
                  className="text-sm text-slate-700 line-clamp-5 pt-2 leading-relaxed"
                >
                  {content}
                </p>
              </div>
              <div className="flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-5 py-2.5 rounded-full border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Edit Text
                </button>
                <button
                  type="button"
                  disabled={creating}
                  onClick={handleFinalImport}
                  className="px-7 py-2.5 rounded-full bg-[#38a169] hover:bg-[#2f855a] text-white text-sm font-bold shadow-sm cursor-pointer"
                >
                  {creating ? "Creating..." : t.createLesson}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
