import { Fragment, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ChevronRight, ExternalLink } from "lucide-react";
import DOMPurify from "dompurify";
import ContactBox from "@/components/health/ContactBox";
import ShareButtons from "@/components/ShareButtons";
import { StoryComments } from "@/components/StorySocial";
import { NewsPicture, NewsRow, NewsTile } from "@/components/news/NewsCard";
import { useScrollSpy } from "@/hooks/useScrollSpy";
import { KISWAHILI_CATEGORY, NEWS_CATEGORY, QUESTIONS_CATEGORY, SECTIONS, labelOf, loadReport, loadTwin, newsDate, newsPath, useNews, type News } from "@/lib/news";
import { SITE_URL, updateMetaTags } from "@/lib/seo";

const nameOf = (slug: string) => { const t = slug.replace(/-/g, " ").replace(/\bhiv\b/gi, "HIV").replace(/\baids\b/gi, "AIDS"); return t[0].toUpperCase() + t.slice(1); };

type Part = { id: string; title: string; html: string };
/** Splits an article at its main headings, so pictures can stand between sections. */
export function splitReport(content: string): Part[] {
  const wide = content.replace(/<table>/g, '<div class="news-table"><table>').replace(/<\/table>/g, "</table></div>");
  return wide.split(/(?=<h2 )/).filter((x) => x.trim()).map((html, i) => ({ id: /^<h2 id="([^"]+)"/.exec(html)?.[1] ?? `part-${i}`, title: /^<h2[^>]*>([\s\S]*?)<\/h2>/.exec(html)?.[1].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&") ?? "", html }));
}

