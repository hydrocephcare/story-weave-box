import type { ScanReport } from "@/types/scan";

export function LimitationsBanner({ report }: { report: ScanReport }) {
  return (
    <section aria-labelledby="limitations-title" className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
      <h2 id="limitations-title" className="font-semibold text-ink">What this check did NOT test</h2>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-6 text-muted">
        {report.limitations.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
      </ul>
      <p className="mt-4 border-t border-slate-200 pt-4 text-sm leading-6 text-muted">
        ShipWatch does not test forms, login, checkout, databases or security. It does not change your site.
      </p>
    </section>
  );
}
