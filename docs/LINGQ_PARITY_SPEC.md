# LingQ Real UI & Interaction Parity Spec (Verified from Live Screen Recording)

> Source: Live LingQ screen recording (`2026-12-21`, 122.5s) capturing Home Library, Progress/Language popovers, Reader (Scroll/Page/Sentence + Audio + Word/Phrase popups), Course Detail, and Settings.
>
> **Scope rule**: Align all **UI layout, visual hierarchy, card proportions, shelf rhythm, and interactions** with this spec, while preserving Lektio's core features (5 selectable themes via `useUiTheme()` with `mint` default, 7-day check-in + 50-coin activate-today, V3.5 lookup, FSRS-6 review, `isCountedKnownWord()` excluding phrases, 2-tier auto cover resolver).

---

## 1. Global Shell & Top Bar
- **Left Icon Rail**: Fixed narrow rail (collapsible). Top: brand logo, `+` (import/create), Library (active), Vocab/Review, Playlists/Stats. Bottom: user avatar menu (`Settings`, `Profile`, `Languages`, `Help`, `Sign Out`).
- **Top Header Bar**:
  - Left: compact `Search Library` input.
  - Right: two pill triggers + theme switcher:
    1. **Activity/Streak pill** (`coins/goal` + streak) -> clicks open **in-place Progress Popover**: Known words total, daily progress bar, **Activate/Repair Streak**, **7-day check-in row (Mon–Sun)**, time range dropdown (`Today / 7 Day / 30 Day / Last 3 Months / Last 7 Months / All Time`), metric bars (Words read, Hours listened, LingQs created), `View all Statistics`.
    2. **Language pill** (flag + known word count) -> clicks open **language switcher list** with known word count per language + `+ Add a new language`.
- **Modals**: Streak repair / activate modal centered over backdrop with `Not Now` and primary action button.

---

## 2. Home Library Layout (The Core Visual Fix)

### 2.1 Filter Row
- Filter icon + horizontal source/category chips (single compact line, no bloated multi-row wrapping).

### 2.2 Above-the-Fold Hero Split (Exact LingQ Hierarchy)
- **Left (~70%): `Continue Studying`** with **3 inline tabs**: `Lessons` | `Courses` | `Imported Lessons` + top-right `See All >`:
  - **Featured left card**: large cover with dark bottom gradient overlay showing `New Words / LingQs / Known Words` counts and `⋮` menu (`Lesson Info`, `Course Info`, `Remove from Continue Studying`, `Share`).
  - **Middle list (3 compact rows)**: thumbnail + title + source + duration + blue/yellow/known counts + subtle progress bar + `⋮` menu.
- **Right (~30%): 2 stacked compact utility cards**:
  - `Review` card (`Vocabulary >` link, quick 1-card SRS/cloze preview).
  - `Listen` / `Today 1+2` card (Lektio keeps Today 1+2 check-in stamps + quick audio mini-player).

### 2.3 Uniform Below-the-Fold Shelves (Zero Size Jumps!)
- **Every standard shelf row uses the EXACT same height, spacing, horizontal scroll feel, and right-aligned `See All >` link**:
  - Default home displays **one clean horizontal row per shelf** (or uniform 5-col grid) — **never** tiny cards in top shelf and giant full-width cards in bottom shelves.
  - Every card follows a strict **3-line metadata footer**:
    1. **Line 1**: Bold title (clamped 1–2 lines, cleaned human title — never expose raw slugs like `pack en private lq...`).
    2. **Line 2**: Muted author / source (1 line).
    3. **Line 3**: Uniform compact metrics row: level (`Int 1`) + known% / new% + subtle `⋮` overflow menu.
  - **Strict Media Separation**:
    - Books / Graded Courses / Mini Stories: uniform portrait `2:3` (`SeriesCoverStack` `variant="shelf"` in 5-col grid — multi-volume series fanned, single book clean).
    - Podcasts: square `1:1` thumbnails only. **Never put podcasts inside Mini Stories or Graded Reading.**
    - Video / YouTube: landscape `16:9` thumbnails only.
- **Shelf Order & Tabs (Zero Cross-Shelf Duplication)**:
  1. `For You` (personalized series & courses)
  2. `My Imported Courses` (same standard card grammar — NO cramped horizontal list rows, NO pin icon colliding with `PRIVATE LIBRARY` label)
  3. `Mini Stories` (optional accent tabs: `All / American / British / Australian...` — **stories & dialogues ONLY, zero podcasts**)
  4. `Guided Courses / Graded Reading` (inline level tabs: **`Beginner 1` | `Beginner 2` | `Intermediate 1` | `Intermediate 2` | `Advanced 1` | `Advanced 2`** — clicking a tab swaps that row in-place!)
  5. `Podcasts` (`1:1` square)
  6. `YouTube` (`16:9`) & `Books` (secondary categories like News, Food, Culture, Travel, Wiki live inside top filter pills, NOT stacked endlessly on the home page).

---

## 3. Card & Navigation Interactions
- Hover: subtle elevation / translate lift.
- Clicking a **single course/book** opens `/courses/[slug]`.
- Clicking a **multi-volume series stack** opens inline ordered drawer (`#01 -> #N`) or navigates to series listing.
- Clicking `⋮` on any card opens context menu (`Lesson Info`, `Course Info`, `Remove / Share`).
- Clicking `See All >` opens full grid view for that shelf with a clean `← Back to Library` link.
- Popovers (`Progress`, `Language`, `Aa`, `⋮`) close on outside click or `Esc`.

---

## 4. Course Detail Page (`/courses/[slug]`)
- **Hero banner**: cover + course title + metadata (lesson count, level, duration) + primary CTA (`Start Course` / `Continue`).
- **Stats bar**: `Total words` + `Unique words` + 3-color progress bar (`New` / `LingQs` / `Known`).
- **Lessons list**: inline search input + `All lessons` filter dropdown; each row shows thumbnail, title, duration, blue/yellow/known counts, and `+` action button.

---

## 5. Reader & Settings (Reference Parity — Keep Protected Files Safe!)
> Note: `ReaderView.tsx` and `InlineWordPopup.tsx` are currently protected files; only touch them when explicitly requested.
- Reader: top bar (back + title + blue/yellow counts | right: streak pill, language pill, `Aa` popover, `⋮` menu); bottom floating pill (`Scroll Mode` / `Page Mode` / `Sentence Mode` + dictionary); expandable bottom audio bar (play/pause, seek ±5s, time, thin progress bar, speed `1.25x`); single-click word popup (levels `1–4` / `✓`) and drag-select phrase popup.
- Settings: 2-column layout (left category sidebar + right clean accordion/card sections).

---

## 6. Cover & QA Guardrails
- Original covers first, bespoke SVG illustrated fallback second; validate title/language match on Open Library results (reject unrelated cross-language hits such as Chinese cookbooks for English courses) and bump cache key to `lektio_resolved_covers_v3`.
- Before handing back to user:
  1. `npx.cmd tsc --noEmit --incremental` (0 errors)
  2. Local browser visual check (desktop + mobile, `mint` + `midnight`) verifying zero overlaps, uniform card heights, podcasts separated from Mini Stories, and clean covers.
