-- Lektio 2.0 Unified Proficiency & Reverse-Tracking Vocab Ledger Migration
-- Safe to run repeatedly (idempotent).

-- 1. Extend user_vocab with Lektio 2.0 multi-sense & natural graduation columns
ALTER TABLE public.user_vocab
  ADD COLUMN IF NOT EXISTS senses jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS natural_exposure_articles text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS first_seen_at timestamptz,
  ADD COLUMN IF NOT EXISTS graduated_at timestamptz,
  ADD COLUMN IF NOT EXISTS relapse_count integer NOT NULL DEFAULT 0;

-- 2. Create user_proficiency table for cross-device 1000-2000 Scale & Elo/FIRe sync
CREATE TABLE IF NOT EXISTS public.user_proficiency (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  language_code text NOT NULL,
  reading_rating integer NOT NULL DEFAULT 1200,
  listening_rating integer NOT NULL DEFAULT 1160,
  reading_confidence real NOT NULL DEFAULT 0.2,
  listening_confidence real NOT NULL DEFAULT 0.15,
  reading_miss_streak integer NOT NULL DEFAULT 0,
  listening_miss_streak integer NOT NULL DEFAULT 0,
  total_settled_words integer NOT NULL DEFAULT 0,
  content_age_mode text NOT NULL DEFAULT 'adult',
  micro_hint_level smallint NOT NULL DEFAULT 2,
  flow_mode boolean NOT NULL DEFAULT false,
  concrete_blindspots jsonb NOT NULL DEFAULT '[]'::jsonb,
  history jsonb NOT NULL DEFAULT '[]'::jsonb,
  last_lingq_wash_summary jsonb,
  last_active_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, language_code)
);

ALTER TABLE public.user_proficiency ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'user_proficiency'
      AND policyname = 'Users can manage own proficiency'
  ) THEN
    CREATE POLICY "Users can manage own proficiency"
      ON public.user_proficiency
      FOR ALL
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_proficiency TO authenticated, service_role;
