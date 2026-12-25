-- Weekly digests: one per user per Thursday-00:00 Africa/Nairobi window (idempotent).
CREATE TABLE IF NOT EXISTS public.oli_weekly_digests (
  user_id uuid NOT NULL,
  window_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  digest jsonb NOT NULL,
  PRIMARY KEY (user_id, window_key)
);
ALTER TABLE public.oli_weekly_digests ENABLE ROW LEVEL SECURITY;
