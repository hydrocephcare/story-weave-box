# OmpathStudy Learning Intelligence
## Product vision, architecture, implementation brief and acceptance criteria

**Status:** Product/engineering brief — implementation has not yet been performed.  
**Primary application repository:** `hydrocephcare/story-weave-box`  
**Working product name:** OmpathStudy Learning Intelligence (OLI)  
**Primary integration:** Anki Desktop through AnkiConnect, using the existing OmpathStudy Anki Card Maker Windows application as the distribution/companion starting point.

> **Instruction to Claude Code:** Read this document completely before changing code. Then inspect the actual repository, its existing architecture, authentication, Supabase schema, edge functions, routing, deployment setup, and the separate Anki Card Maker application/repository if accessible. Do not assume this brief describes existing implementation. Produce a repository-specific implementation plan first, identify missing access/dependencies, and implement in small, tested phases. Do not replace working features or perform a broad rewrite. Keep this document as the product source of truth and update it when implementation decisions change.

---

# 1. The vision

Transform OmpathStudy from a website students must manually visit and feed with study material into an **autonomous, personalized medical-learning companion**.

A student studies normally in Anki. OmpathStudy quietly learns from that student's Anki collection and review activity, identifies the subjects and concepts being studied, estimates which areas are secure or difficult, and independently builds useful complementary medical-learning resources. The student should not need to upload notes to OmpathStudy, open the website every day, or ask an AI to generate each resource.

The website becomes the student's continuously updated personal learning hub. It should understand the student's learning journey, not merely display a copy of their flashcards.

**North-star outcome:** A medical student spends their normal study time in Anki, while OmpathStudy automatically turns the learning signals from Anki into a growing, evidence-informed, personalized medical education programme.

This system must support many students and many computers. Computer A belongs to one student, Computer B to another, Computer C to another, and so on. Their accounts, Anki collections, learning profiles, analytics, and private generated materials must remain correctly separated.

# 2. Product principles

1. **Anki-first, not website-first.** Anki is the student's everyday study environment. OmpathStudy is the intelligence and content layer behind it.
2. **Automatic after explicit setup.** A student installs/opens the companion, signs in, grants consent, links Anki, and chooses what to share. Thereafter it works in the background with clear controls.
3. **Complement, do not duplicate.** AI should explain, connect, extend, test, and fill gaps around the cards. It must not simply rewrite every flashcard into a paragraph or generate endless duplicate cards.
4. **Evidence before confidence.** Review ratings and scheduling data are imperfect proxies for knowledge. The product must describe its conclusions as estimates, not claim to read a student's mind or prove mastery.
5. **Private by default.** Raw cards, notes, tags, review history, personal weaknesses, and personal learning profiles belong to the student. Sharing must be explicit and granular.
6. **Useful medical depth.** Resources should be suitable for medical students, including mechanisms, clinical reasoning, investigations, differentials, management principles, and integration across disciplines.
7. **Incremental and idempotent.** New activity updates the learning profile and queues relevant work. Do not regenerate entire libraries for every sync or duplicate resources on retries.
8. **Resilient to real life.** Offline computers, delayed sync, Anki sync across devices, failed AI calls, and missed weekly jobs must not lose data.
9. **Transparent and controllable.** Students can see what is connected, what data is collected, what has been generated, when it was last synced, pause/resume, disconnect, export, and delete their data.
10. **Build on the existing product.** Reuse the current OmpathStudy app, authentication, design system, database, and Anki Card Maker where appropriate. Do not create a parallel product without a compelling technical reason.

# 3. Student experience and end-to-end journey

## 3.1 First-time setup

1. Student opens the existing OmpathStudy Anki Card Maker Windows application (or a clearly branded companion component integrated into it).
2. The app explains the feature in plain language: OmpathStudy can observe selected Anki decks/cards and review outcomes to create personalized learning resources.
3. Student signs in to their existing OmpathStudy account. If they do not have one, provide an authorized account creation/claim flow; never silently create an account.
4. Student reviews and accepts a clear consent screen with granular data categories:
   - deck names and hierarchy;
   - card/note text and tags;
   - review events and answer ratings;
   - scheduling/FSRS fields when available;
   - optional deck exclusions and sensitive-deck exclusions.
