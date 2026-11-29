-- Neon Auth table grants are separate from row-level security policies.
-- The existing public-read policy restricts topic_pages rows to published content;
-- this restores the table-level SELECT grant without widening that policy.
GRANT SELECT ON TABLE public.topic_pages TO authenticated;

-- Do not grant authenticated EXECUTE on save_topic_deep. Its privileged write
-- path is restricted to the trusted Neon gateway/service role.
