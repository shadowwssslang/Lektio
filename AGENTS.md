# AGENTS.md — LingFlow Developer & AI Handoff Guide

> Read this file first before modifying code. Keep modules small, focused, and strictly typed so any AI assistant (Antigravity, Codex, Claude Code, Cursor) can edit single files safely without breaking unrelated features.

## 1. Tech Stack & Commands
- **Stack**: Next.js 16.5 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4 (`@tailwindcss/turbopack` configured in `next.config.ts`), Supabase (`@supabase/ssr`), `msedge-tts`, `lucide-react`.
- **Important**: Do NOT remove the `turbopack.rules["*.css"]` loader in `next.config.ts` or Tailwind v4 classes will stop compiling.
- **Commands (Windows PowerShell)**:
  - `npm.cmd run dev` — local dev server (`http://localhost:3000`)
  - `npx.cmd tsc --noEmit` — fast TypeScript verification
  - `npm.cmd run build` — production build check

## 2. Modular File Map (Edit only the relevant file!)
```text
src/
  app/
    layout.tsx                         # Root layout (pure white canvas)
    globals.css                        # Tailwind import + .ling-status-0..5 highlight tokens
    page.tsx                           # Entry: AuthView vs LibraryView
    lessons/[id]/page.tsx              # Reader route (wrapped in <Suspense>)
    courses/[slug]/page.tsx            # LingQ-style Course Detail route (Hero, stats, lesson list)
    api/
      tts/route.ts                     # Edge Neural TTS multi-accent MP3 generator
      lookup/route.ts                  # AI contextual dictionary (OpenAI-compatible) + EN dict fallback
      translate/route.ts               # Sentence translation API (AI + MyMemory free fallback)
      catalog/
        books/route.ts                 # Project Gutenberg / Gutendex live search & graded classic picks (EN/ES)
        book-chapters/route.ts         # Auto-fetches Gutenberg UTF-8 text & splits into Course chapters
        articles/route.ts              # Simple English / EN / ES Wikipedia instant articles & full text
  components/
    CountryFlag.tsx                    # Circular flag images (flagcdn) + Editorial book cover palettes
    AuthView.tsx                       # Multi-language Sign Up / Sign In page
    LibraryView.tsx                    # Library coordinator (Library, Courses, Books, Wiki, Vocab, Stats, Settings)
    library/
      SidebarRail.tsx                  # Collapsible 60px/224px rail, Create popover, TODAY recent, User menu
      TopHeaderBar.tsx                 # Search Library + Daily Coin Goal dropdown + Flag/KnownWords dropdown
      LessonCards.tsx                  # ForYouShelf, MiniStoriesShelf, GuidedCoursesShelf, CompactLessonRow
      BooksCatalogShelf.tsx            # In-app Gutenberg bookshelf (auto-split chapters -> direct Reader)
      WikiArticlesShelf.tsx            # In-app Simple EN / EN / ES Wikipedia instant article feed & search
      ImportLessonModal.tsx            # LingQ 3-step Lesson Import Wizard & Bulk .txt/.srt/.vtt Importer
      VocabAndStats.tsx                # Full LingQ Vocabulary Table (filters, bulk actions, Anki TSV, SRS Review)
    course/
      CourseDetailView.tsx             # LingQ Course Detail page (Hero, 3-color bar, Total/Unique words, Lessons)
    settings/
      SettingsView.tsx                 # LingQ 2-column Settings (General, Reader+live preview, Review, Languages, Account)
    ReaderView.tsx                     # Reader (Scroll/Page/Sentence modes, auto-advance, shortcuts, phrase LingQ)
    reader/
      ReaderSettingsPopover.tsx        # Full LingQ Aa popover (6 themes, size/line/word/letter/para sliders, 13 fonts, width/2-col, Yellow/Green)
      ReaderMoreMenu.tsx               # Top-right ⋮ menu (lesson switcher, By paragraphs/sentences, AI, Download/Print, Settings/Stats/Help)
      ProgressStatsPopover.tsx         # Top-right Streak/Coins dropdown (7-day streak calendar, passed blue terms, time ranges, metric bars)
      InlineWordPopup.tsx              # Two-stage inline Micro Pop-up -> Expanded Word Card when right sidebar is collapsed
      WordInspectorPanel.tsx           # Floating white card: Page Vocabulary list (sortable) + LingQ "cookery" Word Detail card
      BottomAudioBar.tsx               # Collapsed 3-point controls & expanded docked audio bar with real timer, green progress & ⋮ menu
  lib/
    types.ts                           # Shared TypeScript interfaces (Lesson, CourseRecord, Catalog items, Vocab)
    languages.ts                       # 25+ target languages (incl. ar-MA Moroccan, ja, en, es...), voices, RTL flags
    i18n.ts                            # 16 UI locales (zh-CN, en, ar, ja, ko, fr, es, de, etc.)
    tokenizer.ts                       # Intl.Segmenter all-language sentence & word tokenizer
    storage.ts                         # Dual-mode storage (Supabase Cloud RLS or Local Demo + Saved Courses)
    bookSplitter.ts                    # Gutenberg boilerplate stripper & EN/ES chapter auto-splitter
    gradedCourses.ts                   # Unified built-in graded courses resolver (EN Beg1-Adv1, ES Beg1-Int1)
    gradedCoursesEn.ts                 # Original graded English series (5 courses, Beg 1 -> Adv 1, 22 chapters)
    gradedCoursesEs.ts                 # Original graded Spanish series (3 courses, Beg 1 -> Int 1, 15 chapters)
    starterStories.ts                  # Starter stories for other languages (JA, AR, AR-MA, etc.)
    gamification.ts                    # LingQ Coins rules (+10/+5), Daily Goal/Streak, Word Weights (1..5)
    supabase/client.ts                 # Supabase browser client & env detection
supabase/
  schema.sql                           # Complete PostgreSQL + RLS schema (profiles, lessons, user_vocab, lookup_cache)
```

