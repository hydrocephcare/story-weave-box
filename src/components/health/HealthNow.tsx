import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Radio } from "lucide-react";
import { newsAge, useNews } from "@/lib/news";
import { currentFor } from "@/lib/healthNow.js";

type NowItem = { title: string; at: string; to: string; who: boolean };
/** What is happening now with the disease of this page: WHO reports of the last 90 days and our newest news. Nothing is shown when there is none. */
export default function HealthNow({ names, className = "mb-9" }: { names: string[]; className?: string }) {
  const news = useNews(200), [list, setList] = useState<NowItem[]>([]), key = names.join("|");
  useEffect(() => { let on = true; void currentFor(key ? key.split("|") : [], news ?? []).then((l) => { if (on) setList(l); }); return () => { on = false; }; }, [key, news]);
  if (!list.length) return null;
  return (
    <aside aria-label="Happening now" className={`${className} rounded-xl bg-[hsl(var(--ink))] px-5 py-5 text-white dark:bg-white/[0.07]`}>
      <p className="flex items-center gap-2 text-[0.9375rem] font-bold text-[#7fe3d3]"><Radio className="h-4 w-4" aria-hidden />{names.length ? "Happening now" : "Outbreaks reported by WHO"}</p>
      <ul className="mt-2 divide-y divide-white/15">{list.map((n) => { const inner = <><span className="font-bold leading-snug group-hover:underline">{n.title}</span><span className="flex shrink-0 items-center gap-2 text-[0.875rem] text-white/70">{n.who && names.length ? "WHO, " : ""}{newsAge(n.at)}<ArrowRight className="h-4 w-4" aria-hidden /></span></>; return <li key={n.to}>{n.to.startsWith("http") ? <a href={n.to} target="_blank" rel="noopener noreferrer" className="group flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-2.5">{inner}</a> : <Link to={n.to} className="group flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-2.5">{inner}</Link>}</li>; })}</ul>
    </aside>
  );
}