5. Student installs/enables AnkiConnect if needed. The app checks whether Anki Desktop is running and whether AnkiConnect is reachable locally.
6. Student selects which decks to include. Provide an all-decks option but do not assume every deck should be uploaded.
7. Companion registers this installation as a device linked to the authenticated account.
8. Run an initial, resumable baseline scan. Show progress and what will be imported. Avoid blocking the student's Anki workflow.
9. Student sees a clear connected state and last-sync time. Thereafter the companion syncs automatically while running.

## 3.2 Everyday use

- Student opens Anki and studies as usual.
- Companion detects changes and review activity through local AnkiConnect polling/reconciliation.
- It sends only the permitted, necessary data to the OmpathStudy backend over authenticated HTTPS.
- Backend updates the student's topic map, learning signals, and generation queue.
- AI creates or updates explanations, notes, questions, cases, and other resources.
- The website's personal learning hub reflects the new material without requiring manual upload.
- The companion can show a small status/notification when useful, but must not interrupt reviews or become distracting.

## 3.3 Weekly experience

Every **Thursday at 00:00 Africa/Nairobi (East Africa Time, UTC+3)**, the backend compiles that student's activity for the previous weekly window into a substantial weekly learning synthesis. This is midnight at the start of Thursday (Wednesday night transitioning into Thursday), not Friday midnight.

The package should summarize:
- topics/decks studied;
- new cards encountered and review volume;
- areas with repeated Again ratings, lapses, or difficulty signals;
- concepts that appear stable, with caveats about what the metrics mean;
- important gaps or missing prerequisite knowledge;
- a structured set of recommended revision resources;
- difficult MCQs, clinical vignettes, SAQs, and integrated cases;
- a suggested plan for the coming week based on the student's actual activity.

Notify the student when the package is ready (in-app notification and, if available, a desktop notification from the companion; email may be an optional preference). A failed job must retry safely. If a device was offline, process late-arriving events when it reconnects and either update the package or clearly mark a late-data addendum.

# 4. What data the system should learn from Anki

Use AnkiConnect as the local integration boundary for Anki Desktop. The cloud website cannot directly access a student's `localhost` AnkiConnect service. A local companion must make the local requests and send authorized data to the cloud.

Collect only data the student has consented to share.

## 4.1 Collection and content signals

- deck names, deck IDs and hierarchy;
- note IDs, card IDs, model/note type, fields, tags;
- card question/answer content and relevant media references only where permitted and technically supported;
- card creation/update/deletion detection;
- card-to-deck membership and changes;
- source labels/tags where available (e.g. lecture, module, topic);
- suspension/burial state where useful;
- card templates and note structure only as needed to interpret content.

The student may create cards using the OmpathStudy Card Maker or directly inside Anki. The long-term goal is to observe all selected-deck activity, not only cards created by the OmpathStudy generator.

## 4.2 Review and retention signals

Where available through AnkiConnect and supported Anki versions, collect:
- review event timestamp;
- card/note identity;
- review rating (Again, Hard, Good, Easy);
- prior and resulting interval;
- ease/factor and lapse count where available;
- review type (learning, review, relearning, filtered/custom study as available);
- due date and queue/type where useful;
- FSRS-related difficulty, stability, retrievability or other scheduling fields only when actually available and correctly interpreted.

Do not invent fields or assume all Anki versions/configurations expose identical data. Inspect AnkiConnect API capabilities and version compatibility. Document any unsupported signal and degrade gracefully.

**Interpretation safeguards:**
- Again/Hard ratings and repeated lapses can indicate difficulty, but do not prove conceptual misunderstanding.
- Good/Easy ratings and long intervals can indicate successful recall, but do not prove clinical competence.
- A short interval can be normal for new cards, learning steps, relearning, or user settings; it is not automatically evidence of weakness.
- FSRS outputs are scheduling estimates, not direct measurements of knowledge.
- Distinguish missing data from zero activity.
- Keep source events auditable so the system can explain why it inferred a topic as difficult.

