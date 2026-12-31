import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Search } from "lucide-react";
import ContactBox from "@/components/health/ContactBox";
import PagesAbout from "@/components/health/PagesAbout";
import { solid, wrap } from "@/components/health/HealthShell";
import { LeadStory, NewsLine, NewsRow } from "@/components/news/NewsCard";
import { KISWAHILI_CATEGORY, KISWAHILI_GROUPS, QUESTIONS_CATEGORY, QUESTION_GROUPS, newsPath, useNews, type News } from "@/lib/news";
import { matching, wordsToKeep } from "@/lib/questionWords";
import { trackEngagement } from "@/lib/analytics";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import { cn } from "@/lib/utils";

const STEP = 16;
const TEXT = {
  en: { home: "/questions", title: "Common health questions answered", big: "What do you want to know?", find: "Ask a health question", kinds: "Kinds of questions", all: "All", none: "Nothing here yet.", ask: "Ask this question", asked: "Thank you. Your question is on our list.", miss: (q: string) => `Want a full answer to \u201c${q}\u201d?`, look: "Look in the medical topics", more: "Show more questions", list: "Every question", read: "Read the full answer", foot: "These answers are for information and study. They do not replace advice from a health worker who knows you.",
    description: "Clear answers to the health questions people ask most: symptoms, causes, treatment, normal values and when to see a doctor, with the sources of each answer." },
  sw: { home: "/maswali", title: "Maswali ya afya na majibu yake", big: "Ungependa kujua nini?", find: "Uliza swali la afya", kinds: "Aina za maswali", all: "Yote", none: "Bado hakuna kitu hapa.", ask: "Uliza swali hili", asked: "Asante. Swali lako liko kwenye orodha yetu.", miss: (q: string) => `Hakuna jibu la \u201c${q}\u201d.`, look: "Soma maswali kwa Kiingereza", more: "Onyesha maswali zaidi", list: "Maswali yote", read: "Soma jibu lote", foot: "Majibu haya ni ya maelezo na masomo. Hayabadilishi ushauri wa mhudumu wa afya anayekujua.",
    description: "Majibu ya wazi kwa Kiswahili kuhusu dalili, sababu, matibabu, dawa, vipimo na wakati wa kumwona daktari." },
};

const DAY = 86_400_000;
/** The answers by the day they came, so that a reader sees at once what is new. The day begins at midnight where the reader is. */
export function byDay(list: News[], sw = false, now = Date.now()) {
  const midnight = new Date(now).setHours(0, 0, 0, 0), names = sw ? ["Leo", "Jana", "Wiki hii", "Awali"] : ["Asked today", "Yesterday", "This week", "Earlier"];
  const place = (n: News) => { const at = Date.parse(n.created_at); return at >= midnight ? 0 : at >= midnight - DAY ? 1 : at >= midnight - 6 * DAY ? 2 : 3; };
  return names.map((name, i) => ({ name, list: list.filter((n) => place(n) === i) })).filter((g) => g.list.length);
}

