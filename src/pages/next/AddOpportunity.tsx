import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { wrap } from "@/components/next/NextFrame";
import { FIXED } from "@/next/pages.js";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import { cn } from "@/lib/utils";

const box = "mt-1.5 w-full rounded-xl border hx-line bg-background px-4 text-[1.0625rem] font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";
/** A reader sends something they saw. It appears after the link and the dates have been checked. */
export default function AddOpportunity() {
  const [f, setF] = useState({ title: "", url: "", organiser: "", closes: "", text: "", website: "" }), [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState<null | { known?: string }>(null);
  useEffect(() => { updateMetaTags({ ...FIXED["/add-opportunity"], url: `${SITE_URL}/add-opportunity`, type: "website" }); }, []);
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((v) => ({ ...v, [k]: e.target.value }));
  const send = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return; setBusy(true); setError("");
    try { const r = await fetch("/api/pulse", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f) }), a = await r.json().catch(() => ({})); if (!r.ok) throw new Error(a.error || "It could not be sent. Please try again."); setDone(a); }
    catch (err) { setError(err instanceof Error ? err.message : "It could not be sent. Please try again."); }
    setBusy(false);
  };
  if (done) return <div className={cn(wrap, "pb-24 pt-14")}><h1 className="hx text-[2.1rem] leading-tight sm:text-[3.25rem]">{done.known ? "It is already here" : "Thank you"}</h1><p className="mt-4 max-w-xl text-[1.125rem] leading-relaxed text-foreground/75">{done.known ? "Someone was quicker than you." : "We check the link and the dates first. When they are right, other students can see it."}</p><div className="mt-7 flex flex-wrap gap-3">{done.known && <Link to={`/opportunities/${done.known}`} className="inline-flex h-12 items-center rounded-full bg-[hsl(var(--highlight))] px-7 font-bold text-slate-900">Open it</Link>}<button type="button" onClick={() => { setDone(null); setF({ title: "", url: "", organiser: "", closes: "", text: "", website: "" }); }} className="h-12 rounded-full bg-foreground/[0.07] px-7 font-bold">Send another</button></div></div>;
  return (
    <div className={cn(wrap, "grid gap-x-16 gap-y-10 pb-24 pt-9 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]")}>
      <div><h1 className="hx text-[2.1rem] leading-[1.08] sm:text-[3.25rem]">Share it with every student</h1><p className="mt-4 text-[1.125rem] leading-relaxed text-foreground/75">A camp, a hackathon, a scholarship, a talk, a job. Paste what you received and add the link if there is one.</p><p className="mt-4 text-base leading-relaxed text-foreground/75">Leave out phone numbers of people who did not agree to be public.</p></div>
      <form onSubmit={send} className="space-y-5 text-base font-bold">
        <label className="block">Name of the event or opportunity<input required minLength={6} maxLength={140} value={f.title} onChange={on("title")} className={cn(box, "h-12")} /></label>
        <label className="block">Link to register or read more<input type="url" inputMode="url" placeholder="https://" value={f.url} onChange={on("url")} className={cn(box, "h-12")} /></label>
        <div className="grid gap-5 sm:grid-cols-2"><label className="block">Who organises it<input maxLength={120} value={f.organiser} onChange={on("organiser")} className={cn(box, "h-12")} /></label><label className="block">Last day to register<input type="date" value={f.closes} onChange={on("closes")} className={cn(box, "h-12")} /></label></div>
        <label className="block">The message or the words on the poster<textarea rows={6} maxLength={3000} value={f.text} onChange={on("text")} className={cn(box, "py-3 leading-relaxed")} /></label>
        <label className="hidden" aria-hidden>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={on("website")} /></label>
        {error && <p role="alert" className="font-semibold text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="h-[3.25rem] rounded-full bg-[hsl(var(--highlight))] px-9 text-[1.0625rem] font-bold text-slate-900 hover:brightness-105 disabled:opacity-50">{busy ? "Sending" : "Send"}</button>
      </form>
    </div>
  );
}
