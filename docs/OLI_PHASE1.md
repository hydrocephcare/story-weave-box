# Learning Intelligence – Phase 1 (secure foundation)

Status: implemented and unit-tested locally; **not applied to Neon, not deployed**. Inert unless `OLI_ENABLED=1`.

- Migration: `neon/migrations/20261225000100_learning_intelligence_foundation.sql` (consents, pairing codes, devices with hashed tokens, ingest batches, review events keyed by `event_key`, audit). RLS on, no policies: server-only access.
- API: `POST /api/oli` actions `consent`, `pair-start`, `devices`, `revoke` (student session) and `pair-complete`, `ingest` (companion, device token). User id always comes from the verified session or device row, never the request body.
- Pure logic: `api/_lib/oliCore.js` (hashing, pairing codes, batch validation, Thursday 00:00 Africa/Nairobi window).
- Tests: `src/test/learning-intelligence.test.ts` (flag, consent, pairing single-use, idempotent batches, event dedupe, revocation, cross-user isolation, window boundaries).
- Not yet: deck selection storage, companion (Phase 2), topic map, AI generation, weekly job, notifications, export/delete.

## Later phases (local, same branch)
- Phase 2: `companion/oli_companion.py` (+ unittest). Phase 3: `buildProfile`, `/learning` page.
- Phase 4/5: `buildDigest` (deterministic weekly digest, idempotent per Thursday 00:00 Nairobi window, table `oli_weekly_digests`), `groundedPrompt` (provenance-tagged, no clinical facts). The digest is produced on request via `action: digest`; **no scheduler or AI call is wired yet** (needs approval + a secrets-managed cron and gateway call).
- Added: per-device upload rate limit (120 batches/h), secret-gated `weekly-run` + `.github/workflows/oli-weekly.yml` (Wed 21:00 UTC; skips if `OLI_CRON_SECRET` is unset), digest/export/erase on `/learning`.
- Phase 6: `export`, `delete-data` (confirm:"DELETE"), audit log, feature flag. Not done: notifications, rate limits/cost caps, Card Maker integration, production rollout.
Apply both migrations only to a reviewed Neon branch, then set `OLI_ENABLED=1`.

## Card Maker and notifications
- Anki Card Maker (local, `C:\HUMANLY\anki-cardmaker`, not a git repo) now has a "Learning" page backed by `oli_companion.py`; verified only by compile + opening the window headlessly. Needs a new build/release (not done) before students get it.
- Notifications: the weekly digest is shown on `/learning`. Pushing it into `user_notifications` needs a `notification_campaigns` row per week and a schema check against live Neon; deliberately not done blind.