/** Common health questions, set out like a news page: the newest answer first, then the rest by day, with what is in the news beside them. */
export default function Questions({ swahili = false }: { swahili?: boolean }) {
  const [params] = useSearchParams(), t = TEXT[swahili ? "sw" : "en"], GROUPS = (swahili ? KISWAHILI_GROUPS : QUESTION_GROUPS) as Record<string, string>;
  const asked = params.get("about") ?? "", group = asked in GROUPS ? asked : "", from = params.get("q") ?? "";
  const all = useNews(1000, swahili ? KISWAHILI_CATEGORY : QUESTIONS_CATEGORY);
  const news = useNews(60);
  const [typed, setTyped] = useState(from);
  const [shown, setShown] = useState(STEP), [sent, setSent] = useState("");
  const keep = wordsToKeep(typed);
  useEffect(() => { setTyped(from); }, [from]);
  useEffect(() => { setShown(STEP); }, [group, typed]);
  useEffect(() => { updateMetaTags({ title: `${group ? `${swahili ? "Maswali ya afya" : "Health questions"}: ${GROUPS[group]}` : t.title} | OmpathStudy`, description: t.description, url: `${SITE_URL}${t.home}${group ? `?about=${group}` : ""}`, type: "website" }); }, [group, t, GROUPS, swahili]);
  const list = useMemo(() => matching((all ?? []).filter((n) => !group || n.info.group === group), typed), [all, group, typed]);
  const groups = Object.keys(GROUPS).filter((g) => (all ?? []).some((n) => n.info.group === g));
  const searching = Boolean(typed.trim()), rows = searching ? list : list.slice(4), days = searching ? [{ name: "", list: rows.slice(0, shown) }] : byDay(rows.slice(0, shown), swahili);

  return (
    <div lang={swahili ? "sw" : undefined} className="site-health">
      <header className={cn(wrap, "pt-3 sm:pt-5")}><div className="site-ink rounded-3xl px-6 py-8 sm:px-9 sm:py-10">
        <h1 className="hx max-w-5xl text-[2rem] leading-[1.08] sm:text-[2.75rem]">{group === "medics" ? "What came up on the ward?" : t.big}</h1>
        <label className="mt-6 flex h-12 max-w-3xl items-center gap-4 rounded-xl bg-background px-5 focus-within:ring-2 focus-within:ring-primary"><Search className="h-5 w-5 shrink-0 text-primary" aria-hidden /><span className="sr-only">{t.find}</span><input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t.find} className="h-full min-w-0 flex-1 bg-transparent text-[1.0625rem] outline-none placeholder:text-foreground/50 sm:text-lg" /></label>
      </div></header>

      <div className={cn(wrap, "py-8 sm:py-10")}>
        {groups.length > 1 && <nav aria-label={t.kinds} className="-mx-6 mb-8 flex gap-2 overflow-x-auto px-6 pb-2 [scrollbar-width:none] sm:mx-0 sm:mb-8 sm:flex-wrap sm:px-0">{["", ...groups].map((g) => <Link key={g} to={g ? `${t.home}?about=${g}` : t.home} replace aria-current={group === g ? "true" : undefined} className={cn("inline-flex h-10 shrink-0 items-center rounded-full px-5 text-[0.9375rem] font-bold transition-colors", group === g ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06] hover:bg-foreground/[0.1]")}>{g ? GROUPS[g] : t.all}</Link>)}</nav>}
        {!all ? <div aria-hidden className="space-y-5">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-foreground/[0.05]" />)}</div>
          : !list.length ? <div>{searching && !swahili && <PagesAbout typed={typed} className="mb-8" />}<p className="hx text-xl">{searching ? t.miss(typed.trim()) : t.none}</p><div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-4">{keep && (sent === keep ? <p role="status" className="text-base font-bold">{t.asked}</p> : <button type="button" onClick={() => { setSent(keep); void trackEngagement("search", { query: keep, results_count: 0 }); }} className={solid}>{t.ask}</button>)}<Link to={swahili ? "/questions" : "/topics"} className="text-base font-bold text-primary">{t.look}</Link></div></div>
          : <>{searching && !swahili && <PagesAbout typed={typed} className="mb-8" />}
            {!searching && <section aria-label={swahili ? "Mapya" : "Newest"} className="grid gap-x-12 gap-y-8 pb-10 lg:grid-cols-[1.55fr_1fr]"><LeadStory item={list[0]} /><div className="divide-y divide-foreground/10 self-start max-lg:border-t hx-line">{list.slice(1, 4).map((n) => <NewsRow key={n.id} item={n} />)}</div></section>}
            <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_19rem]">
              <div>{days.map((d) => <section key={d.name} aria-label={d.name || undefined} className="mb-9 last:mb-0">{d.name && <h2 className="hx border-b-2 border-foreground pb-2.5 text-[1.35rem]">{d.name}</h2>}<div className="divide-y divide-foreground/10">{d.list.map((n) => <NewsRow key={n.id} item={n} summary />)}</div></section>)}</div>
              {!swahili && (news?.length ?? 0) > 0 && <aside className="self-start lg:sticky lg:top-24"><h2 className="hx border-b-2 border-foreground pb-2.5 text-[1.35rem]">In the news</h2><div className="divide-y divide-foreground/10">{news!.slice(0, 5).map((n) => <NewsLine key={n.id} item={n} />)}</div><Link to="/news" className="mt-3 inline-flex items-center gap-1.5 text-base font-bold text-primary hover:underline">All health news<ArrowRight className="h-4 w-4" aria-hidden /></Link></aside>}
            </div></>}
        {rows.length > shown && <button type="button" onClick={() => setShown((n) => n + STEP)} className={cn(solid, "mt-5")}>{t.more}</button>}
      </div>
      {!searching && list.length > STEP && <section className="hx-soft py-8 sm:py-12"><div className={wrap}><h2 className="hx text-[1.35rem] sm:text-[1.75rem]">{t.list}</h2><ul className="mt-6 gap-x-8 sm:columns-2">{[...list].sort((a, b) => a.title.localeCompare(b.title)).map((n) => <li key={n.id} className="break-inside-avoid"><Link to={newsPath(n)} className="block py-2.5 text-base font-semibold leading-snug hover:text-primary">{n.title}</Link></li>)}</ul></div></section>}
      <p className={cn(wrap, "py-6 text-[0.9375rem] text-foreground/60")}>{t.foot}</p>
      <ContactBox about={group === "medics" ? "a clinical question" : "a health question"} wide />
    </div>
  );
}