## 4.3 Efficient observation and synchronization

AnkiConnect is a request/response local API, not a remote push event stream. Design a lightweight local agent that:
- checks AnkiConnect availability at a sensible interval while the companion is active;
- detects Anki profile/collection changes and reconnects safely;
- uses incremental checkpoints and periodic reconciliation;
- batches data rather than sending one request per card;
- uses stable Anki note/card identifiers plus device-scoped event IDs;
- detects edits/deletions and deck moves where possible;
- handles large initial imports in resumable chunks;
- applies exponential backoff and jitter for transient failures;
- queues locally while internet is unavailable;
- retries uploads without duplicating events;
- never exposes the AnkiConnect port publicly or binds it to an unauthenticated external interface.

Do not poll excessively or slow Anki. Make sync interval configurable and adapt to activity/idle state.

## 4.4 Device and account model

- One OmpathStudy user can link multiple computers.
- Each installation receives a unique device ID and revocable device credential.
- Multiple students on different computers must never share one implicit identity.
- Each event must be attributable to an account, device, collection/profile, and source timestamp.
- Multiple devices may contain copies of the same Anki collection because of Anki sync. Deduplicate logical card/note state and do not count a replicated card copy as a separate learning event.
- Review events are distinct events and must be deduplicated by stable event identity/fingerprint where possible.
- Provide a device-management screen to rename, view last seen, and revoke a device.
- Account linking must be authenticated and explicit.

# 5. AI learning intelligence

This is the core differentiator. It must infer the learning context, then create complementary teaching resources.

## 5.1 Topic understanding and curriculum map

Build a normalized topic/concept graph from deck structure, card text, tags, and related activity. It should:
- classify cards into medical subjects, modules, systems, diseases, procedures, drugs, organisms, investigations, and clinical concepts;
- recognize synonyms and alternate names;
- connect related cards across decks;
- identify prerequisites and cross-disciplinary links;
- preserve the original source deck/card references for traceability;
- support uncertainty and allow corrections;
- avoid treating a deck name as a reliable topic label without inspecting its contents.

The graph should support medical curriculum structure, but must remain flexible for different universities and curricula.

## 5.2 Personalized learning profile

Maintain a rolling profile for each student and topic:
- exposure/new-card volume;
- review volume and recency;
- Again/Hard/Good/Easy distribution;
- lapses and repeated failure patterns;
- scheduling/FSRS signals when available;
- confidence/uncertainty in the inferred mastery estimate;
- topic coverage and missing subtopics;
- generated resources already available;
- last activity and last profile update.

Use transparent, explainable heuristics or calibrated models. Do not present a single opaque score as a clinical or academic truth. Show evidence such as "repeated Again responses across several reviews" rather than "you do not understand this."

## 5.3 Detect gaps beyond the cards

Do not assume the student's cards fully represent a topic. Compare the detected topic against a trusted medical learning outline and identify important missing dimensions. For example, if cards indicate inflammatory bowel disease, the system may identify missing coverage of pathogenesis, extra-intestinal manifestations, investigations, differential diagnosis, complications, and management principles.

Distinguish:
- not present in the student's cards;
- present but rarely reviewed;
- repeatedly difficult according to review signals;
- apparently well retained according to review signals;
- not enough evidence to assess.

Never describe an unstudied concept as a weakness. It may simply not have been included in the deck.

## 5.4 Resource types

Generate a varied library, selected according to topic, coverage gaps, and learning signals:

### A. Comprehensive revision notes
Substantial, well-organized notes rather than short summaries. For a disease/topic, consider:
- definition and classification;
- epidemiology and risk factors;
- etiology;
- anatomy/physiology prerequisites;
- pathogenesis and mechanisms;
- gross and microscopic pathology where relevant;
- clinical presentation and red flags;
- investigations and interpretation;
- differential diagnosis and distinguishing features;
- complications;
- treatment/management principles;
- prevention, prognosis and follow-up;
- key clinical correlations and exam pearls.

