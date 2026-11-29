-- Neon Auth Data API grants SELECT to the authenticated database role separately
-- from row-level security policies. The existing public-read policy already limits
-- topic_pages rows to status = 'published'; this restores the missing table grant
-- so valid Neon Auth sessions can read published topics without broadening RLS.
GRANT SELECT ON TABLE public.topic_pages TO authenticated;
