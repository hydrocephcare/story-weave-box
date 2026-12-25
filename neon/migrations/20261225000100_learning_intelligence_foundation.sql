-- OmpathStudy Learning Intelligence, Phase 1 foundation (issue #216).
-- Apply only to a reviewed Neon branch. Server-side access only: RLS is enabled with no policies,
-- so the Data API / anon roles can read nothing; the API handlers enforce per-user ownership.
CREATE TABLE IF NOT EXISTS public.oli_consents (
  user_id uuid PRIMARY KEY,
  scope text NOT NULL DEFAULT 'review_history' CHECK (scope IN ('review_history','review_history_and_content')),
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE TABLE IF NOT EXISTS public.oli_pairing_codes (
  code_hash text PRIMARY KEY,
  user_id uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
CREATE TABLE IF NOT EXISTS public.oli_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  label text NOT NULL DEFAULT 'Windows companion',
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz,
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS oli_devices_user_idx ON public.oli_devices (user_id);
CREATE TABLE IF NOT EXISTS public.oli_ingest_batches (
  device_id uuid NOT NULL REFERENCES public.oli_devices(id) ON DELETE CASCADE,
  batch_id text NOT NULL,
  user_id uuid NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  accepted integer NOT NULL DEFAULT 0,
  duplicates integer NOT NULL DEFAULT 0,
  PRIMARY KEY (device_id, batch_id)
);
CREATE TABLE IF NOT EXISTS public.oli_review_events (
  user_id uuid NOT NULL,
  event_key text NOT NULL,
  device_id uuid NOT NULL,
  deck_name text NOT NULL,
  card_id bigint NOT NULL,
  note_id bigint,
  reviewed_at timestamptz NOT NULL,
  ease smallint NOT NULL CHECK (ease BETWEEN 1 AND 4),
  interval_days integer,
  duration_ms integer,
  review_kind smallint,
  PRIMARY KEY (user_id, event_key)
);
CREATE INDEX IF NOT EXISTS oli_review_events_time_idx ON public.oli_review_events (user_id, reviewed_at);
CREATE TABLE IF NOT EXISTS public.oli_audit (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL,
  action text NOT NULL,
  device_id uuid,
  at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.oli_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oli_pairing_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oli_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oli_ingest_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oli_review_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oli_audit ENABLE ROW LEVEL SECURITY;
