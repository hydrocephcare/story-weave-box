-- Durable, reviewable curriculum proposals. This table stores proposals only;
-- it does not alter the canonical academic catalogue.
CREATE TABLE IF NOT EXISTS public.admin_curriculum_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year smallint NOT NULL CHECK (academic_year BETWEEN 1 AND 6),
  semester_number smallint NOT NULL CHECK (semester_number BETWEEN 1 AND 4),
  title text NOT NULL,
  source_text text NOT NULL,
  source_sha256 text NOT NULL,
  plan jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review','approved','rejected','applied')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid,
  reviewed_at timestamptz,
  applied_at timestamptz
);
CREATE INDEX IF NOT EXISTS admin_curriculum_plans_year_semester_idx
  ON public.admin_curriculum_plans (academic_year, semester_number, created_at DESC);
REVOKE ALL ON public.admin_curriculum_plans FROM PUBLIC, anonymous, authenticated;
