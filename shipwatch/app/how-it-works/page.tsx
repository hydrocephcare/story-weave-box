import type { Metadata } from "next";
import Link from "next/link";
import { CallToAction } from "@/components/CallToAction";
import { PageIntro } from "@/components/PageIntro";

export const metadata: Metadata = {
  title: "How it works",
  description: "How a ShipWatch check works, from entering your website address to copying a fix prompt into your site builder.",
};

const steps = [
  {
    title: "Enter your website address",
    body: "Add the public address of a site you own or have permission to check, and choose the builder you used. Private, local and internal addresses are not supported.",
  },
  {
    title: "ShipWatch reads your public pages",
    body: "The check looks at a small number of public pages, the same way a visitor's browser would. It does not sign in, submit forms or change anything on your site.",
  },
  {
    title: "Read findings in plain English",
    body: "Each finding shows its severity, the evidence that was found, why it matters and a practical next step. Higher-priority findings come first.",
  },
  {
    title: "Copy a prompt into your builder",
    body: "Every finding includes a focused prompt you can paste into Lovable, Bolt, Replit, v0 or another AI builder. You review and approve every change yourself.",
  },
  {
    title: "Track progress and re-check",
    body: "Mark findings as fixed as you go, then run a new check. ShipWatch compares it with your last report for the same site, so you can see what changed.",
  },
];

export default function HowItWorksPage() {
  return (
    <main>
      <PageIntro eyebrow="How it works" title="From website address to clear next steps">
        <p>ShipWatch gives you a first, plain-English look at visible basics on your site, with a prompt for each fix. Here is what happens during a check.</p>
      </PageIntro>

      <section className="mx-auto max-w-4xl px-5 py-14 sm:px-8">
        <ol className="relative space-y-5">
          {steps.map((step, index) => (
            <li key={step.title} className="flex gap-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white" aria-hidden="true">{index + 1}</span>
              <div>
                <h2 className="text-lg font-semibold text-ink">{step.title}</h2>
                <p className="mt-2 text-sm leading-6 text-muted">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-4xl px-5 pb-14 sm:px-8">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="font-semibold text-ink">Where your reports are kept</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Reports are saved in this browser only, up to 20 at a time. There is no account. Download a report as Markdown or save it as a PDF to keep a copy.
              {" "}<Link href="/privacy" className="font-semibold text-brand underline underline-offset-4">Read more about privacy</Link>.
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
            <h2 className="font-semibold text-ink">What a check is not</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              A ShipWatch check is not a security audit, penetration test or accessibility certification. A report with no findings does not mean a site is free of problems.
              {" "}<Link href="/checks" className="font-semibold text-brand underline underline-offset-4">See what is and is not checked</Link>.
            </p>
          </div>
        </div>
      </section>

      <CallToAction />
    </main>
  );
}
