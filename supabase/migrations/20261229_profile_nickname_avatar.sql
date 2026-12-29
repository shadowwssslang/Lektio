-- Add avatar_url support & enforce case-insensitive unique nicknames (display_name)
-- Safe to run repeatedly (idempotent).

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_url text NOT NULL DEFAULT '';

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS avatar_url text NOT NULL DEFAULT '';

-- Deduplicate any legacy duplicate non-empty display_names in user_profiles before creating unique index
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN (
    SELECT id, display_name,
           row_number() OVER (PARTITION BY lower(btrim(display_name)) ORDER BY created_at ASC, id ASC) AS rn
    FROM public.user_profiles
    WHERE btrim(display_name) <> ''
  ) LOOP
    IF rec.rn > 1 THEN
      UPDATE public.user_profiles
      SET display_name = btrim(rec.display_name) || '_' || substr(rec.id::text, 1, 4)
      WHERE id = rec.id;

      UPDATE public.profiles
      SET display_name = btrim(rec.display_name) || '_' || substr(rec.id::text, 1, 4)
      WHERE id = rec.id;
    END IF;
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_profiles_display_name_unique
  ON public.user_profiles (lower(btrim(display_name)))
  WHERE btrim(display_name) <> '';
