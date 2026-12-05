# What runs by itself (and what to do when it stops)

Nothing here needs an AI assistant to keep working. This page lists every automatic job, where it lives, how to see whether it is running, and the one thing to do if it is not.

## 1. How AI publishing works

The current architecture has three distinct responsibilities:

- **Neon** is the content database for published notes, MCQs, flashcards, essays and topic pages.
- **Supabase Edge Function `ompath-ai`** is the AI execution gateway. Groq drafts; Gemini performs independent clinical-content review.
- **Cloudflare Pages API routes** orchestrate publishing and write approved content to Neon. GitHub Actions calls those routes using its verified workflow identity.

When a note is published, the daily GitHub Actions workflow can create:
- Note-based MCQ banks (`note-mcqs`).
- Note-based flashcard decks (`note-flashcards`).
- Note-based essay sets (`note-essays`): four SAQs and one LAQ, with point-form model answers.

The essay task publishes only after the independent Gemini review passes. If drafting, review or Neon persistence fails, it does not publish an unchecked set. Existing essay sets are skipped rather than overwritten. MCQ and flashcard top-ups preserve existing questions/cards.

**Important: do not deploy the legacy `supabase/functions/note-essays` implementation.** It writes essay content through the Supabase database client. The current content store is Neon; use the Cloudflare topic-maintenance route instead. MCQ and flashcard maintenance also run through that Neon-backed route.

**Check the automation:** GitHub > Actions > “Daily topic pages and AI overviews”. Inspect the individual stages for topic generation, MCQs, flashcards and essays.

**Check AI execution:** Supabase project `rcntjfzivtnijnkliouc` > Edge Functions > `ompath-ai` logs. The function is the gateway; separate provider calls should not be made from browser code or Cloudflare API routes.

**Check content persistence:** Neon project `weathered-butterfly-12926305`, production branch. If Neon returns HTTP 402/quota exceeded, content reads and writes may fail even while the website shell and cached recent-resource feed still load.

**Current throughput:** the scheduled topic workflow is configured for 10 + 4 + 4 = 18 new topic pages per day. Manual workflow dispatch defaults to 50. The 50/day scheduled target is not yet configured. Do not increase the schedule until Groq and Gemini quotas can sustain it; when a provider quota is exhausted, the queue stops rather than publishing unreviewed material.

**If AI stops:** check the Supabase `ompath-ai` provider logs and the Neon project quota first. Add/rotate `GROQ_API_KEYS` and `GEMINI_API_KEYS` only in the Supabase Edge Function secrets. Never put provider keys in browser code or public environment variables. The next scheduled run can resume from the first unprocessed candidate.

## 2. GitHub Actions (github.com > your repository > Actions)

| Workflow | When | What it does | If it fails |
|---|---|---|---|
| Site health check | After every deploy and every morning | Opens real pages on phone and desktop width and fails on script errors, empty pages, sideways scrolling | GitHub e-mails you; the log names the page |
| Sitemap check | Every Monday | Fetches every sitemap address as Googlebot; fails on errors, redirects, noindex or a wrong canonical | The log lists the addresses. Fix the page, or remove it from the sitemap source |
| Tell search engines about new pages | Every day | Sends new and changed pages to IndexNow | Run it again from the Actions tab |
| Daily topic pages and AI overviews | Every day | Writes topic pages and rebuilds the picture sitemap | Run it again; it resumes |
| Supabase keep-alive | Every 6 hours | Keeps the free database awake | Run it again |
| Sort new Drive notes with AI | Every Monday | Files new Drive notes under the right unit | Run it again |

Any workflow can be started by hand: Actions > pick it > Run workflow.

## 3. Google Search Console (search.google.com/search-console)

Property: `https://www.ompathstudy.com/`. Sitemaps submitted: `sitemap.xml`, `image-sitemap.xml`, `library-sitemap.xml`, `dental-sitemap.xml`, `topics-sitemap.xml`, `sitemap-dynamic.xml`. New pages are found through them. Look at Pages > "Why pages aren't indexed" about once a month. Some entries are normal and not errors: pages marked noindex on purpose (search results, exam start pages), old addresses that redirect, and `/contests/.../register` (blocked in robots.txt on purpose).

## 4. Production hosting (Cloudflare Pages)

The production site is Cloudflare Pages project `ompathstudy-main`, with `https://ompathstudy.com` as its live domain. A successful GitHub check is not a deployment: verify the Cloudflare deployment stages and then test the live URL. Vercel checks may exist for secondary projects, but they do not prove the Cloudflare production release.

## 5. Daily study features for students

Daily dose (5 questions), drug of the day, case of the day, the reminder bar and the "This week" replay and test page (`/daily/week`) are built from the same fixed lists, so they work with no daily job. A day can always be replayed exactly as it was.

## 6. Things only you can do

- Keep the Cloudflare, Supabase and Neon accounts reachable by an e-mail you can open.
- Restore Neon quota and ensure Groq/Gemini provider quotas can sustain the intended publishing volume (section 1).
- Read the e-mails from GitHub when a check fails; each one says which page is wrong.
- Review a few new AI cases and notes each week for medical accuracy. The AI writes; a clinician should still check.