function Figure({ picture }: { picture: News["info"]["pictures"][number] }) {
  return (
    <figure className="my-9">
      <img src={picture.url} alt={picture.caption} loading="lazy" className="max-h-[30rem] w-full rounded-xl bg-muted object-cover" />
      <figcaption className="mt-2 text-[15px] leading-snug text-muted-foreground">{picture.caption} {picture.page ? <a href={picture.page} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">Picture: {picture.credit}</a> : `Picture: ${picture.credit}`}</figcaption>
    </figure>
  );
}

/** One report of the news, or one answer to a health question. */
export default function NewsRead({ questions = false, swahili = false }: { questions?: boolean; swahili?: boolean }) {
  const t = (en: string, sw: string) => (swahili ? sw : en), category = swahili ? KISWAHILI_CATEGORY : questions ? QUESTIONS_CATEGORY : NEWS_CATEGORY;
  const [twin, setTwin] = useState("");
  const { slug = "" } = useParams();
  const [report, setReport] = useState<News | null | undefined>(undefined);
  const all = useNews(questions ? 300 : 80, category);
  useEffect(() => { let on = true; setReport(undefined); void loadReport(slug).then((r) => { if (on) setReport(r); }); return () => { on = false; }; }, [slug]);
  useEffect(() => { let on = true; setTwin(""); if (report && questions) void loadTwin(report.slug, swahili ? report.info.of : "").then((p) => { if (on) setTwin(p); }); return () => { on = false; }; }, [report, questions, swahili]);
  const home = swahili ? "/maswali" : questions ? "/questions" : "/news";
  const url = `${SITE_URL}${home}/${slug}`;
  useEffect(() => { if (report) updateMetaTags({ title: report.meta_title || report.title, description: report.meta_description || "", image: report.cover_image_url || undefined, url, type: "article" }); }, [report, url]);
  const parts = useMemo(() => splitReport(DOMPurify.sanitize(report?.content || "", { ADD_ATTR: ["id"] })), [report]);
  const heads = parts.filter((p) => p.title);
  const spy = useScrollSpy(heads.map((h) => h.id));

  if (report === undefined) return <div className="mx-auto max-w-6xl px-5 py-10"><div className="h-12 max-w-3xl animate-pulse rounded-lg bg-muted" /><div className="mt-6 aspect-[2/1] animate-pulse rounded-xl bg-muted" /></div>;
  if (!report) return <Navigate to={home} replace />;
  if (report.category !== category) return <Navigate to={newsPath(report)} replace />;

  const { info } = report;
  const [hero, ...inner] = info.pictures;
  // the pictures inside the article stand after about a third and two thirds of its sections
  const at = inner.map((_, i) => Math.round(((i + 1) * heads.length) / (inner.length + 1)));
  const others = (all ?? []).filter((n) => n.slug !== report.slug);
  const related = [...others.filter((n) => info.about && n.info.about === info.about), ...others.filter((n) => n.info.topics.some((t) => info.topics.includes(t))), ...others.filter((n) => (questions ? n.info.group === info.group : n.info.section === info.section)), ...others].filter((n, i, a) => a.indexOf(n) === i);

  return (
    <article lang={swahili ? "sw" : undefined}>
      <header className="mx-auto max-w-6xl px-5 pt-7 sm:pt-10">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-base text-muted-foreground"><Link to={home} className="hover:text-primary">{questions ? t("Health questions", "Maswali ya afya") : "Health news"}</Link><ChevronRight className="h-4 w-4" aria-hidden /><Link to={info.section === "question" ? `${home}?about=${info.group}` : `/news?section=${info.section}`} className="font-bold text-primary hover:underline">{info.section === "question" ? labelOf(report) : SECTIONS[info.section]}</Link></nav>
        {twin && <Link to={twin} lang={swahili ? "en" : "sw"} className="mt-4 inline-flex h-11 items-center rounded-full bg-muted px-5 text-base font-bold hover:text-primary">{swahili ? "Read in English" : "Soma kwa Kiswahili"}</Link>}
        <h1 className="mt-3 max-w-4xl text-balance font-serif text-[2rem] font-bold leading-[1.14] sm:text-[2.9rem]">{report.title}</h1>
        <p className="mt-4 max-w-3xl text-[1.15rem] leading-relaxed text-foreground/80 sm:text-[1.3rem]">{report.meta_description}</p>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pb-5">
          <p className="text-base text-muted-foreground"><strong className="text-foreground">OmpathStudy</strong><span aria-hidden> · </span>{questions && t("Checked ", "Imekaguliwa ")}<time dateTime={info.updated || report.created_at}>{newsDate(info.updated || report.created_at)}</time><span aria-hidden> · </span>{t(`${report.reading_time_minutes} min read`, `Dakika ${report.reading_time_minutes}`)}<span aria-hidden> · </span><Link to="/how-we-write" className="font-bold text-primary hover:underline">{t("How we check", "Jinsi tunavyokagua")}</Link></p>
          <ShareButtons url={url} title={report.title} variant="full" />
        </div>
        <figure>
          <NewsPicture item={report} eager className="aspect-[4/3] w-full rounded-xl sm:aspect-[21/9]" />
          {hero && <figcaption className="mt-2 text-[15px] leading-snug text-muted-foreground">{hero.caption} <a href={hero.page || hero.url} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">Picture: {hero.credit}</a></figcaption>}
        </figure>
      </header>

      <div className="mx-auto max-w-6xl px-5 pt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-14">
        <div className="min-w-0">
          {info.key.length > 0 && (
            <section aria-label={questions ? t("In short", "Kwa ufupi") : "Key points"} className="mb-8 rounded-xl bg-[hsl(var(--ink))] px-5 py-5 text-white sm:px-7 sm:py-6">
              <h2 className="font-serif text-xl font-bold">{questions ? t("In short", "Kwa ufupi") : "Key points"}</h2>
              <ul className="mt-3 space-y-2.5">{info.key.map((k) => <li key={k} className="flex gap-3 text-[1.0625rem] leading-relaxed"><span className="mt-[0.7rem] h-2 w-2 shrink-0 rounded-full bg-[hsl(var(--highlight))]" aria-hidden />{k}</li>)}</ul>
            </section>
          )}
          <div className="news-body">
            {parts.map((p) => {
              const n = heads.indexOf(p), i = at.indexOf(n);
              return <Fragment key={p.id}><section dangerouslySetInnerHTML={{ __html: p.html }} />{n >= 0 && i >= 0 && inner[i] && <Figure picture={inner[i]} />}</Fragment>;
            })}
          </div>

          {info.topics.length > 0 && (
            <section className="mt-12">
              <h2 className="font-serif text-2xl font-bold">{t("Study this on OmpathStudy", "Jifunze zaidi hapa OmpathStudy")}</h2>
              <ul className="mt-3 divide-y divide-border border-y border-border">
                {info.topics.map((t) => <li key={t}><Link to={`/topic/${t}`} className="group flex items-center justify-between gap-4 py-3.5 text-lg font-bold hover:text-primary"><span>{nameOf(t)}</span><span className="flex shrink-0 items-center gap-0.5 text-base font-semibold text-primary">Notes and MCQs<ChevronRight className="h-4 w-4" aria-hidden /></span></Link></li>)}
              </ul>
            </section>
          )}

          {info.sources.length > 0 && (
            <section className="mt-12">
              <h2 className="font-serif text-2xl font-bold">{t("Where the facts come from", "Ukweli unatoka wapi")}</h2>
              <p className="mt-1.5 text-base leading-relaxed text-muted-foreground">{swahili ? "Tunaandika majibu yetu wenyewe kutoka kurasa hizi za afya ya umma na kulinganisha takwimu nazo." : questions ? "We write our own answers from these public health pages and check the figures against them." : "We write our own articles from these reports and check the figures against them."}{" "}{t("Found a mistake? Tell us in the comments.", "Umeona kosa? Tuambie kwenye maoni.")}</p>
              <ul className="mt-3 space-y-2">{info.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1.5 text-[1.0625rem] text-primary hover:underline">{s.name}<ExternalLink className="mt-1.5 h-3.5 w-3.5 shrink-0" aria-hidden /></a></li>)}</ul>
            </section>
          )}
          <p className="mt-8 border-l-[3px] border-primary pl-4 text-base leading-relaxed text-muted-foreground">{t("This article is for information and study. It does not replace advice from a health worker who knows you.", "Makala hii ni ya maelezo na masomo. Haibadilishi ushauri wa mhudumu wa afya anayekujua.")}</p>
          <ContactBox about={report.title} className="mt-10" />
          <div className="mt-10"><StoryComments storyId={report.id} /></div>
        </div>

        <aside className="hidden lg:block print:hidden">
          <div className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto [scrollbar-width:thin]">
            <nav aria-label="On this page">
              <p className="font-serif text-xl font-bold">{t("On this page", "Kwenye ukurasa huu")}</p>
              <ul className="mt-2 border-l border-border">{heads.map((h) => <li key={h.id}><a href={`#${h.id}`} aria-current={spy.active === h.id ? "location" : undefined} className={`-ml-px block border-l-[3px] py-1.5 pl-3.5 text-base leading-snug ${spy.active === h.id ? "border-primary font-bold text-primary" : "border-transparent text-foreground/75 hover:text-foreground"}`}>{h.title}</a></li>)}</ul>
            </nav>
            <p className="mt-7 border-t border-border pt-4 font-serif text-xl font-bold">{questions ? t("People also ask", "Watu huuliza pia") : "More news"}</p>
            <div className="divide-y divide-border">{related.slice(0, 3).map((n) => <Link key={n.id} to={newsPath(n)} className="group flex gap-3 py-3"><NewsPicture item={n} className="h-16 w-20 shrink-0 rounded-md" /><span className="text-base font-bold leading-snug group-hover:text-primary">{n.title}</span></Link>)}</div>
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="mx-auto mt-14 max-w-6xl px-5">
          <h2 className="border-t-2 border-foreground pt-3 font-serif text-2xl font-bold">{questions ? t("More questions", "Maswali zaidi") : "Read next"}</h2>
          <div className="mt-5 hidden gap-7 sm:grid sm:grid-cols-3">{related.slice(0, 3).map((n) => <NewsTile key={n.id} item={n} />)}</div>
          <div className="divide-y divide-border sm:hidden">{related.slice(0, 4).map((n) => <NewsRow key={n.id} item={n} />)}</div>
        </section>
      )}
    </article>
  );
}
