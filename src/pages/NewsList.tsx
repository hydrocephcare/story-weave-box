import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import SectionTabs from "@/components/news/SectionTabs";
import { NewsRow } from "@/components/news/NewsCard";
import { SECTIONS, useNews, type SectionKey } from "@/lib/news";
import { SITE_URL, updateMetaTags } from "@/lib/seo";

const ABOUT: Record<string, string> = {
  all: "Every report and guide, newest first.",
  kenya: "Outbreaks, hospitals, health policy and prevention in Kenya.",
  africa: "What is happening across the continent and why it matters here.",
  world: "Global health events, explained for readers in Kenya.",
  training: "Medical schools, entry requirements, internship, licensing and careers.",
};

/** All reports, by section, with a search. */
export default function NewsList() {
  const [params] = useSearchParams();
  const news = useNews(400);
  const [term, setTerm] = useState("");
  const [count, setCount] = useState(20);
  const asked = params.get("section") as SectionKey | null;
  const section = asked && SECTIONS[asked] ? asked : null;
  const heading = section ? (section === "training" ? "Medical training" : `Health news: ${SECTIONS[section]}`) : "Health news";
  useEffect(() => { updateMetaTags({ title: `${heading} | OmpathStudy`, description: ABOUT[section ?? "all"], url: `${SITE_URL}/news${section ? `?section=${section}` : "?section=all"}`, type: "website" }); setCount(20); }, [section, heading]);
  const list = useMemo(() => {
    const words = term.toLowerCase().split(/\s+/).filter(Boolean);
    return (news ?? []).filter((n) => (!section || n.info.section === section) && words.every((w) => `${n.title} ${n.meta_description} ${n.info.key.join(" ")}`.toLowerCase().includes(w)));
  }, [news, section, term]);
  return (
    <div className="mx-auto max-w-6xl px-5 py-7 sm:py-9">
      <SectionTabs title={heading} note={ABOUT[section ?? "all"]} here={section ?? "all"} />
      <label className="mt-5 flex w-full items-center gap-2 rounded-xl border border-border px-3.5 focus-within:border-primary sm:w-80"><Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden /><input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search health news" aria-label="Search health news" className="w-full bg-transparent py-2.5 text-base focus:outline-none" /></label>
      {news === null ? <div className="space-y-5 py-6">{[0, 1, 2, 3].map((i) => <div key={i} className="h-28 animate-pulse rounded-lg bg-muted" />)}</div>
        : list.length ? <div className="divide-y divide-border">{list.slice(0, count).map((n) => <NewsRow key={n.id} item={n} summary />)}</div>
          : <p className="py-14 text-center text-lg text-muted-foreground">Nothing found. Try another word, or <Link to="/news?section=all" onClick={() => setTerm("")} className="font-bold text-primary hover:underline">see everything</Link>.</p>}
      {list.length > count && <button type="button" onClick={() => setCount((c) => c + 20)} className="mt-6 rounded-xl border border-border px-5 py-2.5 font-bold hover:border-primary hover:text-primary">Show more</button>}
    </div>
  );
}
