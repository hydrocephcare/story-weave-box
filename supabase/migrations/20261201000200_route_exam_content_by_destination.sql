-- Route each MCQ bank into every selected public catalogue.
-- Existing content keeps its previous classification during the transition.
UPDATE public.mcq_sets
SET publication_destinations = CASE
  WHEN source_type = 'past_paper' OR exam_year IS NOT NULL THEN '["past_papers"]'::jsonb
  WHEN source_type IN ('ai_generated_weekly', 'ai_generated_spot')
    OR exam_type IN ('weekly', 'spot')
    OR category ILIKE 'Weekly Exam%'
    OR category ILIKE 'Spot Exam:%' THEN '["exam_center"]'::jsonb
  ELSE '["mcq_library"]'::jsonb
END
WHERE publication_destinations = '["mcq_library"]'::jsonb
  AND (source_type = 'past_paper' OR exam_year IS NOT NULL
    OR source_type IN ('ai_generated_weekly', 'ai_generated_spot')
    OR exam_type IN ('weekly', 'spot')
    OR category ILIKE 'Weekly Exam%' OR category ILIKE 'Spot Exam:%');

CREATE OR REPLACE FUNCTION public.exam_catalog()
RETURNS TABLE(id uuid, title text, slug text, category text, created_at timestamptz, question_count integer, kind text, exam_year text, university text)
LANGUAGE sql STABLE SET search_path TO 'public'
AS $function$
  SELECT
    m.id,
    m.title,
    m.slug,
    COALESCE(m.category, 'Uncategorized'),
    m.created_at,
    CASE WHEN jsonb_typeof(m.questions) = 'array' THEN jsonb_array_length(m.questions) ELSE 0 END,
    CASE d.destination
      WHEN 'past_papers' THEN 'past_paper'
      WHEN 'exam_center' THEN 'exam'
      ELSE 'bank'
    END,
    m.exam_year,
    m.university
  FROM public.mcq_sets m
  CROSS JOIN LATERAL jsonb_array_elements_text(
    CASE WHEN jsonb_typeof(m.publication_destinations) = 'array'
      THEN m.publication_destinations ELSE '["mcq_library"]'::jsonb END
  ) AS d(destination)
  WHERE m.published AND m.deleted_at IS NULL
    AND d.destination IN ('mcq_library', 'past_papers', 'exam_center')
  ORDER BY m.created_at DESC;
$function$;
