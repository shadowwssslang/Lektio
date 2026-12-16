# Lektio — Project Handoff

- **Updated**: 2026-12-16 17:45
- **Live URL**: `https://lektio-7218.netlify.app`
- **Repo**: `https://github.com/shadowwssslang/Lektio.git`
- **Backend**: Supabase (`https://dmgfgabeofileegxahip.supabase.co`)

## Latest Milestone: 4-Language Content Catalog Expansion (ZH / EN / ES / JA)
- **Graded Original Courses**: Added 3 Chinese series (`src/lib/gradedCoursesZh.ts`, 15 chapters) & 3 Japanese series (`src/lib/gradedCoursesJa.ts`, 15 chapters), wired into `src/lib/gradedCourses.ts`.
- **Public-Domain Classics (`src/data/preloadedBooks.json`, 58 books total, 5.55 MB)**:
  - `en`: 27 books (fixed *Little Women* to 12 ch + added *Jane Eyre*, *Wuthering Heights*, *20,000 Leagues under the Sea*, *Huckleberry Finn*, *The Jungle Book*, *White Fang*)
  - `es`: 12 books (+8 classics: *Niebla*, *Leyendas*, *Doña Perfecta*, *El sombrero de tres picos*, *Trafalgar*, *Pepita Jiménez*, *La Regenta*, *Fábulas en verso*)
  - `zh`: 10 books (Simplified Chinese converted: 《呐喊》《朝花夕拾》、四大名著精选、《儒林外史》《老残游记》《论语》《道德经》)
  - `ja`: 9 books (Aozora Bunko modern orthography: 《走れメロス》《ごん狐》《蜘蛛の糸》《羅生門》《鼻》《注文の多い料理店》《銀河鉄道の夜》《坊っちゃん》《こころ》)
- **Wikipedia Deep Articles (`src/data/preloadedArticles.json`, 120 articles)**: `en` 49 (fixed 28 missing `language` fields), `es` 24, `ja` 24, `zh` 23.
- **Curated Topics (`src/data/preloadedTopics.json`, 44 articles)**: `en` 16, `es` 12, `zh` 8, `ja` 8.
- **Live Feeds & YouTube (`feeds/route.ts`, `youtube-feeds/route.ts`, `articles/route.ts`, `books/route.ts`)**: All verified HTTP 200 across ZH/JA/ES/EN; replaced dead JA YouTube channel ID; fixed language-switch shelf reset & ZH/JA preloaded wiki unlock.
- **Chinese Pinyin & Japanese Furigana Ruby Toggles**: Added `pinyin-pro` (client-side Mandarin Pinyin) + `/api/furigana` (`kuromoji` morphological analyzer + okurigana splitting + `localStorage` caching), with quick toggle button (`拼` / `仮名`) next to `Aa` and synced in `ReaderSettingsPopover`.
- **Build**: `npm.cmd run build` passed with 0 errors.
