-- NOTE: This migration is stored in the legacy supabase/migrations folder but targets the Neon article database only.
-- Do not apply it to the Supabase technical project.
-- Track every completed access-triggered Gemini review of a published article.
-- The original article remains the source of truth; review history records the count and concise changes.
ALTER TABLE public.blog_polish
  ADD COLUMN IF NOT EXISTS verification_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS open_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_opened_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_changes jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS review_history jsonb NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.blog_polish'::regclass
      AND conname = 'blog_polish_verification_count_nonnegative'
  ) THEN
    ALTER TABLE public.blog_polish
      ADD CONSTRAINT blog_polish_verification_count_nonnegative
      CHECK (verification_count >= 0 AND open_count >= 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS blog_polish_last_opened_idx
  ON public.blog_polish (last_opened_at DESC);
CREATE INDEX IF NOT EXISTS blog_polish_verification_count_idx
  ON public.blog_polish (verification_count DESC);

-- Backfill existing published articles: the first embedded Markdown/HTML image becomes
-- the featured image and social preview when no explicit featured image exists.
WITH embedded AS (
  SELECT
    id,
    COALESCE(
      (regexp_match(content, $md$!\[[^]]*\]\((https?://[^ )]+)$md$))[1],
      (regexp_match(content, $html$<img[^>]+src=["'](https?://[^"']+)["'][^>]*>$html$))[1]
    ) AS image_url
  FROM public.articles
  WHERE content IS NOT NULL
    AND (featured_image IS NULL OR btrim(featured_image) = '')
)
UPDATE public.articles AS a
SET featured_image = e.image_url,
    og_image_url = COALESCE(NULLIF(a.og_image_url, ''), e.image_url),
    updated_at = now()
FROM embedded AS e
WHERE a.id = e.id
  AND e.image_url IS NOT NULL;

-- Preserve one known completed review from the legacy first-open verifier where one exists.
UPDATE public.blog_polish
SET verification_count = 1,
    open_count = GREATEST(open_count, 1),
    last_opened_at = COALESCE(last_opened_at, ai_reviewed_at),
    last_changes = COALESCE(NULLIF(last_changes, '[]'::jsonb), jsonb_build_object(
      'changed', false,
      'summary', 'A legacy Gemini cross-check was recorded before the continuous review counter was introduced.',
      'issues_fixed', '[]'::jsonb
    )),
    review_history = CASE
      WHEN jsonb_array_length(COALESCE(review_history, '[]'::jsonb)) = 0
      THEN jsonb_build_array(jsonb_build_object(
        'check_number', 1,
        'checked_at', ai_reviewed_at,
        'status', ai_review_status,
        'model', COALESCE(ai_review_model, 'Gemini'),
        'changed', false,
        'issues_found', jsonb_array_length(COALESCE(ai_review_issues, '[]'::jsonb)),
        'issues_fixed', 0,
        'summary', 'Legacy Gemini cross-check migrated into review history.'
      ))
      ELSE review_history
    END
WHERE verification_count = 0
  AND ai_review_status IN ('passed', 'held')
  AND ai_reviewed_at IS NOT NULL;