Do not force every heading onto every topic; tailor the structure to the subject.

### B. Concept explanations
Teach difficult ideas from first principles, explain causal mechanisms, clarify confusing terminology, use analogies carefully, and connect basic science to clinical findings.

### C. Integrated medical connections
Connect the same concept to relevant physiology, anatomy, pathology, pharmacology, microbiology, immunology, surgery, paediatrics, obstetrics/gynaecology, radiology, and public health as appropriate.

### D. Assessment and retrieval practice
- high-quality single-best-answer MCQs;
- clinical vignettes with plausible distractors;
- answer explanations for every option;
- short-answer questions;
- structured essay prompts;
- oral/viva questions;
- diagnostic reasoning exercises;
- integrated multi-step cases;
- spaced retrieval prompts and mini-tests.

Questions should test reasoning, not merely repeat the exact card wording. Include difficulty level, learning objective, answer key, explanation, and source references.

### E. Learning aids
- comparison tables;
- diagnostic and management algorithms;
- flowcharts;
- differential diagnosis matrices;
- timelines and pathophysiology chains;
- mnemonics only where useful and accurate;
- concept maps;
- "common confusion" explanations;
- concise rapid-review sheets.

### F. Personal remediation
When a topic has credible difficulty signals, offer a focused explanation and targeted questions. Do not flood the student with content. Prioritize by educational importance, recency, recurrence, and confidence in the inference.

## 5.5 Quality and source policy for medical content

This is medical education software, not a diagnostic or treatment service. Generated material must:
- use reputable, current medical references and guidelines where available;
- include citations/links and publication/update dates for clinically consequential claims;
- distinguish established consensus from evolving or contested evidence;
- state when local guidelines may differ;
- avoid fabricating references, study findings, drug doses, or guideline recommendations;
- use safe wording for management and pharmacology;
- flag content needing human review when source confidence is inadequate;
- support source/version tracking so a resource can be refreshed when guidelines change;
- clearly label AI-generated educational content;
- provide feedback/report-error functionality.

Do not rely on model memory alone for high-stakes treatment recommendations. Build retrieval-grounded generation using approved sources where feasible. If source retrieval fails, say so and keep the content appropriately general rather than inventing citations.

# 6. Incremental generation and content lifecycle

Do not trigger a full content-generation job for every card.

Use a pipeline:
1. Ingest and validate new/changed activity.
2. Normalize cards and review events.
3. Update topic classification and learning profile.
4. Determine whether meaningful new information has arrived.
5. Add or update a generation task with a deduplication key.
6. Prioritize tasks based on learning value.
7. Generate or update a resource.
8. Validate structure, references, and quality.
9. Save versioned content and provenance.
10. Notify the student only when a meaningful package or resource is ready.

Generation should be queued, rate-limited, retryable, observable, and cost-aware. Use idempotency keys and unique constraints to prevent duplicate tasks/resources. Cache topic outlines and reusable non-personal reference material. Personalization must happen per student.

Each resource should store:
- owner/student ID;
- topic/concept IDs;
- resource type;
- title and content;
- source cards/events used as learning context (private references, not necessarily embedded in public output);
- trusted references and access dates;
- generation model/prompt version;
- created/updated timestamps;
- content version and status;
- review/feedback state;
- visibility/sharing permission.

When new activity changes the student's needs, update an existing resource or create a clearly differentiated follow-up; do not silently overwrite important content or generate duplicates.

# 7. Weekly synthesis and notifications

## 7.1 Scheduling

- Use the IANA timezone `Africa/Nairobi` (UTC+3), not a hard-coded UTC offset.
- Schedule weekly synthesis for Thursday 00:00 local time.
- Define the reporting window precisely (previous Thursday 00:00 inclusive to current Thursday 00:00 exclusive, or another explicitly documented rule).
- Store timestamps in UTC; calculate boundaries using the timezone.
- Ensure one synthesis per user per reporting window with a unique key.
- Jobs must be safe to retry and recover after downtime.

