import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Search } from "lucide-react";
import HealthArticle, { Soon, type Article } from "@/components/health/HealthArticle";
import HealthShell, { wrap } from "@/components/health/HealthShell";
import { Missing } from "@/pages/health/Symptoms";
import { CONDITION_PAGES, conditionPage, conditionPath } from "@/health/signPages.js";
import { MAIN } from "@/lib/hosts.js";
import { cn } from "@/lib/utils";

type C = { id: string; name: string; what: string; level: number };
const ALL = (CONDITION_PAGES as unknown as C[]).slice().sort((a, b) => a.name.localeCompare(b.name));
/** Every condition with a page for the public, from A to Z. */
export default function Conditions() {
  const [q, setQ] = useState(""), t = q.trim().toLowerCase(), list = ALL.filter((c) => !t || `${c.name} ${c.what}`.toLowerCase().includes(t)), letters = [...new Set(list.map((c) => c.name[0].toUpperCase()))];
  return (
    <HealthShell path="/conditions" about="a condition" title="Conditions A to Z" lead="What each one is, its symptoms, how it is confirmed and treated, and what gets mistaken for it." hero={<label className="flex h-12 max-w-xl items-center gap-3 rounded-xl border hx-line bg-background px-4 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20"><Search className="h-5 w-5 text-primary" aria-hidden /><span className="sr-only">Find a condition</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a condition" className="h-full min-w-0 flex-1 bg-transparent text-[1.0625rem] outline-none" /></label>}>
      <div className={cn(wrap, "py-9")}>
        <nav aria-label="Letters" className="flex flex-wrap gap-1.5">{letters.map((l) => <a key={l} href={`#${l}`} className="flex h-9 w-9 items-center justify-center rounded-lg bg-foreground/[0.06] font-bold hover:bg-primary hover:text-primary-foreground">{l}</a>)}</nav>
        {letters.map((l) => <section key={l} id={l} className="mt-9 scroll-mt-20"><h2 className="hx border-b-2 border-primary/70 pb-1.5 text-[1.4rem] text-primary">{l}</h2><ul className="grid gap-x-12 sm:grid-cols-2">{list.filter((c) => c.name[0].toUpperCase() === l).map((c) => <li key={c.id} className="border-b hx-line py-3.5"><div className="flex items-start justify-between gap-4"><Link to={conditionPath(c)} className="text-[1.0625rem] font-bold leading-snug text-primary hover:underline">{c.name}</Link><Soon level={c.level} /></div><p className="mt-1 text-[0.9375rem] leading-snug text-foreground/70">{c.what}</p></li>)}</ul></section>)}
        {!list.length && <p className="mt-8 text-[1.0625rem]">Nothing found here. The study library has over 3,000 more: <a href={`${MAIN}/topics`} className="font-bold text-primary hover:underline">Topics A to Z</a></p>}
      </div>
    </HealthShell>
  );
}
export function ConditionPage() {
  const { slug = "" } = useParams(), page = conditionPage(slug) as Article | null;
  if (!page) return <Missing to="/conditions" label="All conditions" />;
  return <HealthArticle key={page.path} page={page} />;
}
