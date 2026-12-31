import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Search } from "lucide-react";
import ContactBox from "@/components/health/ContactBox";
import { solid, wrap } from "@/components/health/HealthShell";
import { NewsPicture } from "@/components/news/NewsCard";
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
  en: { home: "/questions", title: "Common health questions answered", big: "What do you want to know?", find: "Ask a health question", kinds: "Kinds of questions", all: "All", none: "Nothing here yet.", ask: "Ask this question", asked: "Thank you. Your question is on our list.", miss: (q: string) => `No answer matches \u201c${q}\u201d.`, look: "Look in the medical topics", more: "Show more questions", list: "Every question", read: "Read the full answer", foot: "These answers are for information and study. They do not replace advice from a health worker who knows you.",
    description: "Clear answers to the health questions people ask most: symptoms, causes, treatment, normal values and when to see a doctor, with the sources of each answer." },
  sw: { home: "/maswali", title: "Maswali ya afya na majibu yake", big: "Ungependa kujua nini?", find: "Uliza swali la afya", kinds: "Aina za maswali", all: "Yote", none: "Bado hakuna kitu hapa.", ask: "Uliza swali hili", asked: "Asante. Swali lako liko kwenye orodha yetu.", miss: (q: string) => `Hakuna jibu la \u201c${q}\u201d.`, look: "Soma maswali kwa Kiingereza", more: "Onyesha maswali zaidi", list: "Maswali yote", read: "Soma jibu lote", foot: "Majibu haya ni ya maelezo na masomo. Hayabadilishi ushauri wa mhudumu wa afya anayekujua.",
    description: "Majibu ya wazi kwa Kiswahili kuhusu dalili, sababu, matibabu, dawa, vipimo na wakati wa kumwona daktari." },
};

/** The first answer, with its picture. */
function Lead({ item, read }: { item: News; read: string }) {
  return (
    <Link to={newsPath(item)} className="group grid items-center gap-8 pb-14 sm:pb-20 lg:grid-cols-2 lg:gap-16">
      {item.cover_image_url && <div className="overflow-hidden rounded-[2rem]"><NewsPicture item={item} eager width={960} className="aspect-[4/3] w-full transition-transform duration-700 group-hover:scale-[1.03]" /></div>}
      <div><h2 className="hx text-balance text-[2.2rem] leading-[1.08] group-hover:text-primary sm:text-[3.25rem]">{item.title}</h2><p className="mt-5 text-xl leading-relaxed text-foreground/75">{item.meta_description}</p><span className="mt-7 inline-flex items-center gap-2 text-lg font-bold text-primary">{read}<ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1.5" aria-hidden /></span></div>
    </Link>
  );
}

