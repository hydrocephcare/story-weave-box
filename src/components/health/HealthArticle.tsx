import { Fragment, useEffect, useMemo, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { BookOpen, ChevronDown, ChevronRight, ExternalLink } from "lucide-react";
import ContactBox, { ContactLine } from "@/components/health/ContactBox";
import HealthNow from "@/components/health/HealthNow";
import { Next, wrap } from "@/components/health/HealthShell";
import Latest from "@/components/health/Latest";
import ShareButtons from "@/components/ShareButtons";
import { conditionPath, linked } from "@/health/signPages.js";
import { useHealthPictures, type HealthPicture } from "@/health/pictures";
import { SOON } from "@/health/think.js";
import { useScrollSpy } from "@/hooks/useScrollSpy";
import { addressOf } from "@/lib/hosts.js";
import { updateMetaTags } from "@/lib/seo";
import { cn } from "@/lib/utils";

type Row = Record<string, string & number>;
type Block = { kind: string; text?: string; title?: string; items?: string[]; rows?: Row[] };
export type Article = { path: string; kind: string; name: string; short?: string; title: string; description: string; lead: string; level: number; ids: string[]; key: string[]; names: string[]; sections: { id: string; h: string; blocks: Block[] }[]; faq: { q: string; a: string }[]; sources: { name: string; url: string }[]; related: { to: string; name: string }[]; topic?: string; now?: string[]; likely?: { id: string; name: string; topic: string; slug: string }[]; condition?: { id: string; name: string; topic: string } | null; crumb: { to: string; label: string } };

/** How soon care is needed, in two or three words. Only an emergency has a colour. */
export const Soon = ({ level, className }: { level: number; className?: string }) => <span className={cn("inline-flex shrink-0 items-center whitespace-nowrap text-[0.875rem] font-bold", level === 3 ? "text-[#b3261e] dark:text-[#f8a9a1]" : "text-foreground/60", className)}>{SOON[level].short}</span>;

const textLink = "font-medium text-primary underline decoration-primary/35 underline-offset-[3px] hover:decoration-primary";
/** Text in which each disease or symptom that has a page is a link, the first time it is named. */
export function Words({ children, used }: { children: string; used: Set<string> }) {
  return <>{(linked(children, used) as (string | { to: string; text: string })[]).map((x, i) => (typeof x === "string" ? x : <Link key={i} to={x.to} className={textLink}>{x.text}</Link>))}</>;
}

function Draw({ b, used }: { b: Block; used: Set<string> }) {
  if (b.kind === "p") return <p><Words used={used}>{b.text!}</Words></p>;
  if (b.kind === "ul" || b.kind === "ol") { const List = b.kind; return <List>{b.items!.map((x) => <li key={x}><Words used={used}>{x}</Words></li>)}</List>; }
  if (b.kind === "urgent") return <div className="mt-6 border-l-[3px] border-[#b3261e] pl-5"><p className="font-bold text-[#b3261e] dark:text-[#f8a9a1]">{b.title}</p><ul className="mt-2">{b.items!.map((x) => <li key={x}>{x}</li>)}</ul></div>;
  if (b.kind === "signs") return <ul className="mt-5 !list-none !pl-0 sm:columns-2 sm:gap-x-10">{b.rows!.map((r) => <li key={r.name} className="!mt-0 flex break-inside-avoid items-baseline justify-between gap-4 border-b hx-line py-2.5 text-[1.0625rem] leading-snug"><Link to={r.to} className="font-semibold text-primary hover:underline">{r.name}</Link><span className="shrink-0 text-base text-foreground/60">{r.how}</span></li>)}</ul>;
  if (b.kind === "alike") return <div className="news-table"><table><thead><tr>{["Condition", "What is the same", "What points to it instead"].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{b.rows!.map((r) => <tr key={r.name}><td className="font-bold">{r.to ? <Link to={r.to} className="text-primary hover:underline">{r.name}</Link> : r.name}</td><td>{r.both}</td><td>{r.other}</td></tr>)}</tbody></table></div>;
  if (b.kind === "causes") return <div className="mt-6">{b.rows!.map((r) => (
    <section key={r.name} className="border-t hx-line py-6">
      <h3 className="!mt-0 !mb-2">{r.to ? <Link to={r.to} className="hover:text-primary hover:underline">{r.name}</Link> : r.name}</h3>
      <p>{r.what} {r.clue}</p>
      <p className="!mt-3"><strong>What is done:</strong> {r.plan}</p>
      {r.to && <Link to={r.to} className="mt-3 inline-flex items-center gap-1 text-base font-bold text-primary hover:underline">Read about {r.name}<ChevronRight className="h-4 w-4" aria-hidden /></Link>}
    </section>))}</div>;
  return null;
}

/** One part of the side column. */
export const Side = ({ title, children }: { title: string; children: ReactNode }) => <section className="border-t border-border pt-5"><h2 className="text-lg font-bold">{title}</h2><div className="mt-2.5 text-base leading-relaxed">{children}</div></section>;
/** Questions people ask next, each with its answer in reach. The answers are in the page from the start, for readers and search engines. */
export function Asked({ list, used = new Set() }: { list: { q: string; a: string }[]; used?: Set<string> }) {
  return <div className="divide-y divide-foreground/10 border-y hx-line">{list.map((f, i) => <details key={f.q} open={i === 0} className="group py-1"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3.5 text-[1.0625rem] font-bold hover:text-primary [&::-webkit-details-marker]:hidden"><h3 className="!m-0 !text-[1.125rem] !leading-snug">{f.q}</h3><ChevronDown className="h-5 w-5 shrink-0 text-primary transition-transform group-open:rotate-180" aria-hidden /></summary><p className="pb-5 pr-8 text-[1.0625rem] leading-relaxed text-foreground/85"><Words used={used}>{f.a}</Words></p></details>)}</div>;
}
/** The way to the full study notes of the same subject. The Back button returns to the same place on this page. */
export const ReadMore = ({ to, name, text = "The full notes on OmpathStudy, with pictures and practice questions" }: { to: string; name: string; text?: string }) => <a href={addressOf(to)} className="group my-10 flex items-center gap-4 rounded-2xl hx-soft px-5 py-5 no-underline sm:px-7"><BookOpen className="h-6 w-6 shrink-0 text-primary" aria-hidden /><span className="min-w-0 flex-1"><span className="hx block text-[1.125rem] leading-snug group-hover:text-primary sm:text-[1.25rem]">Read more on {name}</span><span className="mt-0.5 block text-base leading-snug text-foreground/65">{text}</span></span><ChevronRight className="h-5 w-5 shrink-0 text-primary transition-transform group-hover:translate-x-1" aria-hidden /></a>;

function Figure({ picture, cover = false }: { picture: HealthPicture; cover?: boolean }) {
  return <figure className={cover ? undefined : "my-9"}><img src={picture.src} srcSet={picture.srcSet} sizes={cover ? "(min-width: 1180px) 1116px, 100vw" : "(min-width: 1024px) 736px, 100vw"} alt={picture.caption} loading={cover ? "eager" : "lazy"} decoding="async" className={cn("w-full bg-muted object-cover", cover ? "aspect-[4/3] rounded-3xl sm:aspect-[21/9]" : "max-h-[30rem] rounded-[2rem]")} /><figcaption className="mt-2 text-[15px] leading-snug text-muted-foreground">{picture.caption} <a href={picture.page} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">Picture: {picture.credit}</a></figcaption></figure>;
}

/** The frame that every article of the health site shares with the question pages: title, short facts, text with the contents beside it. */
export function ReportFrame({ path, crumb, title, lead, meta, words, cover, side, heads, children, foot, about }: { path: string; crumb: { to: string; label: string }; title: string; lead: string; meta: { title: string; description: string }; words: number; cover?: HealthPicture; side?: ReactNode; heads: { id: string; h: string }[]; children: ReactNode; foot?: ReactNode; about: string }) {
  const spy = useScrollSpy(heads.map((h) => h.id)), url = addressOf(path);
  useEffect(() => { updateMetaTags({ title: meta.title, description: meta.description, url, type: "article" }); }, [meta.title, meta.description, url]);
  return (
    <article className="site-health">
      <header className={cn(wrap, "pt-6 sm:pt-9")}>
        <nav aria-label="You are here" className="flex flex-wrap items-center gap-1 text-base text-muted-foreground"><Link to="/health" className="hover:text-primary">Health</Link><ChevronRight className="h-4 w-4" aria-hidden /><Link to={crumb.to} className="font-bold text-primary hover:underline">{crumb.label}</Link></nav>
        <h1 className="hx mt-4 max-w-4xl text-balance text-[2.1rem] leading-[1.08] sm:text-[3.2rem]">{title}</h1>
        <p className="mt-4 max-w-3xl text-[1.125rem] leading-relaxed text-foreground/75 sm:text-[1.25rem]">{lead}</p>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pb-6"><p className="text-base text-muted-foreground"><strong className="text-foreground">OmpathStudy</strong><span aria-hidden> · </span>{Math.max(2, Math.round(words / 200))} min read<span aria-hidden> · </span><Link to="/how-we-write" className="font-bold text-primary hover:underline">How we check</Link></p><ShareButtons url={url} title={title} variant="full" /></div>
        {cover ? <Figure picture={cover} cover /> : <hr className="hx-line" />}
      </header>
      <div className={cn(wrap, "pt-9 sm:pt-12 lg:grid lg:grid-cols-[minmax(0,46rem)_18rem] lg:justify-between lg:gap-16")}>
        <div className="min-w-0">{children}<ContactBox about={about} className="mt-12" /></div>
        <aside className="hidden lg:block print:hidden"><div className="sticky top-24 max-h-[calc(100dvh-7rem)] space-y-7 overflow-y-auto pb-4 [scrollbar-width:thin]">
          <nav aria-label="On this page"><p className="text-lg font-bold">On this page</p><ul className="mt-2 border-l border-border">{heads.map((h) => <li key={h.id}><a href={`#${h.id}`} aria-current={spy.active === h.id ? "location" : undefined} className={cn("-ml-px block border-l-[3px] py-1.5 pl-3.5 text-base leading-snug", spy.active === h.id ? "border-primary font-bold text-primary" : "border-transparent text-foreground/75 hover:text-foreground")}>{h.h}</a></li>)}</ul></nav>
          {side}
        </div></aside>
      </div>
      {foot && <div className={cn(wrap, "pt-14")}>{foot}</div>}
      <div className="mt-14"><Next path={path} /></div>
    </article>
  );
}
export const InShort = ({ items }: { items: string[] }) => <section aria-label="In short" className="site-ink mb-10 rounded-3xl px-6 py-7 sm:px-9"><h2 className="hx text-[1.35rem]">In short</h2><ul className="mt-3 list-disc space-y-2.5 pl-5 marker:text-[#7fe3d3]">{items.map((k) => <li key={k} className="text-[1.0625rem] leading-relaxed">{k}</li>)}</ul></section>;
export const Notice = ({ sources }: { sources: { name: string; url: string }[] }) => (
  <>{sources.length > 0 && <section className="mt-12"><h2 className="hx text-[1.5rem]">Where the facts come from</h2><ul className="mt-3 space-y-2">{sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1.5 text-[1.0625rem] text-primary hover:underline">{s.name}<ExternalLink className="mt-1.5 h-3.5 w-3.5 shrink-0" aria-hidden /></a></li>)}</ul></section>}
    <p className="mt-8 border-l-[3px] border-primary pl-4 text-base leading-relaxed text-muted-foreground">This page is information. It does not replace a health worker who can examine you.</p></>
);

/** The page of a symptom or a condition, laid out like our question pages: the answer first, then every question with its own heading. */
export default function HealthArticle({ page }: { page: Article }) {
  const used = useMemo(() => new Set([page.path]), [page.path]), symptom = page.kind === "symptom";
  used.clear(); used.add(page.path);
  const pictures = useHealthPictures(page), [cover, ...inner] = pictures, n = page.sections.length, middle = Math.ceil(n / 2) - 1, name = page.short ?? page.name[0].toLowerCase() + page.name.slice(1);
  // the pictures stand after the second section and further down, never beside the consultant
  const after = inner.slice(0, 2).map((_, i) => (i ? Math.min(n - 1, middle + 2) : 1));
  const heads = [...page.sections.map((s) => ({ id: s.id, h: s.h })), { id: "questions", h: "Common questions" }];
  const words = JSON.stringify([page.sections, page.faq]).split(/\s+/).length;
  return (
    <ReportFrame path={page.path} crumb={page.crumb} title={page.name} lead={page.lead} meta={page} words={words} cover={cover} heads={heads} about={name}
      side={<>{page.related.length > 0 && <Side title={symptom ? "Searched together" : "Similar conditions"}><ul className="space-y-2">{page.related.slice(0, 6).map((r) => <li key={r.to}><Link to={r.to} className="leading-snug hover:text-primary hover:underline">{r.name}</Link></li>)}</ul></Side>}{symptom && <Side title="More than one symptom?"><Link to="/symptoms" state={{ ids: page.ids }} className="font-bold text-primary hover:underline">Check them together</Link></Side>}</>}
      foot={<Latest names={page.names} about={name} />}>
      <InShort items={page.key} />
      <HealthNow names={page.condition ? [page.condition.name] : page.now ?? []} />
      <div className="news-body">
        {page.sections.map((s, i) => <Fragment key={s.id}><section id={s.id} className="scroll-mt-24"><h2 className={i ? undefined : "!mt-0"}>{s.h}</h2>{s.blocks.map((b, k) => <Draw key={k} b={b} used={used} />)}</section>
          {after.includes(i) && inner[after.indexOf(i)] && <Figure picture={inner[after.indexOf(i)]} />}
          {i === middle && <ContactLine about={name} />}
          {s.id === "treatment" && page.topic && <ReadMore to={page.topic} name={name} />}</Fragment>)}
        <section id="questions" className="scroll-mt-24"><h2>Common questions</h2><Asked list={page.faq} used={used} /></section>
      </div>
      {symptom && (page.likely ?? []).some((c) => c.topic) && <section className="mt-12"><h2 className="hx text-[1.5rem]">Read more on the causes</h2><ul className="mt-3 divide-y divide-border border-y border-border">{page.likely!.filter((c) => c.topic).slice(0, 5).map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 py-3.5"><Link to={conditionPath(c)} className="text-lg font-bold hover:text-primary">{c.name}</Link><a href={addressOf(`/topic/${c.topic}`)} className="inline-flex items-center gap-0.5 text-base font-semibold text-primary hover:underline">OmpathStudy notes<ChevronRight className="h-4 w-4" aria-hidden /></a></li>)}</ul></section>}
      <Notice sources={page.sources} />
    </ReportFrame>
  );
}
