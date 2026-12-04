-- A published MCQ set is always available as self-paced practice.
-- Timed Exam Center and Past Papers entries are additional destinations only when explicitly selected.
CREATE OR REPLACE FUNCTION public.exam_catalog()
RETURNS TABLE(
  id uuid,
  title text,
  slug text,
  category text,
  created_at timestamptz,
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
    COALESCE(
      CASE WHEN ay.year_number BETWEEN 1 AND 6 THEN 'Year ' || ay.year_number::text || ': ' || u.name END,
      NULLIF(m.category, ''),
      'Uncategorized'
    ),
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
  LEFT JOIN public.units u ON u.id = m.unit_id
  LEFT JOIN public.academic_years ay ON ay.id = u.academic_year_id
  CROSS JOIN LATERAL (
    SELECT 'mcq_library'::text AS destination
    UNION ALL
    SELECT 'exam_center'::text
    WHERE EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(m.publication_destinations) = 'array'
          THEN m.publication_destinations ELSE '[]'::jsonb END
      ) AS selected(destination)
      WHERE selected.destination = 'exam_center'
    )
    UNION ALL
    SELECT 'past_papers'::text
    WHERE EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(m.publication_destinations) = 'array'
          THEN m.publication_destinations ELSE '[]'::jsonb END
      ) AS selected(destination)
      WHERE selected.destination = 'past_papers'
    )
  ) AS d
  WHERE m.published AND m.deleted_at IS NULL
  ORDER BY m.created_at DESC;
$function$;
