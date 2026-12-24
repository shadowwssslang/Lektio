"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  CornerDownLeft,
  Globe,
  Layers,
  Plus,
  Search,
  Settings,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { TARGET_LANGUAGES } from "@/lib/languages";
import { Lesson, VocabItem } from "@/lib/types";
import { NavTab } from "@/components/library/SidebarRail";

interface CommandItem {
  id: string;
  group: "actions" | "lessons" | "vocab" | "languages";
  title: string;
  subtitle?: string;
  badge?: string;
  keywords: string;
  run: () => void;
}

interface CommandPaletteProps {
  isZh: boolean;
  activeLangCode: string;
  lessons: Lesson[];
  vocabMap: Record<string, VocabItem>;
  dueReviewCount: number;
  onNavigateTab: (tab: NavTab) => void;
  onOpenLesson: (lessonId: string) => void;
  onOpenImport: () => void;
  onOpenReview: () => void;
  onSwitchLanguage: (langCode: string) => void;
}

export function CommandPalette({
  isZh,
  activeLangCode,
  lessons,
  vocabMap,
  dueReviewCount,
  onNavigateTab,
  onOpenLesson,
  onOpenImport,
  onOpenReview,
  onSwitchLanguage,
}: CommandPaletteProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape" && open) {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const q = query.trim().toLowerCase();
    const out: CommandItem[] = [];

    const actions: CommandItem[] = [
      {
        id: "act-import",
        group: "actions",
        title: isZh ? "导入文章 / 网址 / YouTube / 电子书" : "Import Article / URL / YouTube / EPUB",
        subtitle: isZh ? "打开导入弹窗" : "Open import modal",
        keywords: "import url youtube epub 导入 文章 电子书",
        run: () => {
          setOpen(false);
          onOpenImport();
        },
      },
      {
        id: "act-review",
        group: "actions",
        title: isZh ? "开始今日 SRS 间隔复习" : "Start Today's SRS Review",
        subtitle: dueReviewCount > 0
          ? isZh ? `当前待复习 ${dueReviewCount} 词` : `${dueReviewCount} due words`
          : isZh ? "打开复习卡片" : "Open review deck",
        badge: dueReviewCount > 0 ? String(dueReviewCount) : undefined,
        keywords: "srs review flashcard 复习 闪卡",
        run: () => {
          setOpen(false);
          onOpenReview();
        },
      },
      {
        id: "act-tab-library",
        group: "actions",
        title: isZh ? "前往书库首页" : "Go to Library",
        keywords: "library home books 书库 首页",
        run: () => {
          setOpen(false);
          onNavigateTab("library");
        },
      },
      {
        id: "act-tab-vocab",
        group: "actions",
        title: isZh ? "前往词汇本与快速标熟" : "Go to Vocabulary & Quick Known",
        keywords: "vocab vocabulary words quick known 词汇 生词 快速标熟",
        run: () => {
          setOpen(false);
          onNavigateTab("vocab");
        },
      },
      {
        id: "act-tab-stats",
        group: "actions",
        title: isZh ? "查看学习数据统计" : "View Reading Stats",
        keywords: "stats analytics progress 统计 数据",
        run: () => {
          setOpen(false);
          onNavigateTab("stats");
        },
      },
      {
        id: "act-tab-settings",
        group: "actions",
        title: isZh ? "打开设置" : "Open Settings",
        keywords: "settings preferences api key 设置",
        run: () => {
          setOpen(false);
          onNavigateTab("settings");
        },
      },
    ];

    for (const a of actions) {
      if (!q || a.title.toLowerCase().includes(q) || a.keywords.includes(q)) {
        out.push(a);
      }
    }

    // Lessons match
    let lessonHits = 0;
    for (const l of lessons) {
      const t = (l.title || "").toLowerCase();
      if (q ? t.includes(q) : lessonHits < 5) {
        out.push({
          id: `lesson-${l.id}`,
          group: "lessons",
          title: l.title || (isZh ? "未命名课程" : "Untitled Lesson"),
          subtitle: isZh ? "回车直接打开精读" : "Press Enter to open lesson",
          keywords: t,
          run: () => {
            setOpen(false);
            onOpenLesson(l.id);
          },
        });
        lessonHits++;
        if (lessonHits >= 8) break;
      }
    }

    // Vocabulary match (when typing >= 2 chars)
    if (q.length >= 2) {
      let vocabHits = 0;
      for (const v of Object.values(vocabMap)) {
        const term = (v.term || "").toLowerCase();
        const meaning = (v.meaning || "").toLowerCase();
        if (term.includes(q) || meaning.includes(q)) {
          const stLabel = v.status === 5 ? "K" : v.status === -1 ? "Ign" : `L${v.status}`;
          out.push({
            id: `vocab-${v.id || v.normalized_term}`,
            group: "vocab",
            title: v.term,
            subtitle: v.meaning || (isZh ? "点击前往词汇本查看" : "View in Vocabulary"),
            badge: stLabel,
            keywords: `${term} ${meaning}`,
            run: () => {
              setOpen(false);
              onNavigateTab("vocab");
            },
          });
          vocabHits++;
          if (vocabHits >= 8) break;
        }
      }
    }

    // Language switcher
    if (q.length >= 1) {
      for (const lang of TARGET_LANGUAGES) {
        if (lang.code === activeLangCode) continue;
        const hay = `${lang.code} ${lang.name} ${lang.nativeName}`.toLowerCase();
        if (hay.includes(q) || q.includes("lang") || q.includes("语")) {
          out.push({
            id: `lang-${lang.code}`,
            group: "languages",
            title: `${lang.flag} ${lang.nativeName}`,
            subtitle: isZh ? `切换学习语种为 ${lang.name}` : `Switch language to ${lang.name}`,
            keywords: hay,
            run: () => {
              setOpen(false);
              onSwitchLanguage(lang.code);
            },
          });
        }
      }
    }

    return out;
  }, [query, isZh, lessons, vocabMap, dueReviewCount, activeLangCode, onNavigateTab, onOpenLesson, onOpenImport, onOpenReview, onSwitchLanguage]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!open) return null;

  const groupLabels: Record<CommandItem["group"], string> = {
    actions: isZh ? "快捷操作" : "Quick Actions",
    lessons: isZh ? "我的课程与文章" : "My Lessons",
    vocab: isZh ? "词库匹配" : "Vocabulary",
    languages: isZh ? "切换语种" : "Switch Language",
  };

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === "Enter" && items[activeIdx]) {
      e.preventDefault();
      items[activeIdx].run();
    }
  }

  function renderIcon(item: CommandItem) {
    if (item.id === "act-import") return <Plus className="w-4 h-4 text-emerald-600 shrink-0" />;
    if (item.id === "act-review") return <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />;
    if (item.id === "act-tab-stats") return <TrendingUp className="w-4 h-4 text-stone-500 shrink-0" />;
    if (item.id === "act-tab-settings") return <Settings className="w-4 h-4 text-stone-500 shrink-0" />;
    if (item.group === "lessons") return <BookOpen className="w-4 h-4 text-stone-500 shrink-0" />;
    if (item.group === "vocab") return <Layers className="w-4 h-4 text-sky-600 shrink-0" />;
    if (item.group === "languages") return <Globe className="w-4 h-4 text-emerald-600 shrink-0" />;
    return <Search className="w-4 h-4 text-stone-400 shrink-0" />;
  }

  let lastGroup: string | null = null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-stone-950/45 backdrop-blur-[2px] flex items-start justify-center pt-[12vh] px-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-white border border-stone-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-stone-100">
          <Search className="w-4 h-4 text-stone-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isZh
                ? "搜索课程、词库、切换语种或执行快捷操作..."
                : "Search lessons, vocab, languages, or actions..."
            }
            className="flex-1 bg-transparent text-sm text-stone-900 placeholder:text-stone-400 outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[56vh] overflow-y-auto py-2">
          {items.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-stone-400">
              {isZh ? "没有匹配的结果" : "No matching results"}
            </div>
          ) : (
            items.map((item, idx) => {
              const showHeader = item.group !== lastGroup;
              lastGroup = item.group;
              const isSelected = idx === activeIdx;
              return (
                <div key={item.id}>
                  {showHeader && (
                    <div className="px-4 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                      {groupLabels[item.group]}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={item.run}
                    className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                      isSelected ? "bg-stone-100 text-stone-950" : "text-stone-700 hover:bg-stone-50"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {renderIcon(item)}
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{item.title}</div>
                        {item.subtitle && (
                          <div className="text-xs text-stone-500 truncate">{item.subtitle}</div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {item.badge && (
                        <span className="px-1.5 py-0.5 rounded-md bg-stone-200/80 text-[11px] font-semibold text-stone-700">
                          {item.badge}
                        </span>
                      )}
                      {isSelected && <CornerDownLeft className="w-3.5 h-3.5 text-stone-400" />}
                    </div>
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-stone-100 bg-stone-50/70 flex items-center justify-between text-[11px] text-stone-400">
          <span>{isZh ? "↑↓ 选择 · Enter 确认 · Esc 关闭" : "↑↓ Navigate · Enter Select · Esc Close"}</span>
          <span className="font-mono">Ctrl + K</span>
        </div>
      </div>
    </div>
  );
}
