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
