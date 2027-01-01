import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import type { Picture } from "@/lib/pictures";
import PictureThumb from "@/components/PictureThumb";
import { cn } from "@/lib/utils";

/** One line of a list anywhere on the site: its own picture, the full title, what it is. */
export default function PictureRow({ to, title, detail, picture = null, iconFrom, cover, end, className }: { to: string; title: string; detail?: ReactNode; picture?: Picture | null; iconFrom?: string; /** stands in place of the small picture */ cover?: ReactNode; end?: ReactNode; className?: string }) {
  return (
    <Link to={to} className={cn("group flex h-full items-center gap-3.5 border-b border-border py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary", className)}>
      {cover ?? <PictureThumb picture={picture} title={iconFrom ?? title} className="h-14 w-14" />}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-snug text-foreground group-hover:text-primary">{title}</span>
        {detail && <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{detail}</span>}
      </span>
      {end ?? <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden />}
    </Link>
  );
}

export const rowGrid = "grid gap-x-10 md:grid-cols-2";

/** Plain underlined choices with how many each holds. A choice with nothing in it is left out. */
export function CountTabs<T extends string>({ tabs, value, onChange, label }: { tabs: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="-mx-5 flex overflow-x-auto border-b border-border px-5 sm:mx-0 sm:px-0" style={{ scrollbarWidth: "none" }}>
      {tabs.filter((t) => t.count !== 0 || t.value === value).map((t) => (
        <button key={t.value} type="button" aria-pressed={t.value === value} onClick={() => onChange(t.value)} className={cn("-mb-px shrink-0 whitespace-nowrap border-b-[3px] px-3.5 pb-2.5 pt-2 text-sm font-semibold transition-colors first:pl-0", t.value === value ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
          {t.label}{t.count !== undefined && <span className="ml-1.5 font-normal text-muted-foreground">{t.count.toLocaleString()}</span>}
        </button>
      ))}
    </div>
  );
}

export const MoreButton = ({ left, onClick }: { left: number; onClick: () => void }) => left > 0
  ? <div className="mt-8 text-center"><button type="button" onClick={onClick} className="rounded-full border border-border px-6 py-2.5 text-sm font-semibold hover:border-primary hover:text-primary">Show more <span className="font-normal text-muted-foreground">({left.toLocaleString()} left)</span></button></div>
  : null;
