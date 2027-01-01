import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Plus, Search } from "lucide-react";
import { wrap } from "@/components/next/NextFrame";
import { H2 } from "@/components/next/NextParts";
import ServiceMark from "@/components/next/ServiceMark";
import { useCountry } from "@/health/country";
import { countryOf } from "@/health/countries.js";
import { GROUPS } from "@/next/groups.js";
import { serviceOf } from "@/next/links.js";
import { change, useMe } from "@/next/data";
import { COURSES } from "@/next/rules.js";
import { FIXED } from "@/next/pages.js";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import { cn } from "@/lib/utils";

type Group = { name: string; about: string; country: string; who: string; cost?: string; url: string; courses: string[] };
/** Associations and groups to join, the reader's own country first. Those that readers sent come from the database after they were checked. */
export default function HealthGroups() {
  const country = useCountry(), me = useMe(), [sent, setSent] = useState<Group[]>([]), [find, setFind] = useState(""), [more, setMore] = useState<string[]>([]);
  useEffect(() => { updateMetaTags({ ...FIXED["/health-groups"], url: `${SITE_URL}/health-groups`, type: "website" }); }, []);
  useEffect(() => { let on = true; fetch("/api/pulse?groups=1").then((r) => r.json()).then((a) => { if (on && Array.isArray(a.list)) setSent(a.list.filter((g: Group) => serviceOf(g.url))); }).catch(() => undefined); return () => { on = false; }; }, []);
  const shown = useMemo(() => {
    const words = find.toLowerCase().split(/\s+/).filter(Boolean), have = new Set(GROUPS.map((g) => g.url));
    return [...GROUPS as Group[], ...sent.filter((g) => !have.has(g.url))].filter((g) => (!me.course || !g.courses.length || g.courses.includes(me.course)) && words.every((w) => `${g.name} ${g.about} ${g.who}`.toLowerCase().includes(w)));
  }, [sent, find, me.course]);
  const places = [...new Set([country.id, "", ...shown.map((g) => g.country)])].filter((c) => shown.some((g) => g.country === c));
  const pill = (on: boolean) => cn("inline-flex h-10 shrink-0 items-center rounded-full px-4 text-[0.9375rem] font-semibold", on ? "bg-foreground text-background" : "bg-foreground/[0.06] hover:bg-foreground/[0.12]");
  return (
    <div className={cn(wrap, "pb-20 pt-9 sm:pt-14")}>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <div><h1 className="hx max-w-3xl text-[2.1rem] leading-[1.08] sm:text-[3.25rem]">Find your people</h1>
          <p className="mt-4 max-w-2xl text-[1.125rem] leading-relaxed text-foreground/75">Most camps, exchanges and trainings are announced inside an association first. Join yours, and ask for its WhatsApp group when you do.</p></div>
        <Link to="/add-opportunity?kind=group" className="inline-flex h-12 items-center gap-2 rounded-full bg-[hsl(var(--highlight))] px-6 font-bold text-slate-900 hover:brightness-105"><Plus className="h-5 w-5" aria-hidden />Add a group</Link>
      </div>
      <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center">
        <label className="relative block lg:w-80"><span className="sr-only">Search groups</span><Search className="absolute left-4 top-3.5 h-5 w-5 text-foreground/50" aria-hidden /><input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search groups" className="h-12 w-full rounded-full border hx-line bg-background pl-12 pr-4 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" /></label>
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0"><button type="button" aria-pressed={!me.course} onClick={() => change({ course: "" })} className={pill(!me.course)}>Every course</button>{COURSES.map((c) => <button key={c.id} type="button" aria-pressed={me.course === c.id} onClick={() => change({ course: me.course === c.id ? "" : c.id })} className={pill(me.course === c.id)}>{c.name}</button>)}</div>
      </div>
      {places.map((c) => { const all = shown.filter((g) => g.country === c), cut = all.length > 11 && !more.includes(c) && !find; return (
        <section key={c || "world"} className="mt-12"><h2 className={H2}>{c ? `In ${countryOf(c).name}` : "Africa and the world"}</h2>
          <ul className="mt-5 grid max-md:divide-y max-md:divide-foreground/10 md:grid-cols-2 md:gap-5 xl:grid-cols-3">{(cut ? all.slice(0, 9) : all).map((g) => (
            <li key={g.url} className="group relative flex flex-col py-5 md:rounded-[1.5rem] md:border hx-line md:p-6 md:transition-colors md:hover:border-foreground/40">
              <div className="flex items-start gap-4"><ServiceMark url={g.url} name={g.name} /><h3 className="hx min-w-0 self-center text-[1.1875rem] leading-snug">{g.name}</h3></div>
              <p className="mt-3 text-base leading-relaxed text-foreground/80">{g.about}</p>
              <dl className="mb-3 mt-2.5 space-y-1 text-base md:mb-5">{[["For", g.who], ["Cost", g.cost === "See their page" ? "" : g.cost]].filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex gap-3"><dt className="w-10 shrink-0 text-foreground/60">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
              <a href={g.url} target="_blank" rel="noopener noreferrer" className="mt-auto inline-flex items-center gap-1.5 text-base font-bold text-primary after:absolute after:inset-0 after:rounded-[1.5rem] group-hover:underline">{(serviceOf(g.url) as { verb: string }).verb}<ArrowUpRight className="h-4 w-4" aria-hidden /></a>
            </li>))}</ul>
          {cut && <button type="button" onClick={() => setMore((l) => [...l, c])} className="mt-6 h-12 rounded-full bg-foreground/[0.07] px-7 font-bold hover:bg-foreground/[0.12]">Show all {all.length}</button>}
        </section>); })}
      {!shown.length && <p className="mt-12 text-[1.0625rem]">No group matches that yet. <Link to="/add-opportunity?kind=group" className="font-bold text-primary underline underline-offset-4">Add the first one</Link></p>}
    </div>
  );
}
