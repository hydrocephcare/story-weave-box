-- One-click device linking (like an OAuth device flow): the companion starts a request, the signed-in
-- student approves it in the browser, the companion collects its device token exactly once.
CREATE TABLE IF NOT EXISTS public.oli_link_requests (
  id text PRIMARY KEY,
  secret_hash text NOT NULL,
  user_id uuid,
  approved_at timestamptz,
  used_at timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.oli_link_requests ENABLE ROW LEVEL SECURITY;
