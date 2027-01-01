import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Camera, ImageUp, RotateCw, Undo2, X } from "lucide-react";
import HealthShell, { Part, quiet, solid, wrap } from "@/components/health/HealthShell";
import NoteResult, { type Note } from "@/components/health/NoteResult";
import { SHORTHAND, SHORTHAND_GROUPS, decode } from "@/health/shorthand.js";
import { NOTE_FAQ } from "@/health/noteFaq.js";
import { openPhoto, readyToSend, turnCover, turned, type Cover } from "@/lib/notePhoto";
import { signInAt, useMember } from "@/lib/member";
import { cn } from "@/lib/utils";

const STEPS = ["Finding the lines", "Reading every word", "Reading it a second time", "Comparing the two readings", "Putting it in plain words"];

/** How many papers a guest can have read before we ask them to sign in. */
const FREE = 3;
const readKept = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* a closed storage only means no count */ } };

/** A photo of a prescription or of doctor's notes in, plain words out. Names can be covered with a finger before the photo is sent. */
export default function ReadPrescription() {
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null), [view, setView] = useState(""), [covers, setCovers] = useState<Cover[]>([]), [draft, setDraft] = useState<Cover | null>(null);
  const [busy, setBusy] = useState(false), [step, setStep] = useState(0), [error, setError] = useState(""), [note, setNote] = useState<Note | null>(null), [typed, setTyped] = useState("");
  const member = useMember(), start = useRef<{ x: number; y: number } | null>(null), answer = useRef<HTMLDivElement>(null), stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => { if (!busy) return; setStep(0); const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 5000); return () => clearInterval(t); }, [busy]);
  const show = (c: HTMLCanvasElement | null) => { setPhoto(c); setView(c ? c.toDataURL("image/jpeg", 0.8) : ""); };
  const choose = async (file?: File | null) => { if (!file) return; setError(""); setNote(null); setCovers([]); try { show(await openPhoto(file)); } catch (e) { show(null); setError(e instanceof Error ? e.message : "This picture cannot be opened."); } };
  const clear = () => { stop.current?.abort(); show(null); setCovers([]); setNote(null); setError(""); setBusy(false); };
  const at = (e: PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(), in01 = (v: number) => Math.min(1, Math.max(0, v)); return { x: in01((e.clientX - r.left) / r.width), y: in01((e.clientY - r.top) / r.height) }; };
  const boxTo = (p: { x: number; y: number }): Cover => { const s = start.current!; return { x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) }; };
  const read = async () => {
    if (!photo || busy) return;
    const used = Number(readKept("ompath:papers-read") || 0);
    if (!member && used >= FREE) { setError("full"); return; }
    setBusy(true); setError(""); const c = new AbortController(); stop.current = c; const late = setTimeout(() => c.abort(), 100_000);
    try {
      const r = await fetch("/api/read-note", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ image: readyToSend(photo, covers), mime: "image/jpeg" }), signal: c.signal }), a = await r.json().catch(() => ({}));
      if (stop.current !== c) return;
      if (!r.ok || !a.result) throw new Error(a.error || "The reader did not answer. Please try again in a few minutes.");
      keep("ompath:papers-read", String(used + 1)); setNote(a.result as Note); requestAnimationFrame(() => answer.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) { if (stop.current === c) setError(c.signal.aborted ? "That took too long. Please try again." : e instanceof Error ? e.message : "Please try again."); }
    clearTimeout(late); if (stop.current === c) setBusy(false);
  };
  const found = typed.trim() ? decode(typed) : [];
  return (
    <HealthShell path="/read-prescription" about="my prescription" title="What did the doctor write?" lead={photo ? undefined : "Take a photo of a prescription, a clinic book or a lab report. You get the illness, each medicine and how to take it, in plain words."} hero={photo ? undefined :
      <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void choose(e.dataTransfer.files[0]); }} className="max-w-3xl rounded-xl border-2 border-dashed border-white/30 px-5 py-7 sm:px-8">
        <div className="flex flex-wrap gap-3">
          <label className="inline-flex h-12 cursor-pointer items-center gap-2.5 rounded-lg bg-white px-6 text-[1.0625rem] font-bold text-[#0b3b37] focus-within:ring-2 focus-within:ring-white focus-within:ring-offset-2 focus-within:ring-offset-[hsl(var(--ink))]"><Camera className="h-5 w-5" aria-hidden />Take a photo<input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} /></label>
          <label className="inline-flex h-12 cursor-pointer items-center gap-2.5 rounded-lg bg-white/15 px-6 text-[1.0625rem] font-bold text-white focus-within:ring-2 focus-within:ring-white"><ImageUp className="h-5 w-5" aria-hidden />Choose a picture<input type="file" accept="image/*" className="sr-only" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} /></label>
        </div>
        <p className="mt-4 text-base text-white/80">Lay the paper flat in daylight and get all of it in the picture. You can cover your name in the next step.</p>
        {error && <p role="alert" className="mt-4 font-bold text-[#ffd18a]">{error}</p>}
      </div>}>
      {photo && <div className={cn(wrap, "grid gap-x-12 gap-y-8 py-9 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]")}>
        <div className="lg:sticky lg:top-24 lg:self-start">
          <div className="relative touch-none select-none overflow-hidden rounded-xl border hx-line" style={{ cursor: note || busy ? "default" : "crosshair" }}
            onPointerDown={(e) => { if (note || busy) return; e.currentTarget.setPointerCapture(e.pointerId); start.current = at(e); }} onPointerMove={(e) => { if (start.current) setDraft(boxTo(at(e))); }}
            onPointerUp={(e) => { if (!start.current) return; const b = boxTo(at(e)); start.current = null; setDraft(null); if (b.w > 0.02 && b.h > 0.008) setCovers((c) => [...c, b]); }} onPointerCancel={() => { start.current = null; setDraft(null); }}>
            <img src={view} alt="Your photo" draggable={false} className="block w-full" />
            {[...covers, ...(draft ? [draft] : [])].map((b, i) => <span key={i} className="absolute bg-black" style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` }} />)}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {!note && <><button type="button" disabled={busy} className={quiet} onClick={() => { show(turned(photo)); setCovers((c) => c.map(turnCover)); }}><RotateCw className="h-4 w-4" aria-hidden />Turn</button>{covers.length > 0 && <button type="button" disabled={busy} className={quiet} onClick={() => setCovers((c) => c.slice(0, -1))}><Undo2 className="h-4 w-4" aria-hidden />Uncover</button>}</>}
            <button type="button" className={quiet} onClick={clear}><X className="h-4 w-4" aria-hidden />{note ? "Read another" : "Another photo"}</button>
          </div>
        </div>
        <div ref={answer} className="min-w-0 scroll-mt-24" aria-live="polite">
          {note ? <NoteResult note={note} /> : busy ? <div><h2 className="hx text-[1.75rem] leading-tight">{STEPS[step]}</h2><p className="mt-3 text-[1.0625rem] text-foreground/70">This takes up to half a minute.</p><ol className="mt-7 flex gap-2" aria-hidden>{STEPS.map((s, i) => <li key={s} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-700", i <= step ? "bg-primary" : "bg-foreground/10")} />)}</ol></div>
            : <div><h2 className="hx text-[1.75rem] leading-tight">Cover your name first</h2><p className="mt-3 max-w-xl text-[1.0625rem] leading-relaxed">Draw over the name, the phone number and the hospital number with your finger or the mouse. What you cover never leaves this device.</p>
              <p className="mt-3 max-w-xl text-[1.0625rem] leading-relaxed text-foreground/75">The rest of the photo goes to an AI service that reads it. We do not keep the photo or the answer.</p>
              <button type="button" onClick={() => void read()} className={cn(solid, "mt-6 h-12 px-8 text-[1.0625rem]")}>Read this paper</button>{error === "full" ? <p role="alert" className="mt-5 max-w-xl text-[1.0625rem]">You read {FREE} papers without an account. <a href={signInAt("/read-prescription")} className="font-bold text-primary hover:underline">Sign in for free</a> to read more.</p> : error && <p role="alert" className="mt-5 max-w-xl rounded-xl bg-[#b3261e] px-5 py-4 text-[1.0625rem] font-semibold text-white">{error}</p>}</div>}
        </div>
      </div>}
      <Part soft title="Or type the shorthand" lead="Type what you can read, such as 1x3 5/7, BD, or para 2+0.">
        <label><span className="sr-only">Shorthand</span><textarea value={typed} onChange={(e) => setTyped(e.target.value)} rows={2} maxLength={3000} placeholder="Tab amoxicillin 500mg TDS 5/7. TCA 2/52" className="w-full max-w-3xl rounded-xl border hx-line bg-background px-5 py-4 text-[1.125rem] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" /></label>
        <div aria-live="polite">{found.length > 0 ? <dl className="mt-5 grid max-w-4xl gap-x-10 gap-y-4 sm:grid-cols-2">{found.map((s) => <div key={s.code + s.full}><dt className="text-[1.0625rem] font-bold">{s.code}: {s.full}</dt><dd className="text-base leading-relaxed text-foreground/80">{s.plain}</dd></div>)}</dl> : typed.trim().length > 2 && <p className="mt-4 text-base text-foreground/70">No known shorthand in these words yet.</p>}</div>
      </Part>
      <Part title="What do the letters on a prescription mean?" lead="The shorthand used in clinics, in plain words.">
        <div className="gap-x-12 lg:columns-2">{SHORTHAND_GROUPS.map((g) => <section key={g} className="mb-9 break-inside-avoid-column"><h3 className="border-b-2 border-primary/70 pb-2 text-[1.125rem] font-bold">{g}</h3><dl className="divide-y divide-foreground/10">{SHORTHAND.filter((s) => s.group === g).map((s) => <div key={s.codes[0] + s.full} className="grid break-inside-avoid grid-cols-[6.5rem_1fr] gap-4 py-2.5 text-base"><dt className="font-bold">{s.codes.slice(0, 3).join(", ")}</dt><dd><span className="font-semibold">{s.full.charAt(0).toUpperCase() + s.full.slice(1)}.</span> <span className="text-foreground/75">{s.plain}</span></dd></div>)}</dl></section>)}</div>
      </Part>
      <Part soft title="Questions people ask"><div className="max-w-3xl divide-y divide-foreground/10">{NOTE_FAQ.map((f) => <section key={f.q} className="py-5 first:pt-0"><h3 className="hx text-[1.2rem]">{f.q}</h3><p className="mt-1.5 text-[1.0625rem] leading-relaxed text-foreground/85">{f.a}</p></section>)}</div></Part>
    </HealthShell>
  );
}
