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

## Backend contract

The frontend sends only `POST /api/scan` with a JSON `ScanRequest` and expects a `ScanReport` response. Shared TypeScript contract types are in `types/scan.ts`.

The backend route is intentionally not implemented in this directory. Arena AI owns the backend implementation. Until that route is available and connected, a real scan will return an API error; the example report is clearly labelled and does not call the API or save sample data.

Reports are stored locally in the current browser, with a maximum of 20 saved reports.
