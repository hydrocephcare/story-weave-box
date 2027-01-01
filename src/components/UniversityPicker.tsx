import { useEffect, useId, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type Place = { name: string; city: string; country: string; code: string };
const asked = new Map<string, Place[]>();
async function find(q: string, signal: AbortSignal): Promise<Place[]> {
  const key = q.toLowerCase(), have = asked.get(key);
  if (have) return have;
  const r = await fetch(`/api/institutions?q=${encodeURIComponent(q)}`, { signal });
  const items = r.ok ? ((await r.json()).items as Place[]) : [];
  if (items.length) asked.set(key, items);
  return items;
}

/** One box for any university or college in the world. Places are suggested while typing, and a name that is not suggested is kept as typed. */
export default function UniversityPicker({ id, value, onChange, onPlace, className, required }: {
  id?: string; value: string; onChange: (name: string) => void; onPlace?: (place: Place) => void; className?: string; required?: boolean;
}) {
  const own = useId(), box = id ?? own, list = `${box}-list`;
  const [places, setPlaces] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [on, setOn] = useState(-1);
  const typed = useRef(false);
  const q = value.trim();
  useEffect(() => {
    if (!typed.current || q.length < 3) { setPlaces([]); setBusy(false); return; }
    const stop = new AbortController();
    const t = window.setTimeout(() => {
      setBusy(true);
      find(q, stop.signal).then((p) => { setPlaces(p); setOn(-1); setBusy(false); }).catch(() => { if (!stop.signal.aborted) setBusy(false); });
    }, 300);
    return () => { window.clearTimeout(t); stop.abort(); };
  }, [q]);
  const take = (p: Place) => { typed.current = false; onChange(p.name); onPlace?.(p); setPlaces([]); setOpen(false); };
  const shown = open && places.length > 0;
  return (
    <div className="relative">
      <input id={box} value={value} required={required} autoComplete="off" role="combobox" aria-expanded={shown} aria-controls={list} aria-autocomplete="list"
        aria-activedescendant={on >= 0 ? `${list}-${on}` : undefined} placeholder="Start typing its name"
        onChange={(e) => { typed.current = true; setOpen(true); onChange(e.target.value); }}
        onFocus={() => setOpen(true)} onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!shown) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setOn((n) => (n + 1) % places.length); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setOn((n) => (n <= 0 ? places.length : n) - 1); }
          else if (e.key === "Enter" && on >= 0) { e.preventDefault(); take(places[on]); }
          else if (e.key === "Escape") setOpen(false);
        }}
        className={cn("min-h-11 w-full rounded-lg border border-border bg-background px-3 text-base", className)} />
      {busy && <Loader2 className="absolute right-3 top-3 h-5 w-5 animate-spin text-muted-foreground" aria-hidden />}
      {shown && (
        <ul id={list} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-lg border border-border bg-popover py-1 text-popover-foreground shadow-lg">
          {places.map((p, i) => (
            <li key={p.name + p.code} id={`${list}-${i}`} role="option" aria-selected={i === on} onMouseDown={(e) => { e.preventDefault(); take(p); }} className={cn("cursor-pointer px-3 py-2", i === on ? "bg-muted" : "hover:bg-muted")}>
              <span className="block text-[15px] font-semibold leading-snug">{p.name}</span>
              <span className="block text-[13px] text-muted-foreground">{[p.city, p.country].filter(Boolean).join(", ")}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
