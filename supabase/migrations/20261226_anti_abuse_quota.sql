-- Lektio 2.0 Lightweight Anti-Abuse & Atomic Server-Side Quota RPC
-- Zero UX friction for normal readers; stops serverless cold-start quota bypass & third-party scraping.

CREATE TABLE IF NOT EXISTS public.api_daily_usage (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  usage_date date NOT NULL DEFAULT CURRENT_DATE,
  ai_lookups integer NOT NULL DEFAULT 0,
  v35_lookups integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, usage_date)
);

ALTER TABLE public.api_daily_usage ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'api_daily_usage'
      AND policyname = 'Users can read own api daily usage'
  ) THEN
    CREATE POLICY "Users can read own api daily usage"
      ON public.api_daily_usage
      FOR SELECT
      USING (auth.uid() = user_id);
  END IF;
END $$;

-- Atomic quota check & increment bound to auth.uid() (cannot be spoofed from client)
CREATE OR REPLACE FUNCTION public.consume_lookup_quota(
  p_kind text DEFAULT 'v35',
  p_default_limit integer DEFAULT 20
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text := 'member';
  v_plan text := 'free';
  v_custom_limit integer := NULL;
  v_limit integer := GREATEST(1, COALESCE(p_default_limit, 20));
  v_used integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('allowed', false, 'is_paid', false, 'used', 0, 'limit', 0);
  END IF;

  SELECT
    COALESCE(role, 'member'),
    COALESCE(plan_tier, 'free'),
    daily_ai_lookup_limit
  INTO v_role, v_plan, v_custom_limit
  FROM public.user_profiles
  WHERE id = v_uid;

  IF v_role = 'admin' OR v_plan IN ('pro', 'lifetime') THEN
    RETURN jsonb_build_object('allowed', true, 'is_paid', true, 'used', 0, 'limit', -1);
  END IF;

  IF p_kind = 'ai' AND v_custom_limit IS NOT NULL AND v_custom_limit > 0 THEN
    v_limit := v_custom_limit;
  END IF;

  INSERT INTO public.api_daily_usage (user_id, usage_date, ai_lookups, v35_lookups)
  VALUES (v_uid, CURRENT_DATE, 0, 0)
  ON CONFLICT (user_id, usage_date) DO NOTHING;

  IF p_kind = 'ai' THEN
    UPDATE public.api_daily_usage
    SET ai_lookups = ai_lookups + 1, updated_at = now()
    WHERE user_id = v_uid
      AND usage_date = CURRENT_DATE
      AND ai_lookups < v_limit
    RETURNING ai_lookups INTO v_used;
  ELSE
    UPDATE public.api_daily_usage
    SET v35_lookups = v35_lookups + 1, updated_at = now()
    WHERE user_id = v_uid
      AND usage_date = CURRENT_DATE
      AND v35_lookups < v_limit
    RETURNING v35_lookups INTO v_used;
  END IF;

  IF v_used IS NULL THEN
    SELECT CASE WHEN p_kind = 'ai' THEN ai_lookups ELSE v35_lookups END
    INTO v_used
    FROM public.api_daily_usage
    WHERE user_id = v_uid AND usage_date = CURRENT_DATE;

    RETURN jsonb_build_object(
      'allowed', false,
      'is_paid', false,
      'used', COALESCE(v_used, v_limit),
      'limit', v_limit
    );
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'is_paid', false,
    'used', v_used,
    'limit', v_limit
  );
END;
$$;

REVOKE ALL ON FUNCTION public.consume_lookup_quota(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_lookup_quota(text, integer) TO authenticated;
