-- Lektio Library & Circle Shelf Performance RPC (2026-12-28)
-- Fixes [#10]: Avoids transferring multi-MB full `chapters` JSONB arrays when listing
-- circle books on the shelf. Returns metadata, chapter_count, and up to 3 short
-- preview chapters (1200 chars each) for difficulty badge estimation.

CREATE OR REPLACE FUNCTION public.list_circle_course_summaries(
  p_circle_id uuid,
  p_language_code text,
  p_limit integer DEFAULT 500,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  circle_id uuid,
  uploader_id uuid,
  uploader_name text,
  created_at timestamptz,
  slug text,
  language_code text,
  title text,
  author text,
  description text,
  level text,
  short_level text,
  cover_image_url text,
  tags text[],
  chapter_count integer,
  preview_chapters jsonb
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    cc.id,
    cc.circle_id,
    cc.uploader_id,
    cc.uploader_name,
    cc.created_at,
    cc.slug,
    cc.language_code,
    cc.title,
    cc.author,
    cc.description,
    cc.level,
    cc.short_level,
    cc.cover_image_url,
    cc.tags,
    CASE
      WHEN jsonb_typeof(cc.chapters) = 'array' THEN jsonb_array_length(cc.chapters)
      ELSE 0
    END AS chapter_count,
    CASE
      WHEN jsonb_typeof(cc.chapters) = 'array' THEN COALESCE(
        (
          SELECT jsonb_agg(
            jsonb_build_object(
              'num', ch.value->'num',
              'title', COALESCE(ch.value->>'title', ''),
              'content', LEFT(COALESCE(ch.value->>'content', ''), 1200)
            )
            ORDER BY ch.ordinality
          )
          FROM jsonb_array_elements(cc.chapters) WITH ORDINALITY AS ch(value, ordinality)
          WHERE ch.ordinality <= 3
        ),
        '[]'::jsonb
      )
      ELSE '[]'::jsonb
    END AS preview_chapters
  FROM public.circle_courses cc
  WHERE cc.circle_id = p_circle_id
    AND cc.language_code = p_language_code
  ORDER BY cc.created_at DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 500), 1000))
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
$$;

REVOKE ALL ON FUNCTION public.list_circle_course_summaries(uuid, text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_circle_course_summaries(uuid, text, integer, integer) TO authenticated;