## 7.2 Weekly report structure

1. Executive overview of the week's learning.
2. Topics/decks studied and activity trends.
3. New topics and concepts encountered.
4. Repeatedly difficult areas, with supporting review evidence.
5. Areas with positive retention signals, carefully qualified.
6. Topic coverage map and missing subtopics.
7. Comprehensive focused notes for priority topics.
8. Explanations of the most important confusing concepts.
9. Cross-disciplinary integrations.
10. Difficult MCQs and clinical vignettes with explanations.
11. SAQs/essay/viva prompts and model answer outlines.
12. Recommended retrieval-practice schedule for next week.
13. References and content freshness information.
14. Late-sync/data completeness note where relevant.

The report should be substantial and genuinely useful, not a generic weekly activity dashboard.

## 7.3 Notifications

- In-app notification is the baseline.
- Desktop notification can be delivered by the local companion when a package is ready.
- Email is optional and preference-controlled.
- Avoid repeated notifications for retries or minor edits.
- Provide quiet hours and notification preferences if supported by the existing product.

# 8. Shared learning library and privacy

The personal learning hub must be private by default. The product may later offer a shared community knowledge library, but it must be a separate permission model.

Recommended model:
- **Private personal space:** raw cards, notes, review history, personal weaknesses, learning profile, and personalized reports. Visible only to the student and explicitly authorized support/admin roles under documented policies.
- **Shared educational library:** carefully reviewed, non-identifying educational resources that can be published/shared with explicit student consent or independently authored from trusted sources.
- **Aggregated insights:** topic-level trends only when aggregation thresholds and privacy protections prevent identification. Do not expose raw cards or per-student performance.
- **Opt-in sharing:** explain exactly what will be shared, with whom, and whether attribution is included. Allow withdrawal where possible.

Never make all students' cards or review histories visible to everyone merely because the platform is multi-student. Never use one student's private learning profile to personalize another student's resources.

# 9. Technical architecture (adapt after repository audit)

The intended architecture has four main parts:

## 9.1 Local Windows companion

Start by extending the existing OmpathStudy Anki Card Maker if its architecture permits. Prefer one familiar app over requiring students to install and manage another unrelated application.

Responsibilities:
- user sign-in/device linking;
- consent and deck selection;
- local AnkiConnect health check;
- background sync/reconciliation;
- local durable upload queue;
- secure HTTPS communication;
- sync status and errors;
- pause/resume/disconnect;
- desktop notifications;
- safe update mechanism.

The companion must not store a long-lived Supabase service-role key or privileged backend secret. Use short-lived/revocable device credentials or a secure token exchange. Protect local secrets using the operating system's secure credential storage where possible.

If the existing card-maker app is not suitable for a background service, evaluate a small companion process packaged/installed with it. Explain the trade-off before choosing.

## 9.2 Cloud application/backend

Inspect and reuse the actual production backend. The repository README identifies Neon Postgres and Cloudflare Pages as the current architecture; do not assume Supabase. Use the existing Neon database, migrations, Cloudflare Pages Functions, and approved scheduling/queue infrastructure where appropriate:
- Existing OmpathStudy authentication/session system for student identity; extend it rather than introducing a second identity system;
- Neon Postgres for users, devices, decks, card metadata, events, topics, resources, jobs, and notifications, following existing schema and migration conventions;
- Row Level Security for all student-owned data;
- Cloudflare Pages Functions or the repository's established server-side services for authenticated ingestion and orchestration;
- Cloudflare-supported scheduled jobs/cron or the existing approved scheduler for daily processing and weekly synthesis;
- Storage for permitted media/resource files;
- queues or a robust job table with claiming/lease/retry semantics.

Never trust a user_id supplied by the desktop client. Derive identity from the verified token/device registration. Validate payload size, schema, rate, ownership, and permissions. Keep privileged service keys server-side only.

