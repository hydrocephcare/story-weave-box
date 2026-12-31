import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { NewsRow, NewsTile } from "@/components/news/NewsCard";
import { articlesOn } from "@/lib/healthNow.js";
import { QUESTIONS_CATEGORY, newsPath, useNews, type News } from "@/lib/news";
import { cn } from "@/lib/utils";

/** News, outbreak reports and answered questions about the subject of a page. It fills by itself as articles are published, and shows nothing when there is none. */
export default function Latest({ names, about, className = "", heading = "hx text-[1.5rem] leading-tight sm:text-[1.75rem]" }: { names: string[]; about: string; className?: string; heading?: string }) {
  const news = useNews(400), answers = useNews(1000, QUESTIONS_CATEGORY), key = names.join("|");
  const [reports, asked] = useMemo(() => [articlesOn(key.split("|"), news ?? []) as News[], articlesOn(key.split("|"), answers ?? []) as News[]], [key, news, answers]);
  if (!reports.length && !asked.length) return null;
  return (
    <section aria-label={`News and questions about ${about}`} className={cn("space-y-10", className)}>
      {reports.length > 0 && <div><h2 className={heading}>In the news: {about}</h2><div className="mt-5 hidden gap-6 sm:grid sm:grid-cols-3">{reports.slice(0, 3).map((n) => <NewsTile key={n.id} item={n} />)}</div><div className="mt-3 divide-y divide-border sm:hidden">{reports.slice(0, 3).map((n) => <NewsRow key={n.id} item={n} />)}</div></div>}
      {asked.length > 0 && <div><h2 className={heading}>Questions people ask</h2><ul className="mt-4 border-t hx-line">{asked.slice(0, 5).map((n) => <li key={n.id} className="border-b hx-line"><Link to={newsPath(n)} className="group flex items-center justify-between gap-5 py-4 text-[1.0625rem] font-bold leading-snug hover:text-primary">{n.title}<ArrowRight className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-1" aria-hidden /></Link></li>)}</ul></div>}
    </section>
  );
}
