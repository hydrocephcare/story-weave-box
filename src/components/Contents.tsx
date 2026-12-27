import { useState } from "react";
import { ChevronDown } from "lucide-react";

type Item = { id: string; t: string };
const FEW = 6;

/** "On this page" for phones and tablets, where there is no side column. */
export default function Contents({ items, className = "" }: { items: Item[]; className?: string }) {
  const [all, setAll] = useState(false);
  if (items.length < 3) return null;
  const shown = all ? items : items.slice(0, FEW);
  return (
    <nav aria-label="On this page" className={`rounded-xl bg-muted/60 px-5 py-5 sm:px-7 print:hidden lg:hidden ${className}`}>
      <p className="font-serif text-xl font-bold">On this page</p>
      <ol className="mt-2.5 gap-x-10 sm:columns-2">
        {shown.map((x, i) => (
          <li key={x.id} className="break-inside-avoid">
            <a href={`#${x.id}`} className="flex gap-3 py-1.5 text-[17px] leading-snug text-foreground/85 hover:text-primary"><span className="w-6 shrink-0 text-right tabular-nums text-muted-foreground">{i + 1}</span><span>{x.t}</span></a>
          </li>
        ))}
      </ol>
      {items.length > FEW && <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="mt-3 inline-flex items-center gap-1.5 text-base font-bold text-primary hover:underline">{all ? "Show fewer" : `Show all ${items.length} sections`}<ChevronDown className={`h-4 w-4 transition-transform ${all ? "rotate-180" : ""}`} aria-hidden /></button>}
    </nav>
  );
}