## 3. Domain Rules (LingQ Parity)
- **Dual Language Separation**:
  - `profile.ui_locale`: Controls UI language AND the explanation language of `/api/lookup`.
  - `profile.active_target_lang`: Current language being studied; vocabulary & lessons are strictly partitioned by `(user_id, language_code)`.
- **Vocabulary Status & Weights (`VocabStatus`)**:
  - `0` (absent in DB) = New (Blue highlight, weight `0`)
  - `1..4` = Learning LingQ (Yellow shades, weights `1`, `2`, `3`, `4`)
  - `5` = Known (No highlight, weight `5`, counted in Known Words)
  - `-1` = Ignored (No highlight, weight `0`)
- **LingQ Coins (`src/lib/gamification.ts`)**:
  - Create LingQ (`0 -> 1..4`): `+10 Coins`
  - Level up LingQ (`1->2`, `2->3`, `3->4`): `+5 Coins`
  - Mark Known (`any -> 5`, including turn-page bulk known): `+5 Coins` per word
  - Daily Goal default: `100 Coins`, hitting goal increments `streakDays`.

## 4. Coding Conventions
- Keep every React component under ~250 lines; split new features into `components/<domain>/`.
- Avoid generic high-saturation purple/neon AI gradients; use editorial book-cover palettes (`getEditorialCover`).
- Always verify changes with `npx.cmd tsc --noEmit`.

## 5. LingQ UI & Interaction Parity Contract (Mandatory — Locked 2026-12-21)
- **Full video-verified blueprint**: Read **`docs/LINGQ_PARITY_SPEC.md`** (extracted from Jory's live 2-minute LingQ screen recording) before changing any library, card, or course-detail UI.
- **North Star**: All **UI layout, visual hierarchy, shelf structure, card proportions, and interactions** MUST align with **LingQ** while preserving Lektio's existing features (5 selectable themes via `useUiTheme()` with `mint` default, 7-day check-in + 50-coin activate-today, V3.5 lookup, FSRS-6 review, LingQ-aligned `isCountedKnownWord()` excluding phrases).
- **Single Card Grammar (No Custom Per-Shelf Sizing)**:
  - Books / Graded Reading / Mini Stories / Imported Books: **uniform 5-column grid** (`grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-6 gap-y-7`) using `SeriesCoverStack` with `variant="shelf"` (`2:3` portrait). Never stretch lower shelves into oversized cards or switch Imported Courses to cramped horizontal list rows.
  - Podcasts: **`1:1` square** cards only.
  - YouTube / Video: **`16:9` landscape** cards only.
- **Strict Media Separation (Centralized Classifier Only)**:
  - Never guess media type inside individual shelf components with ad-hoc regexes. Use a single centralized `classifyCourseMediaType(course)` (`"book" | "story" | "podcast" | "video"`).
  - Podcasts (`6 Minute English`, `British Council Podcasts`, `Luke's English Podcast`, `Pronuncian`, etc.) MUST NEVER appear in Mini Stories or Graded Reading.
- **Clean LingQ-Style Home IA (6 Non-Overlapping Shelves)**:
  1. Continue Studying + Today 1+2 Check-in (Hero)
  2. My Imported Courses (same standard vertical card grammar; clean display titles—never expose raw slugs like `pack en private lq...`; no overlapping pin icons)
  3. Graded Reading (level tabs `All / Beg 1 / Beg 2 / Int 1 / Int 2 / Adv`, reading courses only)
  4. Mini Stories (short stories & dialogues only—zero podcasts)
  5. Podcasts (`1:1` square)
  6. YouTube (`16:9`) & Books/Classics (secondary topics like News/Food/Culture/Travel/Wiki stay inside top category filter pills, not dumped on the default home scroll)
- **Cross-Shelf Deduplication**: Pass a shared `shownCourseKeys: Set<string>` down the home shelves so earlier shelves' items are not repeated in lower shelves.
- **Cover Resolution Guard**: Original covers first, bespoke SVG illustrated fallback second; validate title/language match on Open Library results (reject unrelated cross-language hits such as Chinese cookbooks for English courses).
- **Protected Files (DO NOT modify)**: `globals.css`, `InlineWordPopup.tsx`, `api/tts/route.ts`, `api/lookup/route.ts`, `ReaderView.tsx`, `data/`.
- **Forbidden Tokens**: `#F7F4EC`, `#2B5B52`, `bg-pine`, `bg-paper`, `Flame`, `force-dynamic`.
- **Self-Verification Before Handing Back to User**: After `npx.cmd tsc --noEmit --incremental`, run a local browser visual check (desktop + mobile, `mint` + `midnight`) to catch overlaps, mismatched card sizes, wrong media buckets, or bad covers before asking the user to review or push.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
