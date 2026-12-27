import { Link } from "react-router-dom";

const TABS = [["news", "News", "/news"], ["stories", "Stories", "/stories"]] as const;

/** The heading shared by the news page and the student stories: two sections, each a large title. */
export default function SectionTabs({ here, children }: { here: "news" | "stories"; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-b border-border sm:mb-8">
      <h1 className="sr-only">{here === "news" ? "Health news" : "Student stories"}</h1>
      <nav aria-label="News and stories" className="flex gap-7 sm:gap-9">
        {TABS.map(([key, name, to]) => (
          <Link key={key} to={to} aria-current={here === key ? "page" : undefined} className={`-mb-px border-b-4 pb-2.5 font-serif text-3xl font-bold sm:text-4xl ${here === key ? "border-primary text-foreground" : "border-transparent text-foreground/45 hover:text-foreground"}`}>{name}</Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
