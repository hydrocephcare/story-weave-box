import type { ReactNode } from "react";

export function PageIntro({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <section className="hero-grid border-b border-slate-200">
      <div className="mx-auto max-w-4xl px-5 py-14 sm:px-8 sm:py-20">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand">{eyebrow}</p>
        <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-[2.75rem]">{title}</h1>
        {children && <div className="mt-5 max-w-2xl text-lg leading-8 text-muted">{children}</div>}
      </div>
    </section>
  );
}
