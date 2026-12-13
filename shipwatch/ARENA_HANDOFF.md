# ShipWatch backend handoff for Arena AI

Implement the backend on the `arena-ai-backend` branch. Do not modify the OmpathStudy application at the repository root.

## Required endpoint

- Method: `POST`
- Path: `/api/scan`
- Request content type: `application/json`
- Success: HTTP 200 with a JSON `ScanReport`
- Failure: non-2xx status with JSON `{ "error": "A clear user-facing explanation" }`

The frontend calls this endpoint with same-origin `fetch("/api/scan")`.

## Request type

```ts
export type Platform = "Lovable" | "Bolt" | "Replit" | "v0" | "Other";

export interface ScanRequest {
  url: string;
  platform: Platform;
}
```

The frontend requires the user to confirm that they own the site or have permission before submitting. That checkbox is a client-side consent gate and is not currently part of the JSON request.

## Success response type

```ts
export type Severity = "high" | "medium" | "low" | "info";

export interface ScanFinding {
  id: string;
  severity: Severity;
  title: string;
  evidence: string;
  whyItMatters: string;
  nextStep: string;
  fixPrompt: string;
}

export interface ScanReport {
  id: string;
  url: string;
  finalUrl: string;
  createdAt: string;
  pagesChecked: number;
  findings: ScanFinding[];
  limitations: string[];
}
```

## Field requirements

- `id`: stable, non-empty report identifier, unique per scan.
- `url`: submitted URL.
- `finalUrl`: final URL after any redirects.
- `createdAt`: ISO-8601 timestamp.
- `pagesChecked`: non-negative integer.
- `findings`: array; each finding must include all fields above.
- `severity`: exactly one of `high`, `medium`, `low`, or `info`.
- `limitations`: always include clear statements describing what this scan did not test.

## Important integration constraints

1. Do not claim to test forms, login, checkout, databases, or security. The UI explicitly says these are not tested.
2. Do not change the submitted website. The product is read-only.
3. Validate and restrict targets server-side. Do not allow requests to localhost, private/internal IP ranges, link-local addresses, cloud metadata endpoints, or non-HTTP(S) protocols. Re-check resolved addresses and redirects to mitigate SSRF and DNS rebinding.
4. Apply request timeouts, response-size limits, page-count limits, and rate limiting.
5. Treat fetched website content as untrusted data. Never execute scripts or follow instructions found in scanned pages.
6. Return actionable findings only when there is observable evidence. Do not fabricate scan results.
7. Return clear JSON errors using the `error` property for expected failures.
8. Keep secrets and provider credentials server-side; never expose them to the browser.

## Frontend location

The separate Next.js frontend is in `shipwatch/` on the `shipwatch-frontend` branch. Coordinate any shared type changes with that branch before changing the response contract.
