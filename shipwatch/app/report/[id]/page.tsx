"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ComparisonPanel } from "@/components/ComparisonPanel";
import { CopyButton } from "@/components/CopyButton";
import { FindingCard } from "@/components/FindingCard";
import { LimitationsBanner } from "@/components/LimitationsBanner";
import { compareReports, findPreviousReport } from "@/lib/compare";
import { exampleReport } from "@/lib/exampleReport";
import { getFixedFindings, setFixedFindings } from "@/lib/progress";
import { downloadTextFile, reportFileName, reportToMarkdown, sortFindings } from "@/lib/reportExport";
import { deleteReport, getReport, listReports } from "@/lib/storage";
import type { ReportComparison } from "@/lib/compare";
import type { ScanReport, Severity } from "@/types/scan";

const severities: Severity[] = ["high", "medium", "low", "info"];
type Filter = Severity | "all";

const severityAccent: Record<Severity, string> = {
  high: "text-red-700",
  medium: "text-amber-700",
  low: "text-blue-700",
  info: "text-slate-600",
};

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown date" : date.toLocaleString();
}

export default function ReportPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const isExample = id === "example";
  const [report, setReport] = useState<ScanReport | null>(isExample ? exampleReport : null);
  const [loaded, setLoaded] = useState(isExample);
  const [filter, setFilter] = useState<Filter>("all");
  const [hideFixed, setHideFixed] = useState(false);
  const [fixedIds, setFixedIds] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [comparison, setComparison] = useState<ReportComparison | null>(null);

  useEffect(() => {
    const next = isExample ? exampleReport : getReport(id);
    setReport(next);
    setFixedIds(next && !isExample ? getFixedFindings(next.id) : []);
    setFilter("all");
    if (next && !isExample) {
      const previous = findPreviousReport(next, listReports());
      setComparison(previous ? compareReports(next, previous) : null);
    } else {
      setComparison(null);
    }
    setLoaded(true);
  }, [id, isExample]);

  useEffect(() => {
    if (!report) return;
    let host = report.url;
    try {
      host = new URL(report.url).hostname;
    } catch {
      // Use the stored address as-is.
    }
    document.title = `${isExample ? "Example report" : `Report for ${host}`} · ShipWatch`;
  }, [report, isExample]);

  const findings = useMemo(() => (report ? sortFindings(report) : []), [report]);

  const visibleFindings = useMemo(
    () =>
      findings.filter(
        (finding) => (filter === "all" || finding.severity === filter) && !(hideFixed && fixedIds.includes(finding.id)),
      ),
    [findings, filter, hideFixed, fixedIds],
  );

  if (!loaded) {
    return <main className="mx-auto max-w-4xl px-5 py-16 text-sm text-muted" role="status">Loading report…</main>;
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

  const currentReport = report;
  const counts = severities.map((severity) => ({
    severity,
    count: currentReport.findings.filter((finding) => finding.severity === severity).length,
  }));
  const fixedCount = findings.filter((finding) => fixedIds.includes(finding.id)).length;
  const progress = findings.length ? Math.round((fixedCount / findings.length) * 100) : 0;
  const openFindings = findings.filter((finding) => !fixedIds.includes(finding.id));
  const allPrompts = openFindings.map((finding, index) => `${index + 1}. ${finding.title}\n${finding.fixPrompt}`).join("\n\n");

  function toggleFixed(findingId: string, fixed: boolean) {
    const next = fixed ? [...fixedIds, findingId] : fixedIds.filter((item) => item !== findingId);
    setFixedIds(next);
    if (!isExample && !setFixedFindings(currentReport.id, next)) {
      setNotice("Your progress could not be saved in this browser. It will reset when you leave the page.");
    }
  }

  function handleDownload() {
    const ok = downloadTextFile(reportFileName(currentReport), reportToMarkdown(currentReport, { isExample }));
    setNotice(ok ? "" : "The report could not be downloaded in this browser.");
  }

  function handleDelete() {
    if (isExample) return;
    if (!window.confirm("Delete this report from this browser?")) return;
    deleteReport(currentReport.id);
    window.location.href = "/";
  }

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-14">
      {isExample && <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">EXAMPLE DATA — this is illustrative and was not produced by a live scan.</div>}
      <Link href="/" className="no-print text-sm font-semibold text-brand underline underline-offset-4">← Back to ShipWatch</Link>

      <div className="mt-6 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-brand">SCAN REPORT</p>
          <h1 className="mt-2 break-all text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{report.url}</h1>
          {report.finalUrl && report.finalUrl !== report.url && (
            <p className="mt-3 text-sm leading-6 text-muted">Redirected to <span className="break-all">{report.finalUrl}</span></p>
          )}
          <p className="mt-1 text-sm text-muted">Checked {formatDate(report.createdAt)} · {report.pagesChecked} page(s) checked</p>
        </div>
        <div className="no-print grid grid-cols-2 gap-2 sm:flex sm:flex-wrap lg:justify-end">
          <div className="col-span-2 sm:col-auto">
            <CopyButton
              text={allPrompts || "No open fix prompts for this report."}
              label={fixedCount > 0 ? "Copy open fix prompts" : "Copy all fix prompts"}
              className="button-primary w-full sm:w-auto"
            />
          </div>
          {!isExample && (
            <Link href={`/?url=${encodeURIComponent(report.url)}#check`} className="button-secondary col-span-2 sm:col-auto">Re-check this site</Link>
          )}
          <button type="button" onClick={handleDownload} className="button-secondary">Download .md</button>
          <button type="button" onClick={() => window.print()} className="button-secondary">Print / PDF</button>
          {!isExample && <button type="button" onClick={handleDelete} className="button-danger col-span-2 sm:col-auto">Delete report</button>}
        </div>
      </div>

      {notice && <p role="alert" className="no-print mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{notice}</p>}

      <section aria-label="Filter findings by severity" className="no-print mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {counts.map(({ severity, count }) => {
          const active = filter === severity;
          return (
            <button
              key={severity}
              type="button"
              aria-pressed={active}
              disabled={count === 0}
              onClick={() => setFilter(active ? "all" : severity)}
              className={`rounded-2xl border p-4 text-left transition-colors disabled:cursor-default disabled:opacity-60 ${active ? "border-brand bg-emerald-50 ring-2 ring-brand/20" : "border-slate-200 bg-white hover:border-brand/40"}`}
            >
              <span className="block text-xs font-semibold uppercase tracking-wide text-muted">{severity}</span>
              <span className={`mt-1 block text-3xl font-semibold tabular-nums ${count ? severityAccent[severity] : "text-ink"}`}>{count}</span>
            </button>
          );
        })}
      </section>

      {findings.length > 0 && (
        <section aria-label="Fix progress" className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="font-semibold text-ink">{fixedCount} of {findings.length} marked fixed</span>
            <span className="tabular-nums text-muted">{progress}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="Findings marked fixed">
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted">
            {isExample ? "Progress on the example report is not saved." : "Progress is saved in this browser only. Run a new check to confirm a fix."}
          </p>
        </section>
      )}

      {comparison && <ComparisonPanel comparison={comparison} />}

      <section className="mt-10">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold text-ink">Findings</h2>
            <p className="mt-1 text-sm text-muted" aria-live="polite">
              {filter === "all" ? `${visibleFindings.length} of ${findings.length} shown, ordered by severity.` : `Showing ${visibleFindings.length} ${filter} finding(s).`}
            </p>
          </div>
          {findings.length > 0 && (
            <div className="no-print flex flex-wrap items-center gap-4 text-sm">
              {filter !== "all" && (
                <button type="button" onClick={() => setFilter("all")} className="font-semibold text-brand underline underline-offset-4">Show all severities</button>
              )}
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-ink">
                <input type="checkbox" checked={hideFixed} onChange={(event) => setHideFixed(event.target.checked)} className="h-4 w-4 accent-brand" />
                Hide fixed
              </label>
            </div>
          )}
        </div>
        {findings.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <h3 className="font-semibold text-ink">No findings returned</h3>
            <p className="mt-2 text-sm text-muted">This does not mean the site is error-free. Review the limitations below.</p>
          </div>
        ) : visibleFindings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
            <h3 className="font-semibold text-ink">Nothing to show with these filters</h3>
            <button type="button" onClick={() => { setFilter("all"); setHideFixed(false); }} className="button-secondary mt-4">Clear filters</button>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleFindings.map((finding) => (
              <FindingCard
                key={finding.id}
                finding={finding}
                index={findings.indexOf(finding)}
                fixed={fixedIds.includes(finding.id)}
                onToggleFixed={toggleFixed}
              />
            ))}
          </div>
        )}
      </section>

      <div className="mt-8"><LimitationsBanner report={report} /></div>
      <div className="no-print mt-8 border-t border-slate-200 pt-6">
        <Link href="/" className="button-primary inline-flex w-full sm:w-auto">Check another site</Link>
      </div>
    </main>
  );
}