/** Common health questions: a place to ask, then each question in large type with its direct answer beside it. */
export default function Questions({ swahili = false }: { swahili?: boolean }) {
  const [params] = useSearchParams(), t = TEXT[swahili ? "sw" : "en"], GROUPS = (swahili ? KISWAHILI_GROUPS : QUESTION_GROUPS) as Record<string, string>;
  const asked = params.get("about") ?? "", group = asked in GROUPS ? asked : "", from = params.get("q") ?? "";
  const all = useNews(1000, swahili ? KISWAHILI_CATEGORY : QUESTIONS_CATEGORY);
  const [typed, setTyped] = useState(from);
  const [shown, setShown] = useState(STEP), [sent, setSent] = useState("");
  const keep = wordsToKeep(typed);
  useEffect(() => { setTyped(from); }, [from]);
  useEffect(() => { setShown(STEP); }, [group, typed]);
  useEffect(() => { updateMetaTags({ title: `${group ? `${swahili ? "Maswali ya afya" : "Health questions"}: ${GROUPS[group]}` : t.title} | OmpathStudy`, description: t.description, url: `${SITE_URL}${t.home}${group ? `?about=${group}` : ""}`, type: "website" }); }, [group, t, GROUPS, swahili]);
  const list = useMemo(() => matching((all ?? []).filter((n) => !group || n.info.group === group), typed), [all, group, typed]);
  const groups = Object.keys(GROUPS).filter((g) => (all ?? []).some((n) => n.info.group === g));
  const searching = Boolean(typed.trim()), rows = searching ? list : list.slice(1);

  return (
    <div lang={swahili ? "sw" : undefined} className="site-health">
      <header className="hx-soft"><div className={cn(wrap, "pb-14 pt-12 sm:pb-24 sm:pt-24")}>
        <h1 className="hx max-w-5xl text-[2.9rem] leading-[1.04] sm:text-[5rem] sm:leading-[1]">{group === "medics" ? "What came up on the ward?" : t.big}</h1>
        <label className="mt-10 flex h-[4.75rem] max-w-3xl items-center gap-4 rounded-full bg-background px-7 shadow-[0_24px_60px_-24px_rgb(6_40_38/0.35)] focus-within:ring-2 focus-within:ring-primary sm:h-[5.5rem] sm:px-9"><Search className="h-7 w-7 shrink-0 text-primary" aria-hidden /><span className="sr-only">{t.find}</span><input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t.find} className="h-full min-w-0 flex-1 bg-transparent text-xl outline-none placeholder:text-foreground/50 sm:text-2xl" /></label>
      </div></header>

      <div className={cn(wrap, "py-12 sm:py-20")}>
        {groups.length > 1 && <nav aria-label={t.kinds} className="-mx-6 mb-12 flex gap-2 overflow-x-auto px-6 pb-2 [scrollbar-width:none] sm:mx-0 sm:mb-16 sm:flex-wrap sm:px-0">{["", ...groups].map((g) => <Link key={g} to={g ? `${t.home}?about=${g}` : t.home} replace aria-current={group === g ? "true" : undefined} className={cn("inline-flex h-12 shrink-0 items-center rounded-full px-6 text-lg font-bold transition-colors", group === g ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06] hover:bg-foreground/[0.1]")}>{g ? GROUPS[g] : t.all}</Link>)}</nav>}
        {!all ? <div aria-hidden className="space-y-8">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-3xl bg-foreground/[0.05]" />)}</div>
          : !list.length ? <div className="py-6"><p className="hx text-3xl">{searching ? t.miss(typed.trim()) : t.none}</p><div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-4">{keep && (sent === keep ? <p role="status" className="text-lg font-bold">{t.asked}</p> : <button type="button" onClick={() => { setSent(keep); void trackEngagement("search", { query: keep, results_count: 0 }); }} className={solid}>{t.ask}</button>)}<Link to={swahili ? "/questions" : "/topics"} className="text-lg font-bold text-primary">{t.look}</Link></div></div>
          : <>{!searching && <Lead item={list[0]} read={t.read} />}
            <ul>{rows.slice(0, shown).map((n) => <li key={n.id} className="border-t hx-line"><Link to={newsPath(n)} className="group grid gap-x-16 gap-y-4 py-9 sm:py-11 lg:grid-cols-[1.05fr_1fr_auto] lg:items-center"><h2 className="hx text-balance text-[1.65rem] leading-[1.18] group-hover:text-primary sm:text-[2.1rem]">{n.title}</h2><p className="line-clamp-3 text-lg leading-relaxed text-foreground/65">{n.meta_description}</p><ArrowRight className="hidden h-7 w-7 text-primary transition-transform group-hover:translate-x-2 lg:block" aria-hidden /></Link></li>)}</ul></>}
        {rows.length > shown && <button type="button" onClick={() => setShown((n) => n + STEP)} className={cn(solid, "mt-8")}>{t.more}</button>}
      </div>
      {!searching && list.length > STEP && <section className="hx-soft py-16 sm:py-24"><div className={wrap}><h2 className="hx text-[2.1rem] sm:text-[3rem]">{t.list}</h2><ul className="mt-10 gap-x-16 sm:columns-2">{[...list].sort((a, b) => a.title.localeCompare(b.title)).map((n) => <li key={n.id} className="break-inside-avoid"><Link to={newsPath(n)} className="block py-2.5 text-lg font-semibold leading-snug hover:text-primary">{n.title}</Link></li>)}</ul></div></section>}
      <p className={cn(wrap, "pt-14 text-lg text-foreground/60")}>{t.foot}</p>
      <ContactBox about={group === "medics" ? "a clinical question" : "a health question"} wide />
    </div>
  );
}
