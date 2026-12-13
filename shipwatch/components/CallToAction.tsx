import Link from "next/link";

export function CallToAction({ title = "Ready to check your site?", body = "Enter your address to begin. Your site is never changed by a check." }: { title?: string; body?: string }) {
  return (
    <section className="mx-auto max-w-6xl px-5 pb-16 sm:px-8">
      <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-ink px-6 py-10 text-white sm:flex-row sm:items-center sm:px-10">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-300">{body}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/#check" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-white px-5 text-sm font-semibold text-ink hover:bg-slate-100">Check a website</Link>
          <Link href="/report/example" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/30 px-5 text-sm font-semibold text-white hover:bg-white/10">See an example</Link>
        </div>
      </div>
    </section>
  );
}
