-- Unified publication destinations for exam content.
-- The source record remains in its existing table; this metadata controls the sections that list it.
ALTER TABLE public.mcq_sets
  ADD COLUMN IF NOT EXISTS publication_destinations jsonb NOT NULL DEFAULT '["mcq_library"]'::jsonb;

ALTER TABLE public.full_papers
  ADD COLUMN IF NOT EXISTS publication_destinations jsonb NOT NULL DEFAULT '["past_papers","exam_center","full_papers"]'::jsonb;

CREATE TABLE IF NOT EXISTS public.content_publication_destinations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type text NOT NULL CHECK (content_type IN ('mcq_set', 'full_paper')),
  content_id uuid NOT NULL,
  destination text NOT NULL CHECK (destination IN ('mcq_library', 'past_papers', 'exam_center', 'full_papers')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (content_type, content_id, destination)
);

CREATE INDEX IF NOT EXISTS content_publication_destinations_lookup_idx
  ON public.content_publication_destinations (destination, content_type, content_id);

ALTER TABLE public.content_publication_destinations ENABLE ROW LEVEL SECURITY;
