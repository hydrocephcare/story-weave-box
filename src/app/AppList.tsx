import { Link } from "react-router-dom";
import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type Row = { label: string; detail?: string; icon: LucideIcon; to?: string; onClick?: () => void; end?: ReactNode };

/** A plain settings-style list: a line for each thing, tall enough for a thumb. */
export default function AppList({ title, rows }: { title: string; rows: Row[] }) {
  const inside = (r: Row) => <>
    <r.icon className="h-[22px] w-[22px] shrink-0 text-primary" aria-hidden />
    <span className="min-w-0 flex-1 text-left"><span className="block text-base font-semibold leading-snug">{r.label}</span>{r.detail && <span className="block text-sm leading-snug text-muted-foreground">{r.detail}</span>}</span>
    {r.end ?? <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground/70" aria-hidden />}
  </>;
  const row = "flex min-h-[60px] w-full items-center gap-4 px-5 py-2.5 active:bg-muted";
  return (
    <section className="pt-6">
      <h2 className="px-5 pb-1 text-[15px] font-bold text-muted-foreground">{title}</h2>
      <ul className="divide-y divide-border border-y border-border">
        {rows.map((r) => <li key={r.label}>{r.to ? <Link to={r.to} className={row}>{inside(r)}</Link> : r.onClick ? <button type="button" onClick={r.onClick} className={row}>{inside(r)}</button> : <label className={row}>{inside(r)}</label>}</li>)}
      </ul>
    </section>
  );
}
