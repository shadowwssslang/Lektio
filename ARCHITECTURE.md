# LingFlow — Architecture & Design

> Multi-user, multi-language immersive reading & sentence-by-sentence shadowing web app inspired by LingQ.

## 1. Core Principles
1. **Multi-User First (Friends & Future SaaS Ready)**: Every user has isolated lessons, vocabulary states, and statistics enforced by Supabase Row Level Security (RLS).
2. **Dual Language Separation**:
   - **UI / Native Locale (`ui_locale`)**: Chosen at sign-up or in settings (e.g., `zh-CN`, `en`, `ja`, `ko`, `es`, `fr`). Controls UI copy and the explanation language of AI contextual dictionary lookups.
   - **Target Learning Language (`active_target_lang`)**: Independent per user and per language. Vocabulary states (`user_vocab`) are strictly partitioned by `(user_id, language_code, normalized_term)`.
3. **All-Language Tokenization**:
   - Uses standard `Intl.Segmenter` (word & sentence granularity) to support space-delimited languages (EN/FR/ES/DE/RU...) and non-space languages (JA/ZH/TH...) as well as RTL scripts (AR/HE).
4. **Standard Pronunciation & LingQ-style Sentence Shadowing**:
   - Page Mode (full reading + turn-page auto-known) & Sentence Mode (sentence-by-sentence audio playback, loop, speed control, contextual lookup).
   - Multi-accent standard native voices via Edge Neural TTS + phonetic/IPA/Furigana annotations.

## 2. Tech Stack
- **Framework**: Next.js (App Router) + React + TypeScript
- **Styling**: Tailwind CSS + Lucide Icons
- **Backend / Auth / DB**: Supabase (PostgreSQL + Auth + RLS)
- **Audio TTS**: Edge Neural TTS (multi-accent standard voices) + Web Speech fallback
- **AI Lookup**: OpenAI-compatible API (Gemini / DeepSeek / OpenAI) with DB lookup caching
- **Deployment**: Vercel (Free tier) + Supabase (Free tier)

## 3. Database Schema (`supabase/schema.sql`)
- `profiles`: User preferences (`ui_locale`, `active_target_lang`, `target_languages`, `display_name`). Auto-created on auth sign-up via Postgres trigger.
- `lessons`: Imported texts/articles per `(user_id, language_code)` with pre-split `sentences` JSONB and optional `audio_url`.
- `user_vocab`: LingQ 5-level vocabulary tracking (`1..4` Learning yellow shades, `5` Known, `-1` Ignored; absent = `0` New blue). Unique on `(user_id, language_code, normalized_term)`.
- `lookup_cache`: Shared cache for AI contextual definitions & phonetics keyed by `(language_code, ui_locale, normalized_term, sentence_hash)`.

## 4. Directory Structure
```text
src/
  app/
    (auth)/login/        # Sign in & Sign up (with UI locale & first target language)
    api/
      lookup/            # AI contextual word/phrase lookup + phonetics
      tts/               # Standard native-accent TTS audio generation
    lessons/[id]/        # Core LingQ-style Reader (Page Mode + Sentence Mode)
    page.tsx             # Dashboard / Library (filtered by active_target_lang)
  components/            # Modular UI components (Reader, WordPopup, SentencePlayer, Header)
  lib/
    i18n/                # UI dictionaries (zh-CN, en, ja, ko, es, fr)
    languages.ts         # Supported target languages, voices, RTL flags
    tokenizer.ts         # Intl.Segmenter word & sentence tokenizer
    supabase/            # Browser & Server Supabase clients + middleware
supabase/
  schema.sql             # Complete Postgres schema + RLS policies
```
