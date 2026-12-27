import { Link } from "react-router-dom";
import { SECTIONS } from "@/lib/news";

const TABS: string[][] = [["", "Latest", "/news"], ...Object.entries(SECTIONS as Record<string, string>).map(([k, v]) => [k, v, `/news?section=${k}`]), ["stories", "Student stories", "/stories"]];

/** The heading and the sections shared by the news pages and the student stories. */
export default function SectionTabs({ title, note, here = "" }: { title: string; note?: string; here?: string }) {
  return (
    <div className="mb-6 sm:mb-8">
      <h1 className="font-serif text-3xl font-bold sm:text-4xl">{title}</h1>
      {note && <p className="mt-1.5 text-lg text-foreground/75">{note}</p>}
      <nav aria-label="Sections" className="mt-4 flex gap-6 overflow-x-auto border-b border-border [scrollbar-width:none]">
        {TABS.map(([key, name, to]) => <Link key={to} to={to} aria-current={here === key ? "page" : undefined} className={`-mb-px whitespace-nowrap border-b-[3px] pb-2.5 text-[1.0625rem] font-bold ${here === key ? "border-primary text-primary" : "border-transparent text-foreground/70 hover:text-foreground"}`}>{name}</Link>)}
      </nav>
    </div>
  );
}
