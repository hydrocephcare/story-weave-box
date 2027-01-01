import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Bookmark, ChevronDown } from "lucide-react";
import { COUNTRIES, setCountry, useCountry } from "@/health/country";
import { pictureAt, sizesOf } from "@/components/news/NewsCard";
import { STAGES, change, setStage, toggleSaved, useMe, type Opportunity } from "@/next/data";
import { COURSES, KINDS, LEVELS, daysTo, isoDay, kindOf, leftLabel, levelsText, nextStep, pathOf, shortDate } from "@/next/rules.js";
import { countryOf } from "@/health/countries.js";
import { cn } from "@/lib/utils";

export const H2 = "hx text-[1.6rem] leading-tight sm:text-[2.1rem]";
export const placeOf = (o: Opportunity) => { const c = countryOf(o.country); return c.id && !o.place.includes(c.name) ? [o.place, c.name].filter(Boolean).join(", ") : o.place || (o.online ? "Online" : ""); };
/** What the photo shows, when its name says so in words. A file name or half a sentence is left out. */
export const captionOf = (o: Opportunity) => { const t = (o.image?.caption ?? "").replace(/_/g, " ").trim(); return /_/.test(o.image?.caption ?? "") || /\b(Dr|Mr|Mrs|Ms|Prof|St)\.?$|^(IMG|DSC|File)\b|^\w+ \d{1,2}, \d{4}\b/i.test(t) || t.length < 8 ? "" : t; };
export const Photo = ({ o, width = 500, className }: { o: Opportunity; width?: 330 | 500 | 960; className?: string }) => o.image ? <img src={pictureAt(o.image.url, width)} {...sizesOf(o.image.url, width)} onError={(e) => { const full = o.image!.url; e.currentTarget.removeAttribute("srcset"); if (e.currentTarget.src !== full) e.currentTarget.src = full; }} alt="" loading={width === 960 ? "eager" : "lazy"} decoding="async" className={cn("bg-muted object-cover", className)} /> : null;

/** The date to act on, as a leaf of a calendar. */
export function DateLeaf({ iso, className }: { iso: string; className?: string }) {
  const [day, month] = shortDate(iso).split(" ");
  return <span className={cn("flex w-14 flex-col items-center overflow-hidden rounded-xl bg-background text-foreground shadow-[0_2px_10px_rgb(0_0_0/0.18)]", className)}><span className="w-full bg-[hsl(var(--highlight))] py-0.5 text-center text-[0.8125rem] font-bold text-slate-900">{month}</span><span className="hx py-1 text-[1.5rem] leading-none tabular-nums">{day}</span></span>;
}
export function SaveButton({ slug, title, className, words }: { slug: string; title: string; className?: string; words?: boolean }) {
  const on = useMe().saved.includes(slug);
  return <button type="button" aria-pressed={on} aria-label={words ? undefined : `${on ? "Remove" : "Save"} ${title}`} onClick={() => toggleSaved(slug)} className={cn("inline-flex h-11 items-center justify-center gap-2 rounded-full font-bold transition-colors", words ? "bg-foreground/[0.07] px-5 hover:bg-foreground/[0.12]" : "w-11 bg-background text-foreground hover:bg-muted", className)}><Bookmark className={cn("h-5 w-5", on && "fill-current text-[#b45309] dark:text-[hsl(var(--highlight))]")} aria-hidden />{words && (on ? "Saved" : "Save")}</button>;
}

/** The reader notes how far an application is. It is kept on this device. */
export function StagePicker({ slug, title, className }: { slug: string; title: string; className?: string }) {
  const now = useMe().stage[slug] ?? "";
  return <span className={cn("relative inline-flex h-11 items-center rounded-full bg-foreground/[0.07] focus-within:ring-2 focus-within:ring-primary/40", className)}><select aria-label={`Your application: ${title}`} value={now} onChange={(e) => setStage(slug, e.target.value)} className="h-full w-full cursor-pointer appearance-none rounded-full bg-transparent pl-5 pr-10 text-base font-bold outline-none">{STAGES.map(([id, name]) => <option key={id} value={id} className="bg-background text-foreground">{name}</option>)}</select><ChevronDown className="pointer-events-none absolute right-4 h-4 w-4" aria-hidden /></span>;
}

