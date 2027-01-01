import { forReader } from "@/lib/campus";
import { Link, useLocation } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { buildBlogPath, getContentKind, type Article } from "@/lib/store";
import { unitLabel } from "@/lib/unitGroups";
import { cleanTitle } from "@/components/NoteRow";

/** One note in a list: the title in full, a line on what it covers, then its kind, unit and date. */
export default function NoteItem({ article, showUnit = true }: { article: Article; showUnit?: boolean }) {
  const location = useLocation();
  const kind = getContentKind(article.title, article.category, article.content_kind || "");
  const about = forReader((article.meta_description || "").replace(/\s+/g, " ").trim());
  const date = new Date(article.updated_at || article.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return (
    <li className="border-b border-border/70">
      <Link to={buildBlogPath(article)} state={{ from: `${location.pathname}${location.search}` }} className="group flex items-center gap-4 py-4">
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold leading-snug group-hover:text-primary">{cleanTitle(article.title)}</span>
          {about && <span className="mt-1 line-clamp-1 text-sm text-muted-foreground">{about}</span>}
          <span className="mt-1 block text-[13px] text-muted-foreground">{kind !== "Notes" && <><b className="font-semibold text-primary">{kind}</b> · </>}{showUnit && <>{unitLabel(article.category)} · </>}{date}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/50 group-hover:text-primary" aria-hidden />
      </Link>
    </li>
  );
}
