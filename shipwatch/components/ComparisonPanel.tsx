import Link from "next/link";
import type { ReportComparison } from "@/lib/compare";

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "an earlier date" : date.toLocaleString();
}

export function ComparisonPanel({ comparison }: { comparison: ReportComparison }) {
  const { previous, newFindings, resolvedFindings, unchangedCount } = comparison;
  const noChange = newFindings.length === 0 && resolvedFindings.length === 0;

  return (
    <section aria-labelledby="comparison-title" className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <h2 id="comparison-title" className="font-semibold text-ink">Compared with your previous check</h2>
        <Link href={`/report/${encodeURIComponent(previous.id)}`} className="no-print text-sm font-semibold text-brand underline underline-offset-4">
          Open previous report
        </Link>
      </div>
      <p className="mt-1 text-xs text-muted">Previous check: {formatDate(previous.createdAt)}</p>

      <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
        <div className="rounded-xl bg-emerald-50 p-3">
          <dt className="text-xs font-semibold text-emerald-800">No longer found</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums text-emerald-800">{resolvedFindings.length}</dd>
        </div>
        <div className="rounded-xl bg-red-50 p-3">
          <dt className="text-xs font-semibold text-red-800">New</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums text-red-800">{newFindings.length}</dd>
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <dt className="text-xs font-semibold text-slate-700">Still present</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-700">{unchangedCount}</dd>
        </div>
      </dl>

      {noChange ? (
        <p className="mt-4 text-sm text-muted">The same findings were returned as last time.</p>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {resolvedFindings.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-ink">No longer found</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-muted">
                {resolvedFindings.map((finding) => <li key={finding.id}>{finding.title}</li>)}
              </ul>
            </div>
          )}
          {newFindings.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-ink">New this time</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-muted">
                {newFindings.map((finding) => <li key={finding.id}>{finding.title}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
      <p className="mt-4 border-t border-slate-200 pt-3 text-xs leading-5 text-muted">
        Findings are matched by title and severity. A finding that is no longer found may have been fixed, or the page may not have been checked this time.
      </p>
    </section>
  );
}
