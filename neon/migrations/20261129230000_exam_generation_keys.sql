ALTER TABLE public.mcq_sets
  ADD COLUMN IF NOT EXISTS generation_key text;

CREATE UNIQUE INDEX IF NOT EXISTS mcq_sets_generation_key_unique
  ON public.mcq_sets (generation_key)
  WHERE generation_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_mcq_sets_exam_year_type_created
  ON public.mcq_sets (exam_year, exam_type, created_at DESC)
  WHERE published = true AND deleted_at IS NULL;


CREATE OR REPLACE FUNCTION public.exam_catalog()
RETURNS TABLE(
  id uuid,
  title text,
  slug text,
  category text,
  created_at timestamp with time zone,
  question_count integer,
  kind text,
  exam_year text,
  university text
)
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
  SELECT
    m.id,
    m.title,
    m.slug,
    COALESCE(m.category, 'Uncategorized'),
    m.created_at,
    CASE WHEN jsonb_typeof(m.questions) = 'array' THEN jsonb_array_length(m.questions) ELSE 0 END,
    CASE
      WHEN m.source_type = 'past_paper' THEN 'past_paper'
      WHEN m.source_type IN ('ai_generated_weekly', 'ai_generated_spot')
        OR m.exam_type IN ('weekly', 'spot')
        OR m.category ILIKE 'Weekly Exam%'
        OR m.category ILIKE 'Spot Exam:%'
      THEN 'exam'
      WHEN m.exam_year IS NOT NULL THEN 'past_paper'
      WHEN m.title ILIKE '%exam%' THEN 'exam'
      ELSE 'bank'
    END,
    m.exam_year,
    m.university
  FROM public.mcq_sets m
  WHERE m.published AND m.deleted_at IS NULL
  ORDER BY m.created_at DESC;
$function$;

CREATE OR REPLACE FUNCTION public.admin_exam_papers()
RETURNS TABLE(
  id uuid,
  title text,
  category text,
  slug text,
  question_count integer,
  kind text
)
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
  SELECT
    t.id,
    t.title,
    t.category,
    t.slug,
    t.question_count,
    t.kind
  FROM (
    SELECT
      m.id,
      m.title,
      COALESCE(m.category, 'Uncategorised') AS category,
      m.slug,
      CASE WHEN jsonb_typeof(m.questions) = 'array' THEN jsonb_array_length(m.questions) ELSE 0 END AS question_count,
      CASE
        WHEN m.source_type = 'past_paper' THEN 'Past paper'
        WHEN m.source_type IN ('ai_generated_weekly', 'ai_generated_spot')
          OR m.exam_type IN ('weekly', 'spot')
          OR m.category ILIKE 'Weekly Exam%'
          OR m.category ILIKE 'Spot Exam:%'
        THEN 'Exam'
        WHEN m.exam_year IS NOT NULL THEN 'Past paper'
        WHEN m.title ILIKE '%exam%' THEN 'Exam'
        ELSE 'MCQ bank'
      END AS kind
    FROM public.mcq_sets m
    WHERE m.published AND m.deleted_at IS NULL
  ) t
  ORDER BY CASE t.kind WHEN 'Past paper' THEN 0 WHEN 'Exam' THEN 1 ELSE 2 END, t.category, t.title;
$function$;
