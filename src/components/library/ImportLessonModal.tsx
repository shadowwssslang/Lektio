"use client";

import { useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Download,
  FileText,
  Film,
  Globe,
  Headphones,
  Loader2,
  Tv,
  Type,
  Upload,
  X,
} from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { parseEpubToCourse } from "@/lib/epubParser";
import { UIStrings } from "@/lib/i18n";
import { LanguageConfig } from "@/lib/languages";
import { countWords } from "@/lib/tokenizer";
import { CourseRecord } from "@/lib/types";

interface ImportLessonModalProps {
  open: boolean;
  initialMode?: "wizard" | "bulk";
  activeLang: LanguageConfig;
  t: UIStrings;
  onClose: () => void;
  onSubmit: (title: string, content: string, sourceUrl?: string) => Promise<void>;
  onBulkSubmit?: (items: { title: string; content: string }[]) => Promise<void>;
  onEpubCourseSubmit?: (course: CourseRecord) => Promise<void>;
  onPrivatePackSubmit?: (
    courses: CourseRecord[],
    onProgress: (done: number, total: number) => void
  ) => Promise<{ coursesCount: number; lessonsAdded: number; error?: string }>;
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
  t,
  onClose,
  onSubmit,
  onBulkSubmit,
  onEpubCourseSubmit,
  onPrivatePackSubmit,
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

  // Bulk files state
  const [bulkItems, setBulkItems] = useState<{ title: string; content: string }[]>([]);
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

  async function handleEpubChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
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

  async function handleBulkFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    const loaded: { title: string; content: string }[] = [];
    for (const f of files) {
      const raw = await f.text();
      const cleaned = cleanSubtitleText(raw, f.name);
      if (cleaned) {
        loaded.push({ title: f.name.replace(/\.[^.]+$/, ""), content: cleaned });
      }
    }
    setBulkItems((prev) => [...prev, ...loaded]);
  }

  async function handleFinalImport() {
    if (!title.trim() || !content.trim()) return;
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
                  ? "Paste any YouTube URL with captions/subtitles. LingFlow automatically extracts the transcript and formats paragraphs."
                  : "Paste any blog, news, or article URL. LingFlow extracts the clean readable text automatically."}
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
            /* Exact LingQ Bulk Lesson Import Modal */
            <div className="space-y-5">
              <p className="text-xs text-slate-500">
                Drop or select multiple text/subtitle files (<code>.txt</code>, <code>.srt</code>,{" "}
                <code>.vtt</code>) to create lessons in bulk for {activeLang.nativeName}.
              </p>

              <input
                ref={bulkInputRef}
                type="file"
                multiple
                accept=".txt,.srt,.vtt,.md"
                onChange={handleBulkFileChange}
                className="hidden"
              />

              <div
                onClick={() => bulkInputRef.current?.click()}
                className="border-2 border-dashed border-blue-300 bg-blue-50/40 hover:bg-blue-50 rounded-2xl p-10 text-center space-y-2 transition cursor-pointer"
              >
                <Upload className="w-8 h-8 text-blue-600 mx-auto" />
                <div className="text-sm font-bold text-slate-800">
                  Click to choose .txt / .srt / .vtt files
                </div>
                <div className="text-xs text-slate-500">
                  Subtitle timestamps are cleaned automatically
                </div>
              </div>

              {bulkItems.length > 0 && (
                <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
                  {bulkItems.map((it, idx) => (
                    <div key={idx} className="px-3.5 py-2 flex items-center justify-between">
                      <span className="font-bold text-slate-800 truncate">{it.title}</span>
                      <span className="text-slate-400">
                        {countWords(it.content, activeLang.bcp47)} words
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setMode("wizard")}
                  className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                >
                  ← Switch to Single Lesson Wizard
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={resetAndClose}
                    className="px-4 py-2 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    disabled={bulkItems.length === 0 || creating}
                    onClick={handleBulkImportConfirm}
                    className="px-5 py-2 rounded-lg bg-[#38a169] hover:bg-[#2f855a] disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                  >
                    {creating ? "Importing..." : `Import (${bulkItems.length})`}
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
                    Bulk Lesson Import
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

              {/* Free Browser Extension Download Card (Chrome / Edge, zero store fee) */}
              <div className="rounded-2xl border border-stone-200/90 bg-stone-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-extrabold text-stone-900 flex items-center gap-2">
                    <span>Lektio 浏览器扩展（Chrome / Edge 免费版 v1.2）</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                      一键导 YouTube 字幕 & 网页全文
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-500 leading-relaxed">
                    下载解压 → 打开 <code className="px-1 py-0.5 rounded bg-white border border-stone-200 text-stone-700">chrome://extensions</code> 开启右上角「开发者模式」→ 点「加载已解压的扩展程序」选中解压文件夹即可。
                  </p>
                </div>
                <a
                  href="/downloads/Lektio-Importer-v1.2.0.zip"
                  download="Lektio-Importer-v1.2.0.zip"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-stone-950 hover:bg-stone-800 text-white text-xs font-bold transition shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  下载扩展 (.zip)
                </a>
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
