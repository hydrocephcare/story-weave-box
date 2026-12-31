import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Search } from "lucide-react";
import HealthShell, { EmergencyBar, More, Part } from "@/components/health/HealthShell";
import { NewsPicture } from "@/components/news/NewsCard";
import { HEALTH_PAGES } from "@/health/pages.js";
import { LABS } from "@/health/labs.js";
import { MEDICINES } from "@/health/medicines.js";
import { FIRST_AID } from "@/health/firstAid.js";
import { SYMPTOMS } from "@/health/triage.js";
import { QUESTIONS_CATEGORY, newsAge, newsPath, useNews, type News } from "@/lib/news";

type Hit = { to: string; name: string; kind: string };
const FIXED: Hit[] = [
  ...SYMPTOMS.map((s) => ({ to: `/symptom-checker?for=${s.id}`, name: s.name[0], kind: "Symptom" })), ...FIRST_AID.map((f) => ({ to: `/first-aid#${f.id}`, name: f.name[0], kind: "First aid" })),
  ...MEDICINES.map((m) => ({ to: `/medicines/${m.slug}`, name: m.name, kind: "Medicine" })), ...(LABS as unknown as { id: string; name: string[] }[]).map((l) => ({ to: `/lab-results?test=${l.id}`, name: l.name[0], kind: "Test result" })),
  ...HEALTH_PAGES.filter((p) => p.to !== "/health").map((p) => ({ to: p.to, name: p.name[0], kind: "Page" })),
];
/** Everything on the health site whose name has all the typed words; names that begin with them come first. */
export function findHealth(typed: string, answers: Pick<News, "title" | "slug" | "category">[] = []): Hit[] {
  const words = typed.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (!words.length || words.join("").length < 2) return [];
  const all = [...FIXED, ...answers.map((n) => ({ to: newsPath(n), name: n.title, kind: "Answer" }))];
  return all.filter((h) => words.every((w) => h.name.toLowerCase().includes(w))).sort((a, b) => Number(b.name.toLowerCase().startsWith(words[0])) - Number(a.name.toLowerCase().startsWith(words[0]))).slice(0, 7);
}

function Find({ answers }: { answers: News[] }) {
  const [q, setQ] = useState(""), go = useNavigate();
  const hits = useMemo(() => findHealth(q, answers), [q, answers]);
  return (
    <form role="search" className="relative max-w-3xl" onSubmit={(e) => { e.preventDefault(); if (hits[0]) go(hits[0].to); else if (q.trim()) go(`/questions?q=${encodeURIComponent(q.trim())}`); }}>
      <label className="flex h-[4.75rem] items-center gap-4 rounded-full bg-background px-7 shadow-[0_24px_60px_-24px_rgb(6_40_38/0.35)] ring-primary focus-within:ring-2 sm:h-[5.5rem] sm:px-9"><Search className="h-7 w-7 shrink-0 text-primary" aria-hidden /><span className="sr-only">Search health</span><input type="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} placeholder="A symptom, medicine or test" className="h-full min-w-0 flex-1 bg-transparent text-xl outline-none placeholder:text-foreground/50 sm:text-2xl" /></label>
      {hits.length > 0 && <ul className="absolute inset-x-0 top-full z-20 mt-3 overflow-hidden rounded-[2rem] bg-popover py-3 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.35)]">{hits.map((h) => <li key={h.kind + h.to}><Link to={h.to} className="flex items-baseline justify-between gap-5 px-8 py-3.5 text-lg font-semibold hover:bg-muted">{h.name}<span className="shrink-0 text-base font-normal text-muted-foreground">{h.kind}</span></Link></li>)}</ul>}
    </form>
  );
}

/** The front of the health site: one question, one search, then the few things people come for. */
export default function HealthHub() {
  const answers = useNews(400, QUESTIONS_CATEGORY), news = useNews(4);
  const [lead, ...rest] = news ?? [];
  const tools = ["/lab-results", "/health-calculators", "/medicines", "/vaccines", "/outbreaks", "/wellbeing"].map((to) => HEALTH_PAGES.find((p) => p.to === to)!);
  return (
    <HealthShell path="/health" about="my health" title="How can we help you today?" hero={<><Find answers={answers ?? []} /><p className="mt-9 flex max-w-4xl flex-wrap gap-x-7 gap-y-3 text-xl">{SYMPTOMS.slice(0, 7).map((s) => <Link key={s.id} to={`/symptom-checker?for=${s.id}`} className="font-semibold text-foreground/75 underline decoration-primary/40 decoration-2 underline-offset-[7px] hover:text-primary">{s.name[0]}</Link>)}</p></>}>
      <Part>
        <div className="grid items-center gap-12 lg:grid-cols-[1fr_1fr] lg:gap-24">
          <div><h2 className="hx text-[2.4rem] leading-[1.06] sm:text-[4rem]">Hospital, clinic or home?</h2><p className="mt-5 max-w-xl text-xl leading-relaxed text-foreground/70">Answer two short steps about what you feel. You see how soon you need care, and what helps until then.</p><Link to="/symptom-checker" className="mt-9 inline-flex h-16 items-center gap-3 rounded-full bg-primary px-9 text-xl font-bold text-primary-foreground hover:bg-primary/90">Check a symptom<ArrowRight className="h-5 w-5" aria-hidden /></Link></div>
          <EmergencyBar className="sm:block sm:py-14 [&>div+div]:sm:mt-9" />
        </div>
      </Part>
      {(answers?.length ?? 0) > 3 && <Part soft title="People are asking" side={<More to="/questions">All questions</More>}><ul>{answers!.slice(0, 5).map((n) => <li key={n.id} className="border-t hx-line last:border-b"><Link to={newsPath(n)} className="group grid gap-x-14 gap-y-3 py-8 lg:grid-cols-[1.1fr_1fr_auto] lg:items-center"><h3 className="hx text-[1.6rem] leading-tight group-hover:text-primary sm:text-[2rem]">{n.title}</h3><p className="line-clamp-2 text-lg leading-relaxed text-foreground/65">{n.meta_description}</p><ArrowRight className="hidden h-7 w-7 text-primary transition-transform group-hover:translate-x-2 lg:block" aria-hidden /></Link></li>)}</ul></Part>}
      <Part title="Work it out"><ul className="grid gap-x-16 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">{tools.map((p) => <li key={p.to}><Link to={p.to} className="group block"><h3 className="hx text-[1.75rem] leading-tight group-hover:text-primary">{p.name[0]}</h3><p className="mt-2.5 text-lg leading-relaxed text-foreground/65">{p.short[0]}</p></Link></li>)}</ul></Part>
      {lead && <Part soft title="In the news" side={<More to="/news">All news</More>}><div className="grid gap-12 lg:grid-cols-[1.5fr_1fr] lg:gap-16"><Link to={newsPath(lead)} className="group block"><NewsPicture item={lead} width={960} className="aspect-[16/10] w-full rounded-[2rem]" /><h3 className="hx mt-7 text-[1.8rem] leading-[1.15] group-hover:text-primary sm:text-[2.6rem]">{lead.title}</h3><p className="mt-3 text-lg text-foreground/60">{newsAge(lead.created_at)}</p></Link><ul className="space-y-10">{rest.map((n) => <li key={n.id}><Link to={newsPath(n)} className="group block"><h3 className="hx text-[1.45rem] leading-snug group-hover:text-primary">{n.title}</h3><p className="mt-2 text-base text-foreground/60">{newsAge(n.created_at)}</p></Link></li>)}</ul></div></Part>}
    </HealthShell>
  );
}
