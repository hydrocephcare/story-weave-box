-- Neon Auth's authenticated role must be able to read published topic pages.
-- Row-level security remains enabled; the existing public-read policy limits
-- rows to status='published'. Do not grant INSERT/UPDATE/DELETE here.
GRANT SELECT ON TABLE public.topic_pages TO authenticated;
