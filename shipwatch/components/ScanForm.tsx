"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import type { ApiError, Platform, ScanRequest } from "@/types/scan";
import { isScanReport } from "@/types/scan";
import { saveReport } from "@/lib/storage";

const platforms: Platform[] = ["Lovable", "Bolt", "Replit", "v0", "Other"];

function normaliseUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function ScanForm() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [platform, setPlatform] = useState<Platform>("Lovable");
  const [permission, setPermission] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError("");
    const candidate = normaliseUrl(url);

    let parsed: URL;
    try {
      parsed = new URL(candidate);
      if (
        !["http:", "https:"].includes(parsed.protocol) ||
        !parsed.hostname ||
        parsed.username ||
        parsed.password
      ) {
        throw new Error("Unsupported website address");
      }
    } catch {
      setError("Enter a valid public website address, such as https://your-site.com.");
      return;
    }

    if (!permission) {
      setError("Please confirm that you own this site or have permission to check it.");
      return;
    }

    setLoading(true);
    try {
      const request: ScanRequest = { url: parsed.toString(), platform };
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const apiError = payload as ApiError | null;
        throw new Error(
          apiError && typeof apiError.error === "string"
            ? apiError.error
            : "The scan could not be completed. Please try again.",
        );
      }

      if (!isScanReport(payload)) {
        throw new Error("The scan service returned an incomplete or invalid report. Please try again later.");
      }

      if (!saveReport(payload)) {
        throw new Error("The report was received, but this browser could not save it. Check your browser storage settings and try again.");
      }

      router.push(`/report/${encodeURIComponent(payload.id)}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div>
        <label htmlFor="site-url" className="field-label">Website address</label>
        <input
          id="site-url"
          type="text"
          inputMode="url"
          autoComplete="url"
          placeholder="https://your-site.com"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          aria-describedby="url-help"
          aria-invalid={Boolean(error)}
          className="field-input"
          disabled={loading}
        />
        <p id="url-help" className="mt-2 text-sm text-muted">Enter the public URL of the site you want to check.</p>
      </div>

      <div>
        <label htmlFor="platform" className="field-label">How was this site built?</label>
        <select id="platform" value={platform} onChange={(event) => setPlatform(event.target.value as Platform)} className="field-input" disabled={loading}>
          {platforms.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </div>

      <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-ink">
        <input
          type="checkbox"
          checked={permission}
          onChange={(event) => setPermission(event.target.checked)}
          disabled={loading}
          className="mt-1 h-4 w-4 accent-brand"
        />
        <span>I own this site or have permission to check it.</span>
      </label>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <button type="submit" disabled={loading} className="button-primary w-full disabled:cursor-not-allowed disabled:opacity-60">
        {loading ? "Checking your site…" : "Check my site"}
      </button>
      {loading && <p role="status" aria-live="polite" className="text-center text-sm text-muted">Checking your site. This can take up to 30 seconds.</p>}
    </form>
  );
}
