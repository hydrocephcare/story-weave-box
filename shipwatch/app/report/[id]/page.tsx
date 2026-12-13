"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CopyButton } from "@/components/CopyButton";
import { FindingCard } from "@/components/FindingCard";
import { LimitationsBanner } from "@/components/LimitationsBanner";
import { exampleReport } from "@/lib/exampleReport";
import { deleteReport, getReport } from "@/lib/storage";
import type { ScanReport, Severity } from "@/types/scan";

const severityOrder: Record<Severity, number> = { high: 0, medium: 1, low: 2, info: 3 };

export default function ReportPage() {
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params.id);
  const isExample = id === "example";
  const [report, setReport] = useState<ScanReport | null>(isExample ? exampleReport : null);
  const [loaded, setLoaded] = useState(isExample);

  useEffect(() => {
    if (isExample) {
      setReport(exampleReport);
      setLoaded(true);
      return;
    }
    setReport(getReport(id));
    setLoaded(true);
  }, [id, isExample]);

  const findings = useMemo(
    () => [...(report?.findings ?? [])].sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]),
    [report],
  );

  if (!loaded) {
    return <main className="mx-auto max-w-4xl px-5 py-16 text-sm text-muted">Loading report…</main>;
  }

  if (!report) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-20 text-center">
        <p className="text-sm font-semibold text-brand">SHIPWATCH REPORT</p>
        <h1 className="mt-3 text-3xl font-semibold text-ink">Report not found</h1>
        <p className="mt-3 text-muted">This report may have been deleted or saved in a different browser.</p>
        <Link href="/" className="button-primary mt-7 inline-flex">Check another site</Link>
      </main>
    );
  }

  const counts = (["high", "medium", "low", "info"] as Severity[]).map((severity) => ({
    severity,
    count: report.findings.filter((finding) => finding.severity === severity).length,
  }));
  const allPrompts = findings.map((finding, index) => `${index + 1}. ${finding.title}\n${finding.fixPrompt}`).join("\n\n");

  function handleDelete() {
    if (isExample) return;
    deleteReport(report!.id);
    window.location.href = "/";
  }

  return (
    <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
      {isExample && <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">EXAMPLE DATA — this is illustrative and was not produced by a live scan.</div>}
      <Link href="/" className="text-sm font-semibold text-brand underline underline-offset-4">← Back to ShipWatch</Link>
      <div className="mt-6 flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-brand">SCAN REPORT</p>
          <h1 className="mt-2 break-all text-3xl font-semibold tracking-tight text-ink">{report.url}</h1>
          <p className="mt-3 text-sm leading-6 text-muted">Final URL: <span className="break-all">{report.finalUrl}</span></p>
          <p className="mt-1 text-sm text-muted">Checked {new Date(report.createdAt).toLocaleString()} · {report.pagesChecked} page(s) checked</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={allPrompts || "No fix prompts were generated for this report."} label="Copy all fix prompts" />
          {!isExample && <button type="button" onClick={handleDelete} className="button-danger">Delete this report</button>}
        </div>
      </div>

      <section aria-label="Finding counts" className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {counts.map(({ severity, count }) => (
          <div key={severity} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{severity}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums text-ink">{count}</p>
          </div>
        ))}
      </section>

      <section className="mt-10">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold text-ink">Findings</h2>
            <p className="mt-1 text-sm text-muted">{findings.length} item(s), ordered by severity.</p>
          </div>
        </div>
        {findings.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <h3 className="font-semibold text-ink">No findings returned</h3>
            <p className="mt-2 text-sm text-muted">This does not mean the site is error-free. Review the limitations below.</p>
          </div>
        ) : (
          <div className="space-y-4">{findings.map((finding) => <FindingCard key={finding.id} finding={finding} />)}</div>
        )}
      </section>

      <div className="mt-8"><LimitationsBanner report={report} /></div>
      <div className="mt-8 border-t border-slate-200 pt-6">
        <Link href="/" className="button-primary inline-flex">Check another site</Link>
      </div>
    </main>
  );
}
