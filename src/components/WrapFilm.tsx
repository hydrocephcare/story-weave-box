import { useState } from "react";
import { Check, Download, Loader2, Share2 } from "lucide-react";
import { cover, film, type Wrap } from "@/lib/wraps";

/** The film in the shape that fits the screen: upright on a phone, wide on a computer. Nothing is downloaded until play is pressed. */
export function WrapFilm({ wrap, className = "" }: { wrap: Wrap; className?: string }) {
  const label = `OmpathStudy Wrap ${wrap.year}, a ${wrap.seconds}-second film`;
  const shared = "w-full rounded-xl bg-black shadow-2xl";
  return (
    <div className={className}>
      <video className={`${shared} mx-auto aspect-[9/16] max-w-[19rem] md:hidden`} controls playsInline preload="none" poster={cover(wrap.year)} src={film(wrap.year)} aria-label={label} />
      <video className={`${shared} hidden aspect-video md:block`} controls playsInline preload="none" poster={cover(wrap.year, true)} src={film(wrap.year, true)} aria-label={label} />
    </div>
  );
}

const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-base font-bold hover:opacity-90";

/** Sends the film itself, so it can go straight to a WhatsApp status. Browsers that cannot share a film save it instead. */
export function ShareWrap({ wrap, dark = false }: { wrap: Wrap; dark?: boolean }) {
  const [file, setFile] = useState<File | null>(null);
  const [state, setState] = useState<"" | "loading" | "saved" | "failed">("");
  const name = `ompathstudy-wrap-${wrap.year}.mp4`;
  const send = async (f: File) => {
    try {
      if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: `OmpathStudy Wrap ${wrap.year}` }); return; }
    } catch (e) {
      // The film took too long to arrive for this tap to count: the next tap shares it at once.
      if ((e as Error).name !== "AbortError") setFile(f);
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(f); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    setState("saved");
  };
  const start = async () => {
    if (file) return send(file);
    setState("loading");
    try {
      const r = await fetch(film(wrap.year));
      if (!r.ok) throw new Error(String(r.status));
      const f = new File([await r.blob()], name, { type: "video/mp4" });
      setState(""); await send(f);
    } catch { setState("failed"); }
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={start} disabled={state === "loading"} className={`${button} ${dark ? "bg-[hsl(var(--highlight))] text-slate-900" : "bg-primary text-primary-foreground"}`}>
        {state === "loading" ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : state === "saved" ? <Check className="h-5 w-5" aria-hidden /> : <Share2 className="h-5 w-5" aria-hidden />}
        {state === "loading" ? "Getting the film" : state === "saved" ? "Saved to your device" : state === "failed" ? "Try again" : file ? "Ready, tap to share" : "Share to your status"}
      </button>
      <a href={film(wrap.year, true)} download={`ompathstudy-wrap-${wrap.year}-wide.mp4`} className={`${button} border ${dark ? "border-white/40 text-white" : "border-border"}`}><Download className="h-5 w-5" aria-hidden />Save the wide film</a>
    </div>
  );
}
