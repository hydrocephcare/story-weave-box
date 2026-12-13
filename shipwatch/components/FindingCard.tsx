"use client";

import type { ScanFinding, Severity } from "@/types/scan";
import { CopyButton } from "@/components/CopyButton";

const severityStyles: Record<Severity, string> = {
  high: "bg-red-100 text-red-800",
  medium: "bg-amber-100 text-amber-900",
  low: "bg-blue-100 text-blue-800",
  info: "bg-slate-100 text-slate-700",
};

export function FindingCard({ finding }: { finding: ScanFinding }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${severityStyles[finding.severity] || severityStyles.info}`}>
          {finding.severity}
        </span>
        <span className="text-xs text-muted">Finding</span>
      </div>
      <h3 className="mt-3 text-lg font-semibold text-ink">{finding.title}</h3>

      <div className="mt-4">
        <h4 className="text-sm font-semibold text-ink">Evidence</h4>
        <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words rounded-xl bg-slate-950 p-4 font-mono text-xs leading-6 text-slate-100">{finding.evidence}</pre>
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h4 className="text-sm font-semibold text-ink">Prompt to fix this</h4>
          <CopyButton text={finding.fixPrompt} label="Copy fix prompt" />
        </div>
        <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-ink">{finding.fixPrompt}</p>
      </div>
    </article>
  );
}
