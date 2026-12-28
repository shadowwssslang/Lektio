-- Lektio Atomic Daily Stats Increment RPC (2026-12-28)
-- Fixes [#3]: Prevents cross-device / cleared-localStorage writes from overwriting
-- today's user_daily_stats row back down to zero.

CREATE OR REPLACE FUNCTION public.increment_user_daily_stat(
  p_lang text,
  p_stat_date date,
  p_words_read integer DEFAULT 0,
  p_listen_minutes integer DEFAULT 0,
  p_lexemes_graduated integer DEFAULT 0,
  p_forms_graduated integer DEFAULT 0
)
RETURNS TABLE (
  user_id uuid,
  lang text,
  stat_date date,
  words_read integer,
  listen_minutes integer,
  lexemes_graduated integer,
  forms_graduated integer,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_lang text := NULLIF(BTRIM(COALESCE(p_lang, '')), '');
  v_date date := COALESCE(p_stat_date, (now() AT TIME ZONE 'utc')::date);
  v_words integer := GREATEST(COALESCE(p_words_read, 0), 0);
  v_listen integer := GREATEST(COALESCE(p_listen_minutes, 0), 0);
  v_lexemes integer := GREATEST(COALESCE(p_lexemes_graduated, 0), 0);
  v_forms integer := GREATEST(COALESCE(p_forms_graduated, 0), 0);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: auth.uid() is null';
  END IF;

  IF v_lang IS NULL THEN
    RAISE EXCEPTION 'Invalid argument: p_lang is required';
  END IF;

  RETURN QUERY
  INSERT INTO public.user_daily_stats AS uds (
    user_id,
    lang,
    stat_date,
    words_read,
    listen_minutes,
    lexemes_graduated,
    forms_graduated,
    updated_at
  )
  VALUES (
    v_uid,
    v_lang,
    v_date,
    v_words,
    v_listen,
    v_lexemes,
    v_forms,
    now()
  )
  ON CONFLICT ON CONSTRAINT user_daily_stats_pkey
  DO UPDATE SET
    words_read = uds.words_read + EXCLUDED.words_read,
    listen_minutes = uds.listen_minutes + EXCLUDED.listen_minutes,
    lexemes_graduated = uds.lexemes_graduated + EXCLUDED.lexemes_graduated,
    forms_graduated = uds.forms_graduated + EXCLUDED.forms_graduated,
    updated_at = now()
  RETURNING
    uds.user_id,
    uds.lang,
    uds.stat_date,
    uds.words_read,
    uds.listen_minutes,
    uds.lexemes_graduated,
    uds.forms_graduated,
    uds.updated_at;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_user_daily_stat(text, date, integer, integer, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_user_daily_stat(text, date, integer, integer, integer, integer) TO authenticated;