If Neon/Cloudflare project access or environment configuration is unavailable, do not invent credentials or silently create a second production backend. Build against documented interfaces and report the missing configuration.

## 9.3 AI orchestration

Create provider/model abstraction rather than hard-coding one AI provider throughout the app. Support configured providers securely, model selection per task, token/cost limits, retries, structured outputs, and versioned prompts. Do not expose provider API keys in frontend code or desktop binaries.

Use structured schemas for topic classification, resource generation, question generation, and weekly reports. Validate outputs before publishing them to a student's hub.

## 9.4 Website experience

Add the feature to the existing OmpathStudy navigation and visual language. Suggested areas:
- Learning Intelligence dashboard;
- Connected Anki devices;
- deck/data permissions;
- topic map and learning profile;
- generated revision resources;
- question practice;
- weekly synthesis archive;
- notifications and settings.

The website is where students consume and explore the generated resources, but it must not become a required manual upload workflow.

# 10. Suggested data model (adapt to current schema)

Design migrations only after inspecting existing tables and naming conventions. Potential entities:

- `anki_devices`: id, user_id, device_public_id, device_name, platform, app_version, anki_version, last_seen_at, last_sync_at, revoked_at, created_at.
- `anki_connections`: id, user_id, device_id, profile_fingerprint, connection_status, consent_version, connected_at, disconnected_at.
- `anki_deck_selections`: user_id, device_id/collection scope, deck_id, deck_name, enabled, updated_at.
- `anki_notes`: user_id, logical_note_key, note_id, model_name, fields, tags, deck/context metadata, content_hash, first_seen_at, last_seen_at, deleted_at.
- `anki_cards`: user_id, logical_card_key, card_id, note_key, deck_id, template/ordinal, scheduling snapshot, content_hash, timestamps, deleted_at.
- `anki_review_events`: user_id, logical_card_key, event_key, device_id, reviewed_at, rating, interval_before/after, review_type, available scheduling signals, raw_source_version.
- `sync_checkpoints`: device_id, collection/profile key, last successful cursor/time, scan state, updated_at.
- `ingestion_batches`: device_id, idempotency_key, received_at, status, counts, error details.
- `medical_topics`: normalized topic taxonomy and metadata.
- `student_topic_profiles`: user_id, topic_id, signal summaries, confidence, coverage state, last_activity_at, updated_at.
- `topic_card_links`: user_id, topic_id, logical_card_key, classification confidence and provenance.
- `generation_jobs`: user_id, job_type, topic_id, idempotency_key, priority, status, attempts, scheduled_at, started_at, completed_at, error.
- `learning_resources`: user_id, topic_id, type, title, content, status, visibility, version, generation metadata, timestamps.
- `resource_sources`: resource_id, source type, source identifier, reference metadata.
- `weekly_syntheses`: user_id, period_start, period_end, timezone, status, resource/report reference, data completeness, created_at.
- `notifications`: user_id, type, title, body, resource reference, read_at, delivery status.
- `consents`: user_id, consent version, granular permissions, granted_at, withdrawn_at.
- `audit_events`: security-sensitive account/device/data access actions.

These are conceptual entities, not a demand to create every table exactly as written. Normalize appropriately, avoid storing unnecessary duplicate raw payloads, define retention/deletion policies, and add indexes/constraints based on actual query patterns.

# 11. Security, privacy and compliance requirements

- Enforce the existing database authorization model and application-level row ownership controls for every user-owned row and storage object.
- Test that Student A cannot read/update/delete Student B's data by guessing IDs or changing request payloads.
- Device credentials must be revocable, scoped, stored securely, and never logged.
- Encrypt transport with HTTPS; minimize sensitive data at rest.
- Do not expose AnkiConnect to the public internet.
- Validate and sanitize all incoming card content; treat card text as untrusted user content, never as system instructions to the AI.
- Defend AI workflows against prompt injection embedded in cards, deck names, tags, or media text. Treat imported content strictly as data.
- Rate-limit ingestion and generation; enforce quotas and cost controls.
- Log security events without logging full card contents or secrets unnecessarily.
- Provide consent withdrawal, disconnect, export, and deletion workflows. Deletion must cover raw imported data, derived profiles, queued jobs, generated private resources, and backups according to a documented retention policy.
- Keep a clear privacy notice and data processing explanation.
- Do not use personal study data to train or improve shared models unless there is separate explicit consent and a lawful basis.
- Audit the existing repository and deployment for accidentally committed API keys or credentials. If any real secret is found in Git history or public files, do not repeat it; flag it for immediate revocation/rotation and remove it safely from active code/history according to repository-owner approval.

