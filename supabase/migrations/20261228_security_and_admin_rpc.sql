-- Lektio Security Hardening & Admin Member Aggregation RPC (2026-12-28)
-- Fixes:
--   [#1] Prevent non-admin users from self-escalating role / plan / quota columns on user_profiles.
--   [#8] Revoke unrestricted UPDATE RLS policies on shared dictionary tables (schema_l2_cache, lexemes, surface_lemma_map).
--   [#6] Add public.get_admin_member_stats() SECURITY DEFINER RPC (service_role only) to aggregate member metrics in Postgres.

-- =====================================================================
-- [#1] Lock sensitive privilege / plan / quota columns on user_profiles
-- =====================================================================
CREATE OR REPLACE FUNCTION public.guard_user_profiles_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jwt_role text := COALESCE(current_setting('request.jwt.claim.role', true), auth.role(), '');
  v_old_plan_col text := to_jsonb(OLD)->>'plan_tier';
  v_new_plan_col text := to_jsonb(NEW)->>'plan_tier';
BEGIN
  -- Allow service_role, direct SQL Editor / postgres superuser, and existing admins.
  IF v_jwt_role = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin')
     OR public.is_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Permission denied: cannot modify role';
  END IF;

  IF NEW.daily_ai_lookup_limit IS DISTINCT FROM OLD.daily_ai_lookup_limit THEN
    RAISE EXCEPTION 'Permission denied: cannot modify daily_ai_lookup_limit';
  END IF;

  IF NEW.daily_prewarm_limit IS DISTINCT FROM OLD.daily_prewarm_limit THEN
    RAISE EXCEPTION 'Permission denied: cannot modify daily_prewarm_limit';
  END IF;

  -- Guards standalone plan_tier column if present in the live schema.
  IF v_new_plan_col IS DISTINCT FROM v_old_plan_col THEN
    RAISE EXCEPTION 'Permission denied: cannot modify plan_tier';
  END IF;

  -- Guards mirrored plan metadata stored inside preferences_json.
  IF (COALESCE(NEW.preferences_json, '{}'::jsonb)->'plan_tier')
     IS DISTINCT FROM (COALESCE(OLD.preferences_json, '{}'::jsonb)->'plan_tier')
     OR (COALESCE(NEW.preferences_json, '{}'::jsonb)->'plan_updated_at')
     IS DISTINCT FROM (COALESCE(OLD.preferences_json, '{}'::jsonb)->'plan_updated_at')
     OR (COALESCE(NEW.preferences_json, '{}'::jsonb)->'plan_updated_by')
     IS DISTINCT FROM (COALESCE(OLD.preferences_json, '{}'::jsonb)->'plan_updated_by') THEN
    RAISE EXCEPTION 'Permission denied: cannot modify plan metadata in preferences_json';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_user_profiles_sensitive_columns ON public.user_profiles;
CREATE TRIGGER trg_guard_user_profiles_sensitive_columns
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_user_profiles_sensitive_columns();

-- =====================================================================
-- [#8] Restrict UPDATE on shared dictionary / lexeme tables
-- Keep authenticated SELECT; allow UPDATE only for service_role or admin.
-- =====================================================================
DROP POLICY IF EXISTS "lexemes update authenticated" ON public.lexemes;
DROP POLICY IF EXISTS "lexemes update admin only" ON public.lexemes;
CREATE POLICY "lexemes update admin only"
  ON public.lexemes FOR UPDATE
  TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "surface_lemma_map update authenticated" ON public.surface_lemma_map;
DROP POLICY IF EXISTS "surface_lemma_map update admin only" ON public.surface_lemma_map;
CREATE POLICY "surface_lemma_map update admin only"
  ON public.surface_lemma_map FOR UPDATE
  TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Authenticated users can update schema l2 cache" ON public.schema_l2_cache;
DROP POLICY IF EXISTS "schema_l2_cache authenticated update" ON public.schema_l2_cache;
DROP POLICY IF EXISTS "schema_l2_cache update admin only" ON public.schema_l2_cache;
CREATE POLICY "schema_l2_cache update admin only"
  ON public.schema_l2_cache FOR UPDATE
  TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

-- =====================================================================
-- [#6] Admin member stats aggregation RPC (GROUP BY user_id in Postgres)
-- =====================================================================
CREATE OR REPLACE FUNCTION public.get_admin_member_stats()
RETURNS TABLE (
  user_id uuid,
  vocab_count bigint,
  vocab_langs text[],
  words_read bigint,
  streak_days integer,
  stat_langs text[],
  ai_lookups_7d bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH bounds AS (
    SELECT
      (now() AT TIME ZONE 'utc')::date AS today_utc,
      ((now() AT TIME ZONE 'utc')::date - 1) AS yesterday_utc,
      ((now() AT TIME ZONE 'utc')::date - 6) AS seven_days_ago_utc
  ),
  vocab_agg AS (
    SELECT
      uv.user_id,
      COUNT(*)::bigint AS vocab_count,
      ARRAY_AGG(DISTINCT UPPER(SPLIT_PART(BTRIM(uv.language_code), '-', 1)))
        FILTER (WHERE NULLIF(BTRIM(COALESCE(uv.language_code, '')), '') IS NOT NULL) AS vocab_langs
    FROM public.user_vocab uv
    GROUP BY uv.user_id
  ),
  stats_totals AS (
    SELECT
      uds.user_id,
      COALESCE(SUM(GREATEST(COALESCE(uds.words_read, 0), 0)), 0)::bigint AS words_read,
      ARRAY_AGG(DISTINCT UPPER(SPLIT_PART(BTRIM(uds.lang), '-', 1)))
        FILTER (WHERE NULLIF(BTRIM(COALESCE(uds.lang, '')), '') IS NOT NULL) AS stat_langs
    FROM public.user_daily_stats uds
    GROUP BY uds.user_id
  ),
  active_days AS (
    SELECT
      uds.user_id,
      uds.stat_date::date AS d
    FROM public.user_daily_stats uds
    WHERE COALESCE(uds.words_read, 0) > 0
      AND uds.stat_date IS NOT NULL
    GROUP BY uds.user_id, uds.stat_date::date
  ),
  latest_active AS (
    SELECT
      ad.user_id,
      MAX(ad.d) AS anchor_date
    FROM active_days ad
    CROSS JOIN bounds b
    WHERE ad.d IN (b.today_utc, b.yesterday_utc)
    GROUP BY ad.user_id
  ),
  streak_walk AS (
    SELECT
      ad.user_id,
      ad.d,
      la.anchor_date,
      ROW_NUMBER() OVER (PARTITION BY ad.user_id ORDER BY ad.d DESC) AS rn
    FROM active_days ad
    JOIN latest_active la ON la.user_id = ad.user_id
    WHERE ad.d <= la.anchor_date
  ),
  streak_agg AS (
    SELECT
      sw.user_id,
      COUNT(*)::integer AS streak_days
    FROM streak_walk sw
    WHERE (sw.anchor_date - sw.d) = (sw.rn - 1)
    GROUP BY sw.user_id
  ),
  ai_agg AS (
    SELECT
      aud.user_id,
      COALESCE(SUM(GREATEST(COALESCE(aud.ai_lookups, 0), 0)), 0)::bigint AS ai_lookups_7d
    FROM public.ai_usage_daily aud
    CROSS JOIN bounds b
    WHERE aud.day >= b.seven_days_ago_utc
    GROUP BY aud.user_id
  )
  SELECT
    up.id AS user_id,
    COALESCE(va.vocab_count, 0)::bigint AS vocab_count,
    COALESCE(va.vocab_langs, ARRAY[]::text[]) AS vocab_langs,
    COALESCE(st.words_read, 0)::bigint AS words_read,
    COALESCE(sa.streak_days, 0)::integer AS streak_days,
    COALESCE(st.stat_langs, ARRAY[]::text[]) AS stat_langs,
    COALESCE(aa.ai_lookups_7d, 0)::bigint AS ai_lookups_7d
  FROM public.user_profiles up
  LEFT JOIN vocab_agg va ON va.user_id = up.id
  LEFT JOIN stats_totals st ON st.user_id = up.id
  LEFT JOIN streak_agg sa ON sa.user_id = up.id
  LEFT JOIN ai_agg aa ON aa.user_id = up.id;
$$;

REVOKE ALL ON FUNCTION public.get_admin_member_stats() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_admin_member_stats() FROM anon;
REVOKE ALL ON FUNCTION public.get_admin_member_stats() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_member_stats() TO service_role;
