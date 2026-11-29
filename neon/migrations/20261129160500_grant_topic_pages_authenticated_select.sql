-- Neon Auth Data API grants SELECT to the authenticated database role separately
-- from row-level security policies. The existing public-read policy already limits
-- topic_pages rows to status = 'published'; this restores the missing table grant
-- so valid Neon Auth sessions can read published topics without broadening RLS.
GRANT SELECT ON TABLE public.topic_pages TO authenticated;

-- Deliberately do not grant EXECUTE on save_topic_deep here. That SECURITY DEFINER
-- RPC currently lacks its own quota/gateway authorization check; granting it to
-- authenticated would let callers bypass the AI gateway's entitlement controls.
-- Harden that RPC before exposing it to authenticated sessions.
