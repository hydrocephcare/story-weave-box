# Learning Intelligence – Phase 1 (secure foundation)

Status: implemented and unit-tested locally; **not applied to Neon, not deployed**. Inert unless `OLI_ENABLED=1`.

- Migration: `neon/migrations/20261225000100_learning_intelligence_foundation.sql` (consents, pairing codes, devices with hashed tokens, ingest batches, review events keyed by `event_key`, audit). RLS on, no policies: server-only access.
- API: `POST /api/oli` actions `consent`, `pair-start`, `devices`, `revoke` (student session) and `pair-complete`, `ingest` (companion, device token). User id always comes from the verified session or device row, never the request body.
- Pure logic: `api/_lib/oliCore.js` (hashing, pairing codes, batch validation, Thursday 00:00 Africa/Nairobi window).
- Tests: `src/test/learning-intelligence.test.ts` (flag, consent, pairing single-use, idempotent batches, event dedupe, revocation, cross-user isolation, window boundaries).
- Not yet: deck selection storage, companion (Phase 2), topic map, AI generation, weekly job, notifications, export/delete.
