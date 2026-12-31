import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronRight, Search } from "lucide-react";
import AskBoard from "@/components/health/AskBoard";
import ContactBox from "@/components/health/ContactBox";
import { KISWAHILI_CATEGORY, KISWAHILI_GROUPS, QUESTIONS_CATEGORY, QUESTION_GROUPS, newsPath, useNews, type News } from "@/lib/news";
import { trackEngagement } from "@/lib/analytics";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import { cn } from "@/lib/utils";

const STEP = 12;
const SMALL = new Set("a an the is are was do does did can could should would will i you my your me we it its what why how when who which where of in on at to for from and or if with about have has get there tell please".split(" "));
/** What is kept of a typed question: the subject in at most five words, letters only. Nothing personal and no sentence. */
export const wordsToKeep = (typed: string) => { const w = typed.toLowerCase().split(/[^\p{L}'-]+/u).filter((x) => x.length > 1 && !SMALL.has(x)); const t = w.join(" "); return w.length && w.length <= 5 && t.length >= 3 && t.length <= 50 ? t : ""; };
const plain = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** The answers whose question, summary or subject has every word that was typed. */
export function matching(list: News[], typed: string) {
  const words = plain(typed).split(/[^a-z0-9]+/).filter((w) => w.length > 1);
  return words.length ? list.filter((n) => { const t = plain(`${n.title} ${n.meta_description ?? ""} ${n.info.about}`); return words.every((w) => t.includes(w)); }) : list;
}
const TEXT = {
  en: { home: "/questions", title: "Common health questions answered", big: "What do you want to know?", lead: "Clear answers to what patients, students and clinicians ask most, with the sources of each one.", find: "Type a symptom, a disease, a medicine or a test", kinds: "Kinds of questions", all: "All", none: "Nothing here yet.", ask: "Ask this question", asked: "Thank you. Your question is on our list.", miss: (q: string) => `No answer matches \u201c${q}\u201d.`, look: "Look in the medical topics", more: "Show more questions", list: "All questions", about: "Asked lately", foot: "These answers are for information and study. They do not replace advice from a health worker who knows you. In an emergency, go to the nearest hospital.",
    description: "Clear answers to the health questions people ask most: symptoms, causes, treatment, normal values and when to see a doctor, with the sources of each answer." },
  sw: { home: "/maswali", title: "Maswali ya afya na majibu yake", big: "Ungependa kujua nini?", lead: "Majibu ya wazi kwa maswali ya afya yanayoulizwa zaidi, pamoja na vyanzo vyake.", find: "Andika dalili, ugonjwa, dawa au kipimo", kinds: "Aina za maswali", all: "Yote", none: "Bado hakuna kitu hapa.", ask: "Uliza swali hili", asked: "Asante. Swali lako liko kwenye orodha yetu.", miss: (q: string) => `Hakuna jibu la \u201c${q}\u201d.`, look: "Soma maswali kwa Kiingereza", more: "Onyesha maswali zaidi", list: "Maswali yote", about: "Yaliyoulizwa karibuni", foot: "Majibu haya ni ya maelezo na masomo. Hayabadilishi ushauri wa mhudumu wa afya anayekujua. Kwa dharura, nenda hospitali iliyo karibu.",
    description: "Majibu ya wazi kwa Kiswahili kuhusu dalili, sababu, matibabu, dawa, vipimo na wakati wa kumwona daktari." },
};

/** Common health questions. The page is a place to ask: a field, who is asking, and every question with its direct answer beside it. */
export default function Questions({ swahili = false }: { swahili?: boolean }) {
  const [params] = useSearchParams(), t = TEXT[swahili ? "sw" : "en"], GROUPS = (swahili ? KISWAHILI_GROUPS : QUESTION_GROUPS) as Record<string, string>;
  const asked = params.get("about") ?? "", group = asked in GROUPS ? asked : "";
  const all = useNews(1000, swahili ? KISWAHILI_CATEGORY : QUESTIONS_CATEGORY);
  const [typed, setTyped] = useState("");
  const [shown, setShown] = useState(STEP), [sent, setSent] = useState("");
  const keep = wordsToKeep(typed);
  useEffect(() => { setShown(STEP); }, [group, typed]);
  useEffect(() => { updateMetaTags({ title: `${group ? `${swahili ? "Maswali ya afya" : "Health questions"}: ${GROUPS[group]}` : t.title} | OmpathStudy`, description: t.description, url: `${SITE_URL}${t.home}${group ? `?about=${group}` : ""}`, type: "website" }); }, [group, t, GROUPS, swahili]);
  const list = useMemo(() => matching((all ?? []).filter((n) => !group || n.info.group === group), typed), [all, group, typed]);
  const groups = Object.keys(GROUPS).filter((g) => g !== "medics" && (all ?? []).some((n) => n.info.group === g));
  const subjects = [...new Set((all ?? []).map((n) => n.info.about).filter(Boolean))].slice(0, 7);
  const who = "inline-flex h-11 items-center whitespace-nowrap rounded-full px-5 text-base font-bold";
  const door = (here: boolean) => cn(who, here ? "bg-white text-[hsl(var(--ink))]" : "bg-white/10 text-white hover:bg-white/20");

  return (
    <div lang={swahili ? "sw" : undefined} className="pb-14">
      <header className="bg-[hsl(var(--ink))] text-white">
        <div className="mx-auto max-w-6xl px-5 pb-8 pt-8 sm:pb-12 sm:pt-12">
          <nav aria-label={swahili ? "Nani anauliza" : "Who is asking"} className="-mx-5 flex gap-2.5 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:px-0">
            <Link to="/questions" className={door(!swahili && group !== "medics")}>For everyone</Link>
            <Link to="/questions?about=medics" className={door(group === "medics")}>For medics</Link>
            <Link to="/maswali" lang="sw" className={door(swahili)}>Kiswahili</Link>
          </nav>
          <h1 className="mt-7 text-balance font-serif text-[2.4rem] font-bold leading-[1.08] sm:text-[4rem]">{group === "medics" ? "What came up on the ward?" : t.big}</h1>
          <p className="mt-3 max-w-2xl text-[1.1rem] leading-relaxed text-white/80 sm:text-[1.25rem]">{group === "medics" ? "The clinical questions students, interns and clinicians look up most, answered at the level of a ward round." : t.lead}</p>
          <label className="mt-7 flex h-16 max-w-3xl items-center gap-4 rounded-2xl bg-white px-5 text-slate-900 focus-within:ring-4 focus-within:ring-[hsl(var(--highlight))]">
            <Search className="h-6 w-6 shrink-0 text-slate-500" aria-hidden />
            <span className="sr-only">{t.find}</span>
            <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t.find} className="h-full min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-slate-500" />
          </label>
          {subjects.length > 2 && <p className="mt-5 flex flex-wrap items-baseline gap-x-4 gap-y-1.5 text-base text-white/70"><span>{t.about}</span>{subjects.map((s) => <button key={s} type="button" onClick={() => setTyped(s)} className="font-bold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">{s}</button>)}</p>}
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 pt-7 sm:pt-10">
        {group !== "medics" && groups.length > 1 && <nav aria-label={t.kinds} className="-mx-5 mb-7 flex gap-6 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">{["", ...groups].map((g) => <Link key={g} to={g ? `${t.home}?about=${g}` : t.home} replace aria-current={group === g ? "true" : undefined} className={cn("whitespace-nowrap border-b-[3px] pb-1.5 text-lg font-bold", group === g ? "border-primary" : "border-transparent text-foreground/60 hover:text-foreground")}>{g ? GROUPS[g] : t.all}</Link>)}</nav>}
        {!all ? <div aria-hidden className="space-y-4">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-16 animate-pulse rounded-lg bg-muted" />)}</div>
          : !list.length ? <div className="py-10 text-lg"><p>{typed.trim() ? t.miss(typed.trim()) : t.none}</p><div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">{keep && (sent === keep ? <p role="status" className="font-bold">{t.asked}</p> : <button type="button" onClick={() => { setSent(keep); void trackEngagement("search", { query: keep, results_count: 0 }); }} className="h-12 rounded-full bg-primary px-7 text-base font-bold text-primary-foreground">{t.ask}</button>)}<Link to={swahili ? "/questions" : "/topics"} className="font-bold text-primary hover:underline">{t.look}</Link></div></div>
          : <AskBoard items={list.slice(0, shown)} />}
        {list.length > shown && <button type="button" onClick={() => setShown((n) => n + STEP)} className="mt-8 h-12 rounded-full bg-primary px-7 text-base font-bold text-primary-foreground">{t.more}</button>}
        {!typed.trim() && list.length > STEP && (
          <section className="mt-14 border-t-2 border-foreground pt-3">
            <h2 className="font-serif text-2xl font-bold">{t.list}</h2>
            <ul className="mt-3 gap-x-10 sm:columns-2">{[...list].sort((a, b) => a.title.localeCompare(b.title)).map((n) => <li key={n.id} className="break-inside-avoid border-b border-border"><Link to={newsPath(n)} className="flex items-center justify-between gap-3 py-3 text-[1.0625rem] font-semibold hover:text-primary">{n.title}<ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden /></Link></li>)}</ul>
          </section>
        )}
        <p className="mt-10 border-l-[3px] border-primary pl-4 text-base leading-relaxed text-muted-foreground">{t.foot}</p>
        <ContactBox about={group === "medics" ? "a clinical question" : "a health question"} className="mt-10" />
      </div>
    </div>
  );
}
