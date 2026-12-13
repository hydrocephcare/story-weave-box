"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ApiError, Platform, ScanRequest } from "@/types/scan";
import { isScanReport } from "@/types/scan";
import { saveReport } from "@/lib/storage";

const platforms: Platform[] = ["Lovable", "Bolt", "Replit", "v0", "Other"];
const SCAN_TIMEOUT_MS = 90_000;

function messageForStatus(status: number, apiMessage: string | null): string {
  if (status === 404 || status === 405 || status === 501) {
    return "The scan service is not available yet. Please try again later, or view the example report to see what a report looks like.";
  }
  if (status === 429) return apiMessage || "Too many checks in a short time. Please wait a minute and try again.";
  if (status === 408 || status === 504) return "The check took too long to finish. The site may be slow or unreachable. Please try again.";
  if (status >= 500) return "The scan service had a problem. Please try again in a few minutes.";
  return apiMessage || "The scan could not be completed. Please check the address and try again.";
}

function normaliseUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function ScanForm({ initialUrl = "" }: { initialUrl?: string }) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [platform, setPlatform] = useState<Platform>("Lovable");
  const [permission, setPermission] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!initialUrl) return;
    setUrl(initialUrl);
    inputRef.current?.focus();
  }, [initialUrl]);

  useEffect(() => {
    if (!loading) return;
    setElapsed(0);
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [loading]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  function cancelScan() {
    controllerRef.current?.abort("cancelled");
  }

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
    const controller = new AbortController();
    controllerRef.current = controller;
    const timeout = window.setTimeout(() => controller.abort("timeout"), SCAN_TIMEOUT_MS);
    try {
      const request: ScanRequest = { url: parsed.toString(), platform };
      let response: Response;
      try {
        response = await fetch("/api/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(request),
          signal: controller.signal,
        });
      } catch {
        if (controller.signal.aborted) {
          throw new Error(
            controller.signal.reason === "cancelled"
              ? "Check cancelled."
              : "The check took too long to finish. The site may be slow or unreachable. Please try again.",
          );
        }
        throw new Error("Could not reach the scan service. Check your internet connection and try again.");
      }
      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const apiError = payload as ApiError | null;
        const apiMessage = apiError && typeof apiError.error === "string" ? apiError.error : null;
        throw new Error(messageForStatus(response.status, apiMessage));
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
      window.clearTimeout(timeout);
      controllerRef.current = null;
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div>
        <label htmlFor="site-url" className="field-label">Website address</label>
        <input
          id="site-url"
          ref={inputRef}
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
      {loading && (
        <div className="flex flex-col items-center gap-2 text-center text-sm text-muted">
          <p role="status" aria-live="polite">
            {elapsed < 10 ? "Opening your site…" : elapsed < 25 ? "Reading pages and checking the basics…" : "Still working. Slower sites can take up to a minute…"}
            <span className="ml-1 tabular-nums">({elapsed}s)</span>
          </p>
          <button type="button" onClick={cancelScan} className="font-semibold text-brand underline underline-offset-4">Cancel</button>
        </div>
      )}
    </form>
  );
}