/** Everything a reader needs to decide, without opening it: what, where, who, cost and the date to act on. */
export function Card({ o, fresh }: { o: Opportunity; fresh?: boolean }) {
  const today = isoDay(), step = nextStep(o, today), left = step ? daysTo(step.date, today) : null, soon = left !== null && left <= 14 && !(step as { opens?: boolean }).opens;
  return (
    <article className="group relative flex h-full flex-col">
      <div className="relative overflow-hidden rounded-2xl bg-[hsl(var(--ink))]">
        <Photo o={o} className="aspect-[3/2] w-full transition-transform duration-700 group-hover:scale-[1.03]" />
        {!o.image && <div className="flex aspect-[3/2] items-end p-5"><p className="hx text-[1.35rem] leading-tight text-white/90">{o.organiser}</p></div>}
        {step && <DateLeaf iso={step.date} className="absolute left-3 top-3" />}
      </div>
      <SaveButton slug={o.slug} title={o.title} className="absolute right-3 top-3 z-10" />
      <p className="mt-3.5 text-[0.9375rem] text-foreground/70"><span className="font-semibold text-foreground">{kindOf(o.kind).one}</span>{fresh && <span className="ml-2 rounded bg-primary/15 px-1.5 py-0.5 text-[0.8125rem] font-bold text-primary">New for you</span>}</p>
      <h3 className="hx mt-1 text-[1.2rem] leading-snug"><Link to={pathOf(o)} className="after:absolute after:inset-0 group-hover:underline underline-offset-4">{o.title}</Link></h3>
      <p className="mt-1.5 text-base text-foreground/75">{placeOf(o)}{o.online && !/online/i.test(o.place) && ", or online"}</p>
      <dl className="mt-auto space-y-1 pt-3 text-[0.9375rem] leading-snug">
        <div className="flex gap-2"><dt className="w-10 shrink-0 text-foreground/60">For</dt><dd>{levelsText(o)}</dd></div>
        <div className="flex gap-2"><dt className="w-10 shrink-0 text-foreground/60">Cost</dt><dd className={cn("line-clamp-2", o.free && "font-semibold text-primary")}>{o.cost || "See the page"}</dd></div>
        {step && <div className={cn("!mt-2.5 font-bold", soon && "text-[#b45309] dark:text-[hsl(var(--highlight))]")}>{step.label} {shortDate(step.date)}, {leftLabel(left!).toLowerCase()}</div>}
      </dl>
    </article>
  );
}
/** One line for lists beside something else. */
export function Row({ o }: { o: Opportunity }) {
  const today = isoDay(), step = nextStep(o, today);
  return <Link to={pathOf(o)} className="group flex items-center gap-4 py-3.5">{step && <DateLeaf iso={step.date} className="shrink-0 border hx-line shadow-none" />}<span className="min-w-0"><span className="hx line-clamp-2 block text-[1.0625rem] leading-snug group-hover:underline underline-offset-4">{o.title}</span><span className="mt-1 block text-[0.9375rem] text-foreground/70">{step ? `${step.label} ${shortDate(step.date)}` : kindOf(o.kind).one}. {placeOf(o)}</span></span></Link>;
}
export const Waiting = ({ n = 6 }: { n?: number }) => <div aria-hidden className="grid animate-pulse gap-x-6 gap-y-10 motion-reduce:animate-none sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: n }, (_, i) => <div key={i}><div className="aspect-[3/2] rounded-2xl bg-foreground/[0.07]" /><div className="mt-4 h-5 w-4/5 rounded bg-foreground/[0.07]" /><div className="mt-2.5 h-4 w-1/2 rounded bg-foreground/[0.07]" /></div>)}</div>;

