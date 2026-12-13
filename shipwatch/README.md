# ShipWatch frontend

This is a standalone Next.js application kept separate from the OmpathStudy Vite application in the repository root.

## Run locally

From the repository root:

```bash
cd shipwatch
npm install
npm run dev
```

Open http://localhost:3000.

## Checks

```bash
npm run typecheck   # TypeScript
npm test            # Vitest unit tests in tests/
npm run build       # production build
```

`npm run build` runs the type-check and unit tests first (via `prebuild`), so the existing GitHub Actions build step also runs the tests.

## Pages

- `/` home: scan form, example link, FAQ, saved reports
- `/how-it-works`, `/checks` (what is and is not tested, severity guide), `/privacy`
- `/report/example` and `/report/<id>` for reports
- Shared sticky header with a mobile menu, skip link and footer navigation

Set `NEXT_PUBLIC_SITE_URL` (for example `https://shipwatch.app`) when deploying so `sitemap.xml`, `robots.txt` and social metadata use absolute URLs. Without it the sitemap is empty.

The `/checks` copy names page titles, descriptions and image alternative text as Version 1 checks. Update it if the backend's checks differ.

## Backend contract

The frontend sends only `POST /api/scan` with a JSON `ScanRequest` and expects a `ScanReport` response. Shared TypeScript contract types are in `types/scan.ts`.

The backend route is intentionally not implemented in this directory. Arena AI owns the backend implementation. Until that route is available and connected, a real scan will return an API error; the example report is clearly labelled and does not call the API or save sample data.

Reports are stored locally in the current browser, with a maximum of 20 saved reports.

## Report features

- Filter findings by severity by tapping the count cards.
- Mark findings as fixed. Progress is stored per report in this browser (`shipwatch.fixed.<reportId>`) and is cleared when the report is deleted. Marking a finding fixed does not re-scan the site.
- Copy all open fix prompts, download the report as Markdown, or print / save it as PDF (print styles hide navigation and buttons).

## Re-checks and comparison

- "Re-check" (home page list or report page) pre-fills the scan form via `/?url=<address>#check`. The visitor still confirms permission and submits.
- When an earlier saved report exists for the same site (hostname without `www`, plus path), the report page shows what is new, no longer found and still present. Findings are matched by severity and title because finding IDs are per scan, so this is best-effort.

## Scan request behaviour

- Requests to `/api/scan` time out after 90 seconds and can be cancelled by the visitor.
- `404`, `405` and `501` responses are shown as "scan service not available yet", so the frontend degrades clearly until the backend route exists.
- `429`, `408`/`504` and other `5xx` responses get specific, non-technical messages. An `error` string from the API is shown for `4xx` responses.
