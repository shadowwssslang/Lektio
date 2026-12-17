# Lektio — Project Handoff

- **Updated**: 2026-12-17 11:16
- **Live URL (HTTPS)**: `https://lektio.top` & `https://www.lektio.top` (VPS `156.67.101.91` Nginx isolated reverse proxy -> `127.0.0.1:3000`, Let's Encrypt auto-renew SSL, `lektio.service` systemd daemon; update via `/opt/lektio/update.sh`)
- **Design Spec**: `THEORY_AND_SPEC.md` (Implemented: cloud course hydration, two-tier inline Core Concept popup, fading underline scaffolding, H-key pure reading mode, real token density tracks, elastic anti-anxiety momentum)
- **Repo**: `https://github.com/shadowwssslang/Lektio.git`
- **Backend**: Supabase (`https://dmgfgabeofileegxahip.supabase.co`)

## Latest Completed Milestones
0. **VPS Production Deployment Kit (Docker + Caddy + One-Click Script)**:
   - Enabled conditional `output: "standalone"` in `next.config.ts` (`DOCKER_BUILD=1`), verified 0-error local standalone build.
   - Added `Dockerfile` (Node 20 Alpine multi-stage, injects `NEXT_PUBLIC_SUPABASE_*` build args, bundles `kuromoji/dict`), `.dockerignore`, `docker-compose.yml`, `deploy/Caddyfile` (works with bare IP `:80` or auto-HTTPS domain), `deploy/vps-deploy.sh` (auto 2GB Swap + `.env.production` check + `git pull` + `docker compose up -d --build`), `deploy/VPS_DEPLOY.md`, and `.gitattributes` (`*.sh` LF).
1. **Full Audit & P0–P3 Hardening (`9c7bc49`)**:
   - Unified **Blue + Yellow + Total unknown rate badge** (`VocabRateBadge.tsx`) across every library shelf (Imported Courses, Guided Courses, Mini Stories, Books, Wiki, Topics, Podcasts, Live Press, YouTube), fixed `My Imported Courses` showing `0 lessons`, fixed `vocabMap` missing in expanded tabs, fixed Pin shelf alignment & double borders.
   - Data safety: added `updateVocabStatusOnly` so SWR snapshots never wipe cloud meanings; fixed `bulkMarkWordsKnown` preserving meanings + batching + error checks; added `deleteLesson` confirmation + snapshot sync; added `deleteVocabItem` & JSON vocab backup export.
   - Reader & SRS: fixed lookup race condition, phrase selection click conflict & `is_phrase` preservation, SRS immutable session snapshot + `cardsPerSession` + completion screen + CJK cloze + Ignored (`-1`) filter restore, mobile `<640px` Page Mode controls, live playbackRate sync + `speechSynthesis.cancel()`, `audioGenerator.ts` `AbortController` + 24-entry LRU IndexedDB cache + ObjectURL cleanup, reading position & vocab Notes persistence, and Reader header/popover `z-index` stacking fix (`319f681`).
   - Multi-lang & API security: fixed non-EN/ES random Wiki 404, CJK EPUB/Gutenberg chapter word-count filter, `zh-TW` truncation bugs, Cantonese Pinyin guard; added SSRF & 4MB guard in `/api/import/url`, timeouts in `/api/tts` & `/api/ai/lesson`, cleaned `extension/README.md` & rebuilt `Lektio-Importer-v1.2.0.zip`.
2. **Invite-Only Private Reading Circles & Modernized Homepage (`49f596d`, `a66d58f`, `a510f4c`, `17f48cb`)**:
   - Added `supabase/circles.sql` (strict RLS: `circles`, `circle_members`, `circle_courses`, `is_circle_member`, `join_circle_by_code`), `src/lib/circles.ts`, `PrivateCircleShelf.tsx`, one-click & bulk share from `ImportedShelf.tsx`, automatic category shelves (Fantasy/Sci-Fi, Mystery, Graded Readers, Podcasts, Biography, Modern Fiction), and Circle-exclusive items in `SmartRecommendView.tsx`.
   - De-antiqued homepage: moved Classic Books & Wiki to bottom; removed vintage book/wiki covers from `coverHelper.ts`; added 4 modern graded English series (*Flat 4B*, *Midnight Ramen & Rain*, *The Girl on the 8:15 Train*, *Startup Nights in San Francisco*); added *Speak English With Vanessa* & *English with Lucy* to YouTube feeds.
3. **420px Word Card, Free Multi-Dictionary Aggregation & BYOK V2.0 Auto-Preprocessing (`76822ba`)**:
   - Added `src/lib/aiLookupConfig.ts` (BYOK Gemini/DeepSeek/OpenAI local config + built-in V2.0 Dual-Track Spec prompt + V2.0 upgraded tracker).
   - Upgraded `/api/lookup` to aggregate free dictionaries in parallel (Youdao, Google `dt=bd`, Free Dictionary EN-EN, Wiktionary, Jisho) + custom BYOK AI API proxy with proper-noun `skip` detection.
   - Upgraded `WordInspectorPanel.tsx` (`420px` width, language switcher inside Meanings expanded view, clickable multi-dictionary entries, `✨ AI` button, V2.0 lesson preprocessing bar), `ReaderView.tsx` (auto-run / one-click V2.0 lesson preprocessing creating Status 1 cards + Notes), `VocabAndStats.tsx` (V2.0 batch upgrade), and `SettingsView.tsx` (`✨ Custom AI & Prompt` tab).

## Next Optional Steps
1. Run `supabase/circles.sql` once in Supabase SQL Editor to activate cloud Private Circles.
2. Optional: bind custom domain to Netlify for direct mainland China access & split 9.1MB static JSONs into `public/data/` for faster mobile first load.