function Blank({ value, onChange, label, after = "", children }: { value: string; onChange: (v: string) => void; label: string; after?: string; children: { value: string; name: string }[] }) {
  const shown = children.find((c) => c.value === value)?.name ?? children[0].name;
  return (
    <span className="whitespace-nowrap"><span className="relative inline-flex items-baseline border-b-[3px] border-[hsl(var(--highlight))] focus-within:bg-[hsl(var(--highlight)/0.18)] hover:bg-[hsl(var(--highlight)/0.12)]">
      <span aria-hidden>{shown}</span><ChevronDown className="ml-1 h-[0.7em] w-[0.7em] self-center opacity-60" aria-hidden />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 w-full cursor-pointer appearance-none text-base opacity-0">{children.map((c) => <option key={c.value} value={c.value} className="text-slate-900">{c.name}</option>)}</select>
    </span>{after}</span>
  );
}
/** The reader says who they are in one sentence, and the whole site answers to it. */
export function Sentence({ kind, setKind, className }: { kind: string; setKind: (k: string) => void; className?: string }) {
  const m = useMe(), c = useCountry();
  return (
    <p className={cn("hx leading-[1.45]", className)}>
      I study or work in <Blank after="," label="Your course" value={m.course} onChange={(course) => change({ course })}>{[{ value: "", name: "any health course" }, ...COURSES.map((x) => ({ value: x.id, name: x.name.toLowerCase() }))]}</Blank> my level is <Blank after="," label="Your level" value={m.level} onChange={(level) => change({ level })}>{[{ value: "", name: "any level" }, ...LEVELS.map((x) => ({ value: x.id, name: x.name.toLowerCase() }))]}</Blank> I live in <Blank label="Your country" value={c.id} onChange={setCountry}>{[{ value: "", name: "another country" }, ...COUNTRIES.map((x) => ({ value: x.id, name: x.name }))]}</Blank> and I am looking for <Blank after="." label="What you are looking for" value={kind} onChange={setKind}>{[{ value: "", name: "anything open" }, ...KINDS.map((k) => ({ value: k.id, name: k.many.toLowerCase() }))]}</Blank>
    </p>
  );
}

const week = (iso: string) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
export const weekOf = (o: Opportunity, today: string) => { const s = nextStep(o, today); return s ? week(s.date) : ""; };
/** The coming weeks as a row of columns: the taller the column, the more has to be done in that week. A tap shows only that week. */
export function Weeks({ list, picked, pick }: { list: Opportunity[]; picked: string; pick: (w: string) => void }) {
  const today = isoDay();
  const weeks = useMemo(() => { const first = week(today); return Array.from({ length: 12 }, (_, i) => { const d = new Date(`${first}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + i * 7); const id = d.toISOString().slice(0, 10); return { id, n: list.filter((o) => weekOf(o, today) === id).length }; }); }, [list, today]);
  const most = Math.max(1, ...weeks.map((w) => w.n));
  return (
    <div className="-mx-5 overflow-x-auto px-5 [scrollbar-width:none]"><ol className="flex min-w-[44rem] items-end gap-2">{weeks.map((w, i) => {
      const [day, month] = shortDate(w.id).split(" "), on = picked === w.id, head = i === 0 || Number(day) <= 7;
      return <li key={w.id} className="flex-1"><button type="button" disabled={!w.n} aria-pressed={on} aria-label={`Week of ${shortDate(w.id)}: ${w.n} dates`} onClick={() => pick(on ? "" : w.id)} className="group flex w-full flex-col items-stretch text-center disabled:cursor-default">
        <span className={cn("hx mb-1.5 text-[1.0625rem] tabular-nums", !w.n && "opacity-0")}>{w.n}</span>
        <span style={{ height: `${w.n ? 14 + (w.n / most) * 74 : 4}px` }} className={cn("rounded-md transition-colors", on ? "bg-[hsl(var(--highlight))]" : w.n ? "bg-white/35 group-hover:bg-white/60" : "bg-white/10")} />
        <span className={cn("mt-2 text-[0.875rem] tabular-nums", on ? "font-bold text-white" : "text-white/70")}>{i === 0 ? "Now" : head ? `${day} ${month}` : day}</span>
      </button></li>; })}</ol></div>
  );
}
