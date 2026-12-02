# OmpathStudy visitor analytics

The production analytics database is Neon PostgreSQL with Neon Auth. The historical `supabase/migrations` directory name is retained for repository compatibility; it is not the production database provider.

## Identity definitions

- A signed-in identity is counted only when the visit owner maps through `site_visitor_owner.user_id` to an existing row in `neon_auth.user`.
- Retired `auth.users` identifiers are not counted as current Neon Auth accounts.
- A guest identity is a persistent browser identifier. It is not a verified person. Different browsers/devices and cleared browser storage can create separate identities.
- Automated traffic can still execute browser JavaScript and create identities. The historical aggregate event records do not contain enough request metadata to reliably classify every bot retrospectively.

## Time windows

- Recently active browser IDs: distinct presence records with a heartbeat within 2 minutes. The dashboard polls every 30 seconds. This is not a verified count of people currently viewing the site.
- Sessions: a new session begins after more than 30 minutes without a recorded page visit.
- Returning identities: identities with at least one recorded visit before the start of the selected reporting period. Multiple visits inside the selected period do not, by themselves, make an identity returning.

## Engagement counters

The engagement panel reads the Neon `public.site_analytics_daily` aggregate table and maps events by their exact `event_name`: `search`, `course_open`, `resource_open`, `mcq_answer`, `flashcard_review`, `exam_start`, and `exam_complete`. These are event totals, not unique students. The panel refreshes every 60 seconds.

## Interpretation

Do not describe browser identities or raw events as confirmed human visitors or students. For human-traffic reporting, combine these first-party counts with Cloudflare's bot/traffic analytics and maintain server-side bot classification for future events.
