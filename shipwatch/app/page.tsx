"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ScanForm } from "@/components/ScanForm";
import { getFixedFindings } from "@/lib/progress";
import { deleteAllReports, deleteReport, listReports } from "@/lib/storage";
import type { ScanReport, Severity } from "@/types/scan";

const badgeStyles: Record<Severity, string> = {
  high: "bg-red-100 text-red-800",
  medium: "bg-amber-100 text-amber-900",
  low: "bg-blue-100 text-blue-800",
  info: "bg-slate-100 text-slate-700",
};

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown date" : date.toLocaleString();
}

export default function HomePage() {
  const [reports, setReports] = useState<ScanReport[]>([]);
  const [fixedCounts, setFixedCounts] = useState<Record<string, number>>({});
  const [initialUrl, setInitialUrl] = useState("");

  function refresh() {
    const next = listReports();
    setReports(next);
    setFixedCounts(Object.fromEntries(next.map((report) => [report.id, getFixedFindings(report.id).length])));
  }

  useEffect(() => {
    refresh();
    const requested = new URLSearchParams(window.location.search).get("url");
    if (requested) setInitialUrl(requested.slice(0, 2048));
  }, []);

  function recheck(url: string) {
    setInitialUrl(url);
    document.getElementById("check")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function removeReport(id: string) {
    if (!window.confirm("Delete this report from this browser?")) return;
    deleteReport(id);
    refresh();
  }

  function removeAll() {
    if (!window.confirm("Delete all saved reports from this browser?")) return;
    deleteAllReports();
    refresh();
  }

  return (
    <main>
      <section className="hero-grid">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[1.05fr_.95fr] lg:py-24">
          <div>
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-brand/20 bg-white px-3 py-1.5 text-xs font-semibold text-brand">
              <span className="h-2 w-2 rounded-full bg-brand" />
              A clearer first check for your website
            </div>
            <h1 className="max-w-2xl text-4xl font-semibold leading-tight tracking-tight text-ink sm:text-5xl lg:text-[3.5rem]">
              Check if your AI-built site has basic problems, and get a prompt to fix each one.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-muted">
              ShipWatch checks a few visible website basics and explains what it finds in plain English. You stay in control of every change.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4 text-sm text-muted">
              <span className="inline-flex items-center gap-2"><span className="text-brand">✓</span> No site changes</span>
              <span className="inline-flex items-center gap-2"><span className="text-brand">✓</span> Clear evidence</span>
              <span className="inline-flex items-center gap-2"><span className="text-brand">✓</span> Copy-ready prompts</span>
            </div>
          </div>

          <div id="check" className="rounded-3xl border border-white bg-white p-6 shadow-soft sm:p-8">
            <div className="mb-6">
              <p className="text-sm font-semibold text-brand">START A CHECK</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink">Your website, at a glance.</h2>
              <p className="mt-2 text-sm leading-6 text-muted">Add your public website address to begin.</p>
            </div>
            <ScanForm initialUrl={initialUrl} />
            <p className="mt-4 text-center text-xs leading-5 text-muted">Only check websites you own or have permission to assess.</p>
          </div>
        </div>
      </section>

      <section aria-label="Works with" className="border-y border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 px-5 py-6 sm:flex-row sm:justify-between sm:px-8">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Prompts written for your builder</p>
          <ul className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm font-semibold text-ink">
            {["Lovable", "Bolt", "Replit", "v0", "Any AI builder"].map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold text-brand">GET TO KNOW THE REPORT</p>
            <h2 className="mt-2 text-2xl font-semibold text-ink">See what you’ll receive</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">A finding includes the evidence, why it matters, a practical next step and a prompt you can copy into your site builder.</p>
          </div>
          <Link href="/report/example" className="button-secondary whitespace-nowrap">See an example report <span aria-hidden="true">→</span></Link>
        </div>
        <div className="mt-7 grid gap-4 md:grid-cols-3">
          {[
            ["01", "Findings with evidence", "Understand what was detected and where it appeared."],
            ["02", "Prioritised severity", "See higher-priority items before smaller improvements."],
            ["03", "Prompts you can use", "Copy a focused prompt for your AI website builder."],
          ].map(([number, title, body]) => (
            <div key={number} className="rounded-2xl border border-slate-200 bg-white p-5">
              <span className="text-sm font-semibold text-brand">{number}</span>
              <h3 className="mt-3 font-semibold text-ink">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="faq-title" className="mx-auto max-w-6xl px-5 pb-12 sm:px-8">
        <p className="text-sm font-semibold text-brand">QUESTIONS</p>
        <h2 id="faq-title" className="mt-2 text-2xl font-semibold text-ink">Before you check</h2>
        <div className="mt-6 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
          {[
            [
              "What does ShipWatch check?",
              "A small set of visible website basics on public pages, such as page titles, descriptions and image alternative text. Each report lists exactly what was found and what was not tested.",
            ],
            [
              "Will a check change my website?",
              "No. ShipWatch only reads public pages. You decide whether to use any fix prompt in your site builder.",
            ],
            [
              "Where are my reports kept?",
              "In this browser only, up to 20 reports. Clearing your browser data, or using another device, means they will not be available. You can download any report as a Markdown file.",
            ],
            [
              "Does it test security, forms, login or payments?",
              "No. These need deeper testing than a basic page check. A report with no findings does not mean a site is error-free.",
            ],
            [
              "Can I check any website?",
              "Only check websites you own or have permission to assess. Private, local and internal addresses are not supported.",
            ],
          ].map(([question, answer]) => (
            <details key={question} className="group p-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink">
                {question}
                <span aria-hidden="true" className="text-xl leading-none text-brand transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-sm leading-6 text-muted">{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <p className="mx-auto -mt-6 max-w-6xl px-5 pb-12 text-sm text-muted sm:px-8">
        More detail: <Link href="/how-it-works" className="font-semibold text-brand underline underline-offset-4">how a check works</Link> and <Link href="/checks" className="font-semibold text-brand underline underline-offset-4">what is and is not checked</Link>.
      </p>

      <section className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold text-ink">Your saved reports</h2>
              <p className="mt-1 text-sm text-muted">Reports are stored in this browser only. Up to 20 are kept.</p>
            </div>
            {reports.length > 0 && <button type="button" onClick={removeAll} className="text-sm font-semibold text-red-700 underline underline-offset-4">Delete all</button>}
          </div>

          {reports.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center">
              <p className="font-medium text-ink">No saved reports yet</p>
              <p className="mt-1 text-sm text-muted">Your completed checks will appear here.</p>
            </div>
          ) : (
            <ul className="mt-6 divide-y divide-slate-200 rounded-2xl border border-slate-200">
              {reports.map((report) => {
                const fixed = Math.min(fixedCounts[report.id] ?? 0, report.findings.length);
                const counts = (["high", "medium", "low", "info"] as Severity[])
                  .map((severity) => ({ severity, count: report.findings.filter((finding) => finding.severity === severity).length }))
                  .filter(({ count }) => count > 0);
                return (
                  <li key={report.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">{report.url}</p>
                      <p className="mt-1 text-xs text-muted">
                        {formatDate(report.createdAt)} · {report.findings.length} finding(s)
                        {report.findings.length > 0 && ` · ${fixed} marked fixed`}
                      </p>
                      {counts.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {counts.map(({ severity, count }) => (
                            <span key={severity} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${badgeStyles[severity]}`}>
                              {count} {severity}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2">
                      <Link href={`/report/${encodeURIComponent(report.id)}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4">Open report</Link>
                      <button type="button" onClick={() => recheck(report.url)} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4">Re-check</button>
                      <button type="button" onClick={() => removeReport(report.id)} className="inline-flex min-h-11 items-center text-sm text-red-700 underline underline-offset-4">Delete</button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-8 text-center text-xs text-muted">Version 1. Basic checks only.</p>
        </div>
      </section>
    </main>
  );
}
