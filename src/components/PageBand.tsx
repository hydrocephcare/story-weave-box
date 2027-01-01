import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCampusPlan } from "@/lib/campus";

type Crumb = { label: string; to?: string };
type Tab = { value: number | null; label: string; count?: ReactNode };

/** The dark band that opens Notes, MCQs and Past papers: where you are, what the page is, its search box, and the years along the bottom edge. */
export default function PageBand({ crumbs: trail, title, lead, search, tabs: given, tab, onTab, tabsLabel = "Year", aside, photo, links, here }: {
  crumbs?: Crumb[]; title: string; lead?: ReactNode;
  search?: { value: string; onChange: (v: string) => void; placeholder: string; id?: string; inputRef?: RefObject<HTMLInputElement> };
  tabs?: Tab[]; tab?: number | null; onTab?: (v: number | null) => void; tabsLabel?: string;
  aside?: ReactNode; photo?: string;
  /** neighbouring pages along the bottom edge, in place of tabs */ links?: { to: string; label: string }[]; here?: string;
}) {
  // years mean something only to a reader who follows a course plan we hold
  const plan = useCampusPlan();
  const tabs = plan || tabsLabel !== "Year" ? given : undefined, crumbs = plan ? trail : trail?.filter((c) => !/^Year \d/.test(c.label));
  // on a phone the tabs run off the edge: bring the chosen one into view
  const strip = useRef<any>(null);
  useEffect(() => {
    const box = strip.current as HTMLElement | null, on = box?.querySelector<HTMLElement>('[aria-pressed="true"],[aria-current="page"]');
    if (box && on && box.scrollWidth > box.clientWidth) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
  }, [tab, tabs?.length, here]);
  return (
    <header className="relative overflow-hidden bg-[hsl(var(--ink))] text-white">
      {photo && <>
        <img src={photo} alt="" className="absolute inset-y-0 right-0 hidden h-full w-1/2 object-cover opacity-50 md:block" />
        <span className="absolute inset-y-0 right-0 hidden w-1/2 bg-gradient-to-r from-[hsl(var(--ink))] to-transparent md:block" aria-hidden />
      </>}
      <div className="relative mx-auto max-w-6xl px-5 pt-6 sm:pt-8">
        {!!crumbs?.length && (
          <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1 text-sm text-white/70">
            {crumbs.map((c, i) => <span key={c.label} className="inline-flex items-center gap-1">{i > 0 && <ChevronRight className="h-3.5 w-3.5 text-white/40" aria-hidden />}{c.to ? <Link to={c.to} className="hover:text-white hover:underline">{c.label}</Link> : <span className="text-white">{c.label}</span>}</span>)}
          </nav>
        )}
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div className="min-w-0 max-w-2xl">
            <h1 className="font-serif text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{title}</h1>
            {lead && <p className="mt-1.5 text-[15px] leading-relaxed text-white/75">{lead}</p>}
          </div>
          {aside}
        </div>
        {search && (
          <label className="mt-5 flex h-12 max-w-2xl items-center rounded-xl bg-white text-slate-900 focus-within:ring-2 focus-within:ring-[hsl(var(--highlight))]">
            <Search className="ml-4 h-5 w-5 shrink-0 text-slate-500" aria-hidden />
            <input id={search.id} ref={search.inputRef} value={search.value} onChange={(e) => search.onChange(e.target.value)} placeholder={search.placeholder} aria-label={search.placeholder} className="h-full min-w-0 flex-1 bg-transparent px-3 text-[15px] placeholder:text-slate-500 focus:outline-none" />
            {search.value && <button type="button" onClick={() => search.onChange("")} aria-label="Clear search" className="mr-2 rounded-md p-2 text-slate-500 hover:text-slate-900"><X className="h-4 w-4" /></button>}
          </label>
        )}
        {tabs && onTab
          ? <div ref={strip} className="relative -mx-5 mt-4 flex overflow-x-auto px-5 sm:mx-0 sm:px-0" style={{ scrollbarWidth: "none" }} role="group" aria-label={tabsLabel}>
              {tabs.map((t) => <button key={t.label} type="button" aria-pressed={tab === t.value} onClick={() => onTab(t.value)} className={cn("shrink-0 border-b-[3px] px-3.5 pb-2.5 pt-2 text-sm font-semibold transition-colors sm:px-4", tab === t.value ? "border-[hsl(var(--highlight))] text-white" : "border-transparent text-white/70 hover:text-white")}>{t.label}{t.count !== undefined && <span className="ml-1.5 font-normal opacity-70">{t.count}</span>}</button>)}
            </div>
          : links
          ? <nav ref={strip} className="relative -mx-5 mt-4 flex overflow-x-auto px-5 sm:mx-0 sm:px-0" style={{ scrollbarWidth: "none" }} aria-label="My study pages">
              {links.map((l) => <Link key={l.to} to={l.to} aria-current={l.to === here ? "page" : undefined} className={cn("shrink-0 border-b-[3px] px-3.5 pb-2.5 pt-2 text-sm font-semibold transition-colors sm:px-4", l.to === here ? "border-[hsl(var(--highlight))] text-white" : "border-transparent text-white/70 hover:text-white")}>{l.label}</Link>)}
            </nav>
          : <div className="h-6 sm:h-8" />}
      </div>
    </header>
  );
}
