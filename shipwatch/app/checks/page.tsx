import type { Metadata } from "next";
import { CallToAction } from "@/components/CallToAction";
import { PageIntro } from "@/components/PageIntro";

export const metadata: Metadata = {
  title: "What we check",
  description: "The visible website basics ShipWatch looks at in Version 1, and the areas it does not test.",
};

const checked = [
  ["Page titles", "Whether important pages have a clear, unique title for visitors, browser tabs and search results."],
  ["Page descriptions", "Whether pages have a meta description that summarises what the page offers."],
  ["Image alternative text", "Whether images have alternative text so people using screen readers understand them."],
  ["Other visible basics", "A small number of further checks on public page content. Each report lists exactly what was checked and found."],
];

const notChecked = [
  "Security vulnerabilities or penetration testing",
  "Sign-in, accounts and password flows",
  "Forms, checkout and payments",
  "Pages behind a login or paywall",
  "Full accessibility conformance (such as WCAG certification)",
  "Speed, uptime or server configuration in depth",
];

export default function ChecksPage() {
  return (
    <main>
      <PageIntro eyebrow="What we check" title="A small set of basics, explained clearly">
        <p>Version 1 focuses on a few visible basics on public pages. It is a helpful first check, not a complete review of your site.</p>
      </PageIntro>

      <section className="mx-auto grid max-w-6xl gap-8 px-5 py-14 sm:px-8 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <h2 className="text-2xl font-semibold text-ink">Looked at in a check</h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {checked.map(([title, body]) => (
              <li key={title} className="rounded-2xl border border-slate-200 bg-white p-5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand/10 text-brand" aria-hidden="true">✓</span>
                <h3 className="mt-3 font-semibold text-ink">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{body}</p>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-2xl font-semibold text-ink">Not tested</h2>
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
            <ul className="space-y-3">
              {notChecked.map((item) => (
                <li key={item} className="flex gap-3 text-sm leading-6 text-muted">
                  <span className="mt-0.5 text-slate-400" aria-hidden="true">—</span>
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-5 border-t border-slate-100 pt-4 text-xs leading-5 text-muted">These areas need deeper, specialist testing. If your site handles payments or personal data, have it reviewed properly.</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-14 sm:px-8">
        <h2 className="text-2xl font-semibold text-ink">How findings are rated</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["High", "bg-red-100 text-red-800", "Likely to affect many visitors or how your site appears. Fix first."],
            ["Medium", "bg-amber-100 text-amber-900", "Worth fixing soon. Usually affects some pages or visitors."],
            ["Low", "bg-blue-100 text-blue-800", "A smaller improvement that adds polish."],
            ["Info", "bg-slate-100 text-slate-700", "Useful context. No change may be needed."],
          ].map(([label, style, body]) => (
            <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5">
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold uppercase tracking-wide ${style}`}>{label}</span>
              <p className="mt-3 text-sm leading-6 text-muted">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <CallToAction />
    </main>
  );
}
