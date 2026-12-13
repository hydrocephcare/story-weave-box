"use client";

import type { ScanFinding, Severity } from "@/types/scan";
import { CopyButton } from "@/components/CopyButton";

const severityStyles: Record<Severity, string> = {
  high: "bg-red-100 text-red-800",
  medium: "bg-amber-100 text-amber-900",
  low: "bg-blue-100 text-blue-800",
  info: "bg-slate-100 text-slate-700",
};

type FindingCardProps = {
  finding: ScanFinding;
  index?: number;
  fixed?: boolean;
  onToggleFixed?: (id: string, fixed: boolean) => void;
};

export function FindingCard({ finding, index, fixed = false, onToggleFixed }: FindingCardProps) {
  const checkboxId = `fixed-${finding.id}`;
  return (
    <article
      className={`rounded-2xl border bg-white p-5 shadow-sm transition-colors sm:p-6 ${fixed ? "border-emerald-200 bg-emerald-50/40" : "border-slate-200"}`}
      aria-labelledby={`title-${finding.id}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${severityStyles[finding.severity] || severityStyles.info}`}>
            {finding.severity}
          </span>
          {fixed && <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">Marked fixed</span>}
        </div>
        {typeof index === "number" && <span className="text-xs text-muted">Finding {index + 1}</span>}
      </div>
      <h3 id={`title-${finding.id}`} className={`mt-3 text-lg font-semibold text-ink ${fixed ? "line-through decoration-emerald-600/50" : ""}`}>
        {finding.title}
      </h3>

      <details className="group mt-4" open={!fixed}>
        <summary className="no-print cursor-pointer select-none text-sm font-semibold text-brand underline underline-offset-4">
          <span className="group-open:hidden">Show details</span>
          <span className="hidden group-open:inline">Hide details</span>
        </summary>

        <div className="mt-4">
          <h4 className="text-sm font-semibold text-ink">Evidence</h4>
          <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-slate-950 p-4 font-mono text-xs leading-6 text-slate-100">{finding.evidence}</pre>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <h4 className="text-sm font-semibold text-ink">Why it matters</h4>
            <p className="mt-1 text-sm leading-6 text-muted">{finding.whyItMatters}</p>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-ink">Next step</h4>
            <p className="mt-1 text-sm leading-6 text-muted">{finding.nextStep}</p>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-brand/20 bg-emerald-50/60 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h4 className="text-sm font-semibold text-ink">Prompt to fix this</h4>
            <CopyButton text={finding.fixPrompt} label="Copy fix prompt" className="button-secondary no-print w-full sm:w-auto" />
          </div>
          <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-ink">{finding.fixPrompt}</p>
        </div>
      </details>

      {onToggleFixed && (
        <label htmlFor={checkboxId} className="no-print mt-5 flex min-h-11 cursor-pointer items-center gap-3 border-t border-slate-200 pt-4 text-sm font-medium text-ink">
          <input
            id={checkboxId}
            type="checkbox"
            checked={fixed}
            onChange={(event) => onToggleFixed(finding.id, event.target.checked)}
            className="h-5 w-5 accent-brand"
          />
          I’ve fixed this
        </label>
      )}
    </article>
  );
}