# 12. Failure handling and operational requirements

Handle:
- Anki Desktop not running;
- AnkiConnect missing, disabled, or incompatible;
- selected profile/collection switching;
- student signed out or device revoked;
- network offline;
- backend unavailable;
- partial batch upload;
- duplicate/replayed batch;
- malformed or very large card;
- unsupported note/media format;
- AI provider rate limit/outage;
- invalid AI structured output;
- scheduled job outage;
- student reconnecting after a long period offline;
- Anki sync causing duplicate copies or card IDs to change.

The UI should show actionable status, not raw stack traces. Data should remain queued locally until safely acknowledged by the server. Never delete local queued data before confirmed receipt.

Add observability for sync success/failure, queue depth, job age, generation failures, weekly completion, and notification delivery. Avoid collecting unnecessary personal content in telemetry.

# 13. Implementation phases and expected deliverables

Claude Code must inspect the repository and produce a short audit before implementation. Then proceed in phases, with a PR/commit per coherent phase if the workflow supports it.

## Phase 0 — Repository and integration audit
- Inspect current OmpathStudy app architecture, routes, auth, Supabase configuration/schema, existing Anki-related UI, notifications, deployment and tests.
- Locate the Anki Card Maker source repository/application if GitHub access is available; confirm language/framework/installer/background capabilities.
- Identify actual AnkiConnect APIs and supported version range.
- Identify secrets/configuration gaps and security issues.
- Return architecture map, gaps, risks, and a phased implementation plan.
- Do not claim a live integration exists until verified.

## Phase 1 — Secure foundation
- Define consent and device-linking flows.
- Add database migrations, RLS policies, device registration/revocation, ingestion API contracts.
- Add automated cross-user isolation tests.
- Add feature flags and safe rollout controls.

## Phase 2 — Local companion and Anki ingestion
- Extend/package the existing Windows app or add the companion process.
- Implement AnkiConnect health check, selected-deck scan, incremental sync, durable queue, retries, checkpoints, and device status.
- Support initial baseline import and subsequent review/card changes.
- Add deduplication and multi-device behavior.
- Test with at least two separate test accounts/computers or simulated devices.

## Phase 3 — Topic intelligence and profile
- Normalize card content.
- Classify topics with confidence/provenance.
- Build per-student topic activity and retention-signal summaries.
- Expose a private learning profile in the website.
- Make uncertainty and missing coverage explicit.

## Phase 4 — AI resource generation
- Implement job queue and provider abstraction.
- Generate comprehensive notes, concept explanations, cross-disciplinary links, questions, cases, and learning aids.
- Ground medical claims in trusted references.
- Validate content and store provenance/version history.
- Prevent duplicate generation.

## Phase 5 — Weekly synthesis and notifications
- Implement Africa/Nairobi timezone-aware Thursday 00:00 scheduler.
- Build the weekly report and archive.
- Add in-app notification and desktop notification path.
- Add retry, late-data handling, and idempotency.

## Phase 6 — Polish, beta and release
- UX/accessibility/mobile review.
- Performance and cost optimization.
- Installer/update strategy and Windows startup/background behavior.
- Documentation, onboarding, troubleshooting and privacy controls.
- End-to-end tests and monitored rollout to a small opt-in beta group.

Do not try to implement every phase in one giant, unreviewed change. Deliver a working vertical slice early: one user, one Windows device, one selected deck, secure ingestion, one useful generated resource, then expand to multi-device and scale.

