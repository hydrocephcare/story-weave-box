import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { iconFor } from "@/components/UnitTile";
import { monthName, slotName, type UnitExams } from "@/lib/examItems";

/** "Sat in November" with how soon that comes round, only when a paper gives its month. */
export const whenText = (u: UnitExams) => (u.next ? `${slotName(u.next.slot)} was sat in ${monthName(u.next.from)}${u.next.from.year ? ` ${u.next.from.year}` : ""}` : "");
const soon = (u: UnitExams) => (!u.next || u.next.days > 60 ? "" : u.next.days <= 7 ? "Around now" : u.next.days < 14 ? "Next week or so" : `In about ${Math.round(u.next.days / 7)} weeks`);

/** One unit with the exams we have for it. */
export default function UnitExamRow({ unit, year, dark = false }: { unit: UnitExams; year: number | null; dark?: boolean }) {
  const Icon = iconFor(unit.unit), near = year ? soon(unit) : "", when = year ? whenText(unit) : "";
  const have = unit.cuts.length ? unit.cuts.map(slotName).join(", ") : unit.real ? `${unit.real} past ${unit.real === 1 ? "paper" : "papers"}` : `${unit.items.length} practice ${unit.items.length === 1 ? "set" : "sets"}`;
  return (
    <li className={`border-b ${dark ? "border-white/15" : "border-border/70"}`}>
      <Link to={`/exam-revision?${year ? `year=${year}&` : ""}unit=${encodeURIComponent(unit.unit)}`} className="group flex items-center gap-4 py-3.5">
        {!dark && <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="h-6 w-6" aria-hidden /></span>}
        <span className="min-w-0 flex-1">
          <span className={`block text-base font-bold leading-snug ${dark ? "group-hover:text-[hsl(var(--highlight))]" : "group-hover:text-primary"}`}>{unit.unit}</span>
          <span className={`mt-0.5 block text-sm ${dark ? "text-white/70" : "text-muted-foreground"}`}>{have}</span>
          {when && !dark && <span className="block text-sm text-muted-foreground">{when}</span>}
        </span>
        {near && <span className={`shrink-0 text-sm font-bold ${dark ? "text-[hsl(var(--highlight))]" : "text-primary"}`}>{near}</span>}
        <ArrowRight className={`h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 ${dark ? "text-white/40" : "text-muted-foreground/50"}`} aria-hidden />
      </Link>
    </li>
  );
}
