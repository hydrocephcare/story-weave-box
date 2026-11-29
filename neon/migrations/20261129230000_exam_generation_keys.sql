ALTER TABLE public.mcq_sets
  ADD COLUMN IF NOT EXISTS generation_key text;

CREATE UNIQUE INDEX IF NOT EXISTS mcq_sets_generation_key_unique
  ON public.mcq_sets (generation_key)
  WHERE generation_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_mcq_sets_exam_year_type_created
  ON public.mcq_sets (exam_year, exam_type, created_at DESC)
  WHERE published = true AND deleted_at IS NULL;
