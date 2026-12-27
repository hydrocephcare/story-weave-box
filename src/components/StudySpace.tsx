import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import PageBand from "@/components/PageBand";

const PLACES = [
  { to: "/dashboard", label: "Overview" },
  { to: "/revise", label: "Due today" },
  { to: "/smart-practice", label: "Practice" },
  { to: "/mistakes", label: "Mistakes" },
  { to: "/performance", label: "Scores" },
  { to: "/my-week", label: "Weekly test" },
  { to: "/revision-planner", label: "Exam plan" },
];

/** A student's own pages (what is due, practice, mistakes, scores, plan) as one place: the same band and the same links on each. */
export default function StudySpace({ here, title, lead, aside, children }: { here: string; title: string; lead?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <main className="min-h-dvh">
      <Helmet><title>{`${title} | OmpathStudy`}</title><meta name="robots" content="noindex" /></Helmet>
      <PageBand crumbs={[{ label: "Home", to: "/" }, { label: "My study" }]} title={title} lead={lead} aside={aside} links={PLACES} here={here} />
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">{children}</div>
    </main>
  );
}

/** What a study page says when there is nothing on it yet, and the one thing to do about it. */
export const Nothing = ({ title, children, to, action }: { title: string; children: ReactNode; to?: string; action?: string }) => (
  <div className="max-w-xl py-4">
    <h2 className="font-serif text-2xl font-bold">{title}</h2>
    <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{children}</p>
    {to && <Link to={to} className="mt-5 inline-block rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90">{action}</Link>}
  </div>
);

/** Two to four figures on one line, divided by hairlines. */
export const Figures = ({ items }: { items: { value: ReactNode; label: string }[] }) => (
  <dl className={`grid gap-y-5 border-b border-border pb-6 ${items.length === 3 ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4"}`}>
    {items.map((f, i) => (
      <div key={f.label} className={`flex flex-col-reverse justify-end px-4 first:pl-0 sm:px-6 ${i ? "border-l border-border" : ""} ${items.length === 4 && i === 2 ? "max-sm:border-l-0 max-sm:pl-0" : ""}`}>
        <dt className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{f.label}</dt>
        <dd className="font-serif text-3xl font-bold tabular-nums">{f.value}</dd>
      </div>
    ))}
  </dl>
);