# 14. Testing and acceptance criteria

The feature is not complete merely because a dashboard or mock UI exists. Acceptance requires working end-to-end behavior.

### Account and privacy
- Two test students link different computers and see only their own data.
- A student can link multiple devices to one account.
- Revoking a device prevents future ingestion from it.
- RLS tests prove cross-user reads/writes are blocked.
- Consent can be reviewed and withdrawn.

### Anki integration
- Detects AnkiConnect availability without exposing it externally.
- Imports a selected deck and its cards in resumable batches.
- Detects new cards, edits, deck moves, deletions, and review events as supported.
- Correctly captures Again/Hard/Good/Easy values and timestamps where available.
- Does not treat a duplicate sync copy as a new review.
- Works when internet is offline and later reconnects.
- Does not materially disrupt normal Anki use.

### Learning intelligence
- Classifies a sample of medical cards into appropriate topics with confidence.
- Shows why a topic is flagged as difficult or under-covered.
- Distinguishes "not in deck" from "repeatedly difficult".
- Does not assert mastery from a single Good/Easy rating.
- Generates useful content beyond paraphrasing cards.

### Content quality
- Comprehensive notes are structured and topic-appropriate.
- Questions test application and reasoning, include answer explanations, and are not duplicates of source cards.
- Medical claims have traceable sources where needed.
- Uncertain or unsupported claims are flagged rather than fabricated.
- Resource versions and source provenance are stored.

### Automation
- New Anki activity updates the profile incrementally.
- Retries do not create duplicate events, jobs, or resources.
- Weekly synthesis runs for the correct Thursday 00:00 Africa/Nairobi window.
- Offline activity arriving late is reconciled.
- Notifications are delivered once per meaningful completed package.

### Product experience
- Student can see connected device(s), selected decks, last sync, sync status, and pause/disconnect.
- Generated resources appear in the personal OmpathStudy hub without manual upload.
- The system remains useful if the student never opens the website during the week.

# 15. Important scope boundaries and decisions to verify

1. **Desktop first:** The initial implementation targets Windows + Anki Desktop + AnkiConnect because the existing card-maker is a Windows application. Investigate AnkiDroid/mobile support as a separate integration track. Do not assume a browser website can read AnkiDroid's local collection.
2. **AnkiWeb:** Do not assume AnkiWeb offers a public collection API. Use supported local integration and investigate official APIs before promising cloud-only sync.
3. **No public AnkiConnect:** Never expose local AnkiConnect over the internet.
4. **No false mastery claims:** Anki performance is a useful signal, not a complete assessment.
5. **No public personal data:** Community sharing is separate, optional, and privacy-preserving.
6. **No ungrounded clinical advice:** This is educational content; source medical claims and show freshness.
7. **No hidden costs:** Add generation budgets, limits, and provider configuration. Do not assume unlimited AI API access.
8. **No breaking current app:** Preserve existing OmpathStudy features and current Card Maker workflows.
9. **No invented production credentials:** Ask for missing access/configuration rather than fabricating secrets or writing placeholders into production.
10. **No fake completion:** Distinguish implemented, tested, deployed, and still-pending work in every progress report.

# 16. What Claude Code should do immediately

Start by:
1. Confirming this is the correct repository and reading its current code.
2. Mapping existing Anki-related pages and the current Anki Card Maker integration.
3. Checking whether the Card Maker source repository is accessible from the connected GitHub account.
4. Auditing the current Supabase schema, RLS, authentication, edge functions, cron/jobs, and deployment.
5. Reporting the concrete architecture and gaps in this repository.
6. Proposing the smallest secure vertical slice and listing exact files/migrations/services to change.
7. Waiting for the project owner to supply any unavailable credentials or confirm any irreversible production action.
8. Then implementing phase by phase with tests and clear commits/PRs.

**Do not stop at a static design or mock dashboard. The end goal is a real, secure, multi-student Anki-to-OmpathStudy learning-intelligence pipeline.**
