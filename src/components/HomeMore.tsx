import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { NewsPicture } from "@/components/news/NewsCard";
import { supabase } from "@/integrations/supabase/client";
import { NOT_STORIES, QUESTIONS_CATEGORY, newsAge, newsPath, useNews } from "@/lib/news";
import { outbreaksNow } from "@/lib/healthNow.js";

const H2 = "hx text-[1.9rem] leading-tight sm:text-[2.75rem]", WRAP = "mx-auto w-full max-w-[1280px] px-5";
const All = ({ to, children }: { to: string; children: string }) => <Link to={to} className="inline-flex shrink-0 items-center gap-1.5 pb-1 text-base font-bold text-primary sm:text-lg">{children}<ArrowRight className="h-5 w-5" aria-hidden /></Link>;
const HEALTH = [["/symptoms", "Check symptoms", "Write what you feel and see what fits"], ["/conditions", "Conditions A to Z", "Causes, tests, treatment and prevention"], ["/medicines", "Medicines", "Side effects, and which ones clash"], ["/lab-results", "Test results", "What each number on the report means"], ["/first-aid", "First aid", "The first minutes, step by step"], ["/health-calculators", "Calculators", "BMI, blood pressure, sugar, due date"]] as const;

type Outbreak = { id: string; name: string[]; places: string[]; at: string };
/** Our health site on the home page: the newest answers, the tools, and what WHO reports now. It renews itself as the day's articles are published. */
export function HomeHealth() {
  const answers = useNews(60, QUESTIONS_CATEGORY), [now, setNow] = useState<Outbreak[]>([]);
  useEffect(() => { let on = true; void outbreaksNow().then((l: Outbreak[]) => { if (on) setNow(l.slice(0, 4)); }); return () => { on = false; }; }, []);
  const [first, ...rest] = answers ?? [];
  return (
    <section className={`${WRAP} pt-16 sm:pt-28`} aria-labelledby="home-health">
      <div className="flex items-end justify-between gap-6"><h2 id="home-health" className={H2}>What people are asking</h2><All to="/questions">All questions</All></div>
      {!answers && <div aria-hidden className="mt-7 grid animate-pulse gap-x-12 gap-y-6 motion-reduce:animate-none sm:mt-10 lg:grid-cols-2"><div className="aspect-[16/10] rounded-[2rem] bg-muted" /><div className="space-y-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-20 rounded-xl bg-muted" />)}</div></div>}
      {first && <div className="mt-7 grid gap-x-12 gap-y-6 sm:mt-10 lg:grid-cols-2">
        <Link to={newsPath(first)} className="group block"><div className="overflow-hidden rounded-[2rem]"><NewsPicture item={first} width={960} className="aspect-[16/10] w-full transition-transform duration-700 group-hover:scale-[1.03]" /></div><h3 className="hx mt-5 text-[1.5rem] leading-tight group-hover:text-primary sm:text-[1.9rem]">{first.title}</h3><p className="mt-2 line-clamp-2 text-lg leading-relaxed text-foreground/70">{first.meta_description}</p></Link>
        <ul className="self-start border-t hx-line">{rest.slice(0, 5).map((n) => <li key={n.id} className="border-b hx-line"><Link to={newsPath(n)} className="group flex items-center gap-5 py-4"><NewsPicture item={n} width={330} className="h-16 w-20 shrink-0 rounded-xl sm:h-20 sm:w-28" /><span className="text-[1.0625rem] font-bold leading-snug group-hover:text-primary sm:text-[1.2rem]">{n.title}</span></Link></li>)}</ul>
      </div>}
      <h2 className={`${H2} mt-16 sm:mt-24`}>Look after your health</h2>
      <ul className="mt-7 grid gap-x-14 sm:grid-cols-2 lg:grid-cols-3">{HEALTH.map(([to, name, what]) => <li key={to} className="border-b hx-line"><Link to={to} className="group flex items-center justify-between gap-4 py-5"><span><span className="hx block text-[1.3rem] leading-tight group-hover:text-primary">{name}</span><span className="mt-1 block text-base text-muted-foreground">{what}</span></span><ArrowRight className="h-5 w-5 shrink-0 text-primary transition-transform group-hover:translate-x-1.5" aria-hidden /></Link></li>)}</ul>
      {now.length > 0 && <div className="mt-9 flex flex-wrap items-baseline gap-x-8 gap-y-2 text-base"><p className="font-bold">Outbreaks now</p>{now.map((o) => <Link key={o.id} to={`/outbreaks#${o.id}`} className="hover:text-primary hover:underline">{o.name[0]}{o.places.length ? `, ${o.places[0]}` : ""} <span className="text-foreground/55">{newsAge(o.at)}</span></Link>)}</div>}
    </section>
  );
}

type Story = { id: string; title: string; slug: string; cover_image_url: string | null; meta_description: string | null };
/** Stories written by students. Nothing is shown when none can be read. */
export function HomeStories() {
  const [list, setList] = useState<Story[]>([]);
  useEffect(() => { let on = true; void supabase.from("stories").select("id,title,slug,cover_image_url,meta_description").eq("published", true).is("deleted_at", null).not("category", "in", NOT_STORIES).order("created_at", { ascending: false }).limit(12).then(({ data }) => { const seen = new Set<string>(); if (on) setList(((data ?? []) as Story[]).filter((s) => s.cover_image_url && !seen.has(s.cover_image_url) && seen.add(s.cover_image_url)).slice(0, 3)); }, () => undefined); return () => { on = false; }; }, []);
  if (!list.length) return null;
  return (
    <section className={`${WRAP} pt-16 sm:pt-28`} aria-labelledby="home-stories">
      <div className="flex items-end justify-between gap-6"><h2 id="home-stories" className={H2}>Stories from students</h2><All to="/stories">All stories</All></div>
      <ul className="mt-7 grid gap-8 sm:mt-10 sm:grid-cols-3">{list.map((s) => <li key={s.id}><Link to={`/stories/${s.slug}`} className="group block"><div className="overflow-hidden rounded-3xl"><img src={s.cover_image_url!} alt="" loading="lazy" decoding="async" className="aspect-[3/2] w-full bg-muted object-cover transition-transform duration-700 group-hover:scale-[1.03]" /></div><h3 className="hx mt-4 text-[1.3rem] leading-snug group-hover:text-primary">{s.title}</h3>{s.meta_description && <p className="mt-1.5 line-clamp-2 text-base leading-relaxed text-foreground/70">{s.meta_description}</p>}</Link></li>)}</ul>
    </section>
  );
}
