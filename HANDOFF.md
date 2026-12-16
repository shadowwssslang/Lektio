# LingFlow — Project Handoff

> Any AI coding assistant (Antigravity, Claude Code, Cursor, Codex, Gemini Tasks) can read `AGENTS.md`, `ARCHITECTURE.md`, and this file to resume immediately.

## Current Status (2026-12-16)
- **Workspace**: `C:\Users\Lenovo\.gemini\antigravity\scratch\lingflow`
- **Dev Server**: `npm.cmd run dev` (`http://localhost:3000`) — `npx.cmd tsc --noEmit` & `npm.cmd run build` passing with 0 errors (19/19 routes).

### Priority 1 COMPLETED: Built-in Pre-Imported Content Library (168+ Ready-to-Read Chapters/Articles!)
- **Original Graded Series**: English (`Beginner 1` → `Advanced 1`, 5 courses / 22 chapters) & Spanish (`Beginner 1` → `Intermediate 1`, 3 courses / 15 chapters), all with local covers.
- **Classic Books + LibriVox CC0 Human Audiobooks**: 10 pre-imported books (102 chapters) in `src/data/preloadedBooks.json`, 8/10 books (76 chapters) matched with real LibriVox CC0 human-read chapter MP3s + in-Reader Human Audiobook MP3 Player (`ReaderView.tsx`).
- **Open-Licensed News, Food, Culture, Blogs & Wikipedia**: 19 News/Food/Culture/Blogs articles (`src/data/preloadedTopics.json`) + 10 Wikipedia full articles (`src/data/preloadedArticles.json`), 37 local cover images in `public/covers/`, plus live Gutendex & Wikipedia search.

### Priority 2 COMPLETED: Core LingQ Features + Browser Extension + Google Translate Dictionary
- **Real Importers**: Web URL (`/api/import/url`), YouTube Subtitles (`/api/import/youtube`), Local `.epub` Auto-Chapter Splitter (`src/lib/epubParser.ts`), and **Chrome / Edge Manifest V3 Extension (`extension/`)**.
- **4-Mode SRS Review System (`src/components/review/SrsReviewModal.tsx`)**: Flashcards, Cloze Test, Multiple Choice, and Dictation with real `next_review_at` scheduling.
- **AI Lesson Tools (`/api/ai/lesson`)** & **Google Translate Dictionary (`/api/lookup`, `/api/translate`)**.

### Priority 3 COMPLETED: Full-Site Editorial UI/UX Redesign (All 4 Screens) + Complete Chinese i18n
- **Screen 1 (Library, Shell, Settings & 4 Content Engines)**: Editorial warm-paper + ink-black/emerald visual system across Library, Sidebar, TopHeaderBar, Settings, 16-locale i18n, RTL fixes, per-target-language lookup locale, 3-segment unknown rate (`New% · Learning% · Σ Total%`), 6-level dual-slider filter, live RSS news (`/api/catalog/feeds`), YouTube channel wall (`/api/catalog/youtube-feeds`), Gutenberg 70k+ books & Wikipedia feeds.
- **Screen 2 (Reader — Exact LingQ Parity)**: Restored 1:1 LingQ two-tier minimal top chrome (removed unknown rate & word count from Reader), floating white `WordInspectorPanel` (with clickable dictionary-language flag switcher, expandable Suggested Meanings sub-view, bolded target word in Sentence box, and light-blue Generate button), and minimal 3-point `BottomAudioBar`.
- **Screen 3 (Auth & Course Detail)**:
  - `AuthView.tsx`: Redesigned to warm-paper editorial theme with live 5-level highlight preview card and full zh-CN/EN copy.
  - `CourseDetailView.tsx`: Sticky top bar, editorial hero with smart resume-chapter CTA, 4-metric vocab overview + 3-segment unknown bar + sweet-spot badge, All/Started chapter filter, and full zh-CN/EN copy.
- **Screen 4 (Vocabulary, Stats & SRS Review)**:
  - `VocabAndStats.tsx`: Segmented tab bar, click-outside popover dismissal, editorial vocab cards, stats goal progress bar, and full zh-CN/EN copy.
  - `SrsReviewModal.tsx`: Warm-paper modal redesign across all 4 modes (Flashcards / Cloze / Choice / Dictation) with complete zh-CN/EN localization.

## IMMEDIATE NEXT TASK (Priority 4: Cloud Deployment & Live Polish)
1. **Browser QA**: Launch `npm.cmd run dev` and visually verify all 4 screens in the browser if desired.
2. **Cloud Deployment**: Connect Supabase (`supabase/schema.sql`) + `AI_API_KEY` + deploy to Vercel Free Tier for friends.
