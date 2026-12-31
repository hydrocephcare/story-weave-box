import { startTransition, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, ChevronDown, GraduationCap } from "lucide-react";
import { chooseTrack, setHealthCourse, useHealthCourse, useTrack, type Track } from "@/lib/courseTrack";
import { HEALTH_COURSES } from "@/lib/courses.js";
import { SECTIONS } from "@/lib/sections";
import { hereSite } from "@/lib/here";
import { elsewhere } from "@/lib/hosts.js";

const LABELS: [Track, string, string][] = [["medicine", "Medicine", "MBChB, MBBS, MD"], ...SECTIONS.map((s) => [s.slug as Track, s.name, s.title] as [Track, string, string])];

/** One tap between the courses: the health courses, which share this site, and the paper sections (IT, Business...). The choice is remembered on this device and wins over the profile course. */
export default function TrackSwitch({ className = "", dark = true, onSwitch }: { className?: string; dark?: boolean; onSwitch?: () => void }) {
  const track = useTrack(), mine = useHealthCourse(), health = track === "medicine" ? HEALTH_COURSES.find((c) => c.slug === mine) : undefined;
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  // the menu and the page change in one transition: the old page stays on screen until the new one is ready, so nothing flashes or bounces back
  const go = (t: Track) => { setOpen(false); if (t === "medicine") setHealthCourse(""); if (t === track && !health) return;
    // a course with a site of its own opens there; this site stays on medicine
    const there = hereSite && t !== "medicine" ? elsewhere(hereSite, `/${t}`) : null;
    if (there) { window.location.assign(there); return; }
    startTransition(() => { chooseTrack(t); navigate(t === "medicine" ? "/" : `/${t}`); }); onSwitch?.(); };
  const goHealth = (slug: string) => { setOpen(false); chooseTrack("medicine"); setHealthCourse(slug); startTransition(() => navigate(`/course/${slug}`)); onSwitch?.(); };
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const current = LABELS.find(([t]) => t === track) ?? LABELS[0], label = health?.name ?? current[1];
  const row = (key: string, name: string, on: boolean, pick: () => void, sub = "") => <li key={key} role="option" aria-selected={on}><button type="button" onClick={pick} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition ${on ? "bg-primary/10" : "hover:bg-muted"}`}><span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-bold">{name}</span>{sub && <span className="block truncate text-xs text-muted-foreground">{sub}</span>}</span>{on && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden />}</button></li>;
  return (
    <div ref={ref} className={`relative inline-block ${className}`}>
      <button
        type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open} aria-label={`Course: ${label}`}
        className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-bold outline-none transition focus-visible:ring-2 ${dark ? "border-white/20 bg-white/10 text-white hover:bg-white/20 focus-visible:ring-white/50" : "border-border bg-background text-foreground hover:bg-muted focus-visible:ring-primary/40"}`}
      >
        <GraduationCap className="h-4 w-4 opacity-80" aria-hidden /> {label}
        <ChevronDown className={`h-3.5 w-3.5 opacity-70 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <ul role="listbox" aria-label="Choose a course" className="absolute left-0 top-full z-50 mt-2 max-h-[70vh] w-72 overflow-y-auto rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-2xl">
          {LABELS.slice(0, 2).map(([t, name, title]) => row(t, name, t === track && !health, () => go(t), title))}
          {HEALTH_COURSES.map((c) => row(c.slug, c.name, c === health, () => goHealth(c.slug)))}
          <li role="presentation" className="mx-3 mb-1 mt-2 border-t border-border pt-3 text-xs font-bold text-muted-foreground">Other courses</li>
          {LABELS.slice(2).map(([t, name, title]) => row(t, name, t === track, () => go(t), title))}
        </ul>
      )}
    </div>
  );
}
