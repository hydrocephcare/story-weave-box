import { useState } from "react";
import { Link } from "react-router-dom";
import AskBoard from "@/components/health/AskBoard";
import { KISWAHILI_CATEGORY, QUESTIONS_CATEGORY, useNews, type News } from "@/lib/news";
import { cn } from "@/lib/utils";

/** Subjects take turns, so that one outbreak does not fill the whole list. */
export const mixed = (list: News[], n: number) => { const seen = new Set<string>(), first = list.filter((x) => !seen.has(x.info.about) && seen.add(x.info.about)); return [...first, ...list.filter((x) => !first.includes(x))].slice(0, n); };

/** The questions people ask now, on the home page, each with its answer beside it. Nothing is shown until there are enough. */
export default function HomeQuestions() {
  const all = useNews(60, QUESTIONS_CATEGORY), sw = useNews(12, KISWAHILI_CATEGORY);
  const lists: [string, string, News[]][] = ([
    ["everyone", "Everyone asks", mixed((all ?? []).filter((n) => n.info.group !== "medics"), 5)],
    ["medics", "Medics ask", mixed((all ?? []).filter((n) => n.info.group === "medics"), 5)],
    ["sw", "Kiswahili", mixed(sw ?? [], 5)],
  ] as [string, string, News[]][]).filter(([, , l]) => l.length >= 3);
  const [picked, setPicked] = useState("");
  const now = lists.find(([k]) => k === picked) ?? lists[0];
  if (!now) return null;
  return (
    <section className="mx-auto max-w-6xl px-5 pt-14 sm:pt-20" aria-labelledby="home-questions">
      <h2 id="home-questions" className="text-balance font-serif text-[2rem] font-bold leading-tight sm:text-[2.75rem]">Ask, and get the answer first</h2>
      <div className="mb-6 mt-4 flex flex-wrap items-center gap-x-7 gap-y-3">
        {lists.length > 1 && lists.map(([k, name]) => <button key={k} type="button" aria-pressed={now[0] === k} onClick={() => setPicked(k)} className={cn("border-b-[3px] pb-1 text-lg font-bold", now[0] === k ? "border-primary" : "border-transparent text-foreground/60 hover:text-foreground")}>{name}</button>)}
        <Link to={now[0] === "medics" ? "/questions?about=medics" : now[0] === "sw" ? "/maswali" : "/questions"} className="text-base font-bold text-primary hover:underline sm:ml-auto">All questions</Link>
      </div>
      <AskBoard key={now[0]} items={now[2]} level={3} />
    </section>
  );
}
