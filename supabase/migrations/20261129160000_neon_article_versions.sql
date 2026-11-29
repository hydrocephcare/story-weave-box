-- NOTE: This migration is stored in the legacy supabase/migrations folder for repository tooling,
-- but it MUST be applied to Neon only, never to the Supabase project.
-- Article bodies and revision snapshots belong in Neon, never in Supabase.
-- This private schema is only accessed by the Cloudflare server runtime through DATABASE_URL.
CREATE SCHEMA IF NOT EXISTS app_private;
REVOKE ALL ON SCHEMA app_private FROM PUBLIC;

CREATE TABLE IF NOT EXISTS app_private.article_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  version_number integer NOT NULL CHECK (version_number > 0),
  title text NOT NULL,
  content text NOT NULL,
  meta_title text,
  meta_description text,
  featured_image text,
  og_image_url text,
  reading_time_minutes integer,
  source text NOT NULL DEFAULT 'gemini_review'
    CHECK (source IN ('gemini_review', 'admin_edit', 'import')),
  change_summary text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT article_versions_article_version_unique UNIQUE (article_id, version_number)
);

CREATE INDEX IF NOT EXISTS article_versions_article_created_idx
  ON app_private.article_versions (article_id, created_at DESC);

REVOKE ALL ON TABLE app_private.article_versions FROM PUBLIC;
