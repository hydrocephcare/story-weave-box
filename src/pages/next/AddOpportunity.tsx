import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { wrap } from "@/components/next/NextFrame";
import ServiceMark from "@/components/next/ServiceMark";
import { cleanLink, isGroupLink, serviceOf } from "@/next/links.js";
import { FIXED } from "@/next/pages.js";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import { cn } from "@/lib/utils";

const box = "mt-1.5 w-full rounded-xl border hx-line bg-background px-4 text-[1.0625rem] font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";
const TYPES = [["event", "An event", "Name of the event"], ["money", "A scholarship or call", "Name of the scholarship or call"], ["job", "A job or internship", "Name of the post"], ["group", "A group to join", "Name of the group"]] as const;
/** A reader sends something they saw. The link says by itself what it is; it appears after the words, the link and the dates have been checked. */
export default function AddOpportunity() {
  const [params] = useSearchParams(), first = TYPES.find(([id]) => id === params.get("kind"))?.[0] ?? "event";
  const [type, setType] = useState<string>(first), [f, setF] = useState({ title: "", url: "", organiser: "", closes: "", text: "", website: "" }), [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState<null | { known?: string }>(null);
  const asked = useRef(""), touched = useRef(false), group = type === "group", link = cleanLink(f.url), service = link ? serviceOf(link) as { id: string; name: string } : null;
  useEffect(() => { updateMetaTags({ ...FIXED["/add-opportunity"], url: `${SITE_URL}/add-opportunity`, type: "website" }); }, []);
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => { if (k === "title") touched.current = true; setF((v) => ({ ...v, [k]: e.target.value })); };
  // the pasted link is recognised at once, and fills in the name that it gives itself
  useEffect(() => {
    if (!link) return;
    if (isGroupLink(link)) setType("group");
    const t = setTimeout(async () => {
      if (asked.current === link) return; asked.current = link;
      const a = await fetch(`/api/pulse?link=${encodeURIComponent(link)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (a?.title && asked.current === link) setF((v) => (v.title && touched.current ? v : { ...v, title: a.title }));
    }, 600);
    return () => clearTimeout(t);
  }, [link]);
  const send = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return; setBusy(true); setError("");
    try {
      const r = await fetch("/api/pulse", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...f, kind: group ? "group" : type }) }), a = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(a.error || "It could not be sent. Please try again."); setDone({ known: a.known }); window.scrollTo(0, 0);
    } catch (err) { setError(err instanceof Error ? err.message : "It could not be sent. Please try again."); }
    setBusy(false);
  };
  const again = () => { setDone(null); setF({ title: "", url: "", organiser: "", closes: "", text: "", website: "" }); touched.current = false; asked.current = ""; };
  if (done) return (
    <div className={cn(wrap, "pb-24 pt-14")}><h1 className="hx text-[2.1rem] leading-tight sm:text-[3.25rem]">{done.known !== undefined ? "It is already here" : "Thank you"}</h1>
      <p className="mt-4 max-w-xl text-[1.125rem] leading-relaxed text-foreground/75">{done.known !== undefined ? "Somebody sent this link before you." : `It appears as soon as the link ${group ? "and the subject have" : "and the dates have"} been checked.`}</p>
      <div className="mt-7 flex flex-wrap gap-3">{done.known && done.known !== "group" && <Link to={`/opportunities/${done.known}`} className="inline-flex h-12 items-center rounded-full bg-[hsl(var(--highlight))] px-7 font-bold text-slate-900">See it</Link>}<button type="button" onClick={again} className="h-12 rounded-full bg-foreground/[0.07] px-7 font-bold hover:bg-foreground/[0.12]">Add another</button><Link to={group ? "/health-groups" : "/pulse"} className="inline-flex h-12 items-center rounded-full bg-foreground/[0.07] px-7 font-bold hover:bg-foreground/[0.12]">{group ? "See all groups" : "See what is open"}</Link></div></div>
  );
  return (
    <div className={cn(wrap, "grid gap-x-16 gap-y-9 pb-24 pt-9 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]")}>
      <div><h1 className="hx text-[2.1rem] leading-[1.08] sm:text-[3.25rem]">Share it with every student</h1><p className="mt-4 text-[1.125rem] leading-relaxed text-foreground/75">A camp, a hackathon, a scholarship, a job, or the WhatsApp group of your association. Paste the link and the site works out the rest. Only health and medical ones are listed.</p></div>
      <form onSubmit={send} className="space-y-5 text-base font-bold">
        <fieldset><legend>What are you adding?</legend><div className="mt-2 grid grid-cols-2 gap-2">{TYPES.map(([id, name]) => <button key={id} type="button" aria-pressed={type === id} onClick={() => setType(id)} className={cn("min-h-[3.25rem] rounded-xl border px-4 py-2 text-left leading-snug", type === id ? "border-primary bg-primary/10" : "hx-line hover:border-foreground/40")}>{name}</button>)}</div></fieldset>
        <label className="block">{group ? "Link to join or follow" : "Link to register or read more"}<input type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" required={group} placeholder={group ? "https://chat.whatsapp.com/..." : "https://"} value={f.url} onChange={on("url")} className={cn(box, "h-12")} /></label>
        {service && <div className="flex items-center gap-3 rounded-xl bg-foreground/[0.05] p-3"><ServiceMark url={link} className="h-11 w-11 rounded-xl" /><p className="min-w-0 truncate" role="status">{service.id === "site" ? service.name : group ? `A group on ${service.name}` : service.name}</p></div>}
        <label className="block">{TYPES.find(([id]) => id === type)![2]}<input required minLength={6} maxLength={140} value={f.title} onChange={on("title")} className={cn(box, "h-12")} /></label>
        {!group && <div className="grid gap-5 sm:grid-cols-2"><label className="block">Who organises it<input maxLength={120} value={f.organiser} onChange={on("organiser")} className={cn(box, "h-12")} /></label><label className="block">Last day to {type === "event" ? "register" : "apply"}<input type="date" value={f.closes} onChange={on("closes")} className={cn(box, "h-12")} /></label></div>}
        <label className="block">{group ? "What is it about, and who is it for?" : "The message, or the words on the poster"}<textarea rows={group ? 3 : 6} required={group} minLength={group ? 10 : undefined} maxLength={group ? 600 : 3000} placeholder={group ? "Nursing students in Eldoret who share notes and announce camps" : ""} value={f.text} onChange={on("text")} className={cn(box, "py-3 leading-relaxed")} /></label>
        <label className="hidden" aria-hidden>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={on("website")} /></label>
        {error && <p role="alert" className="font-semibold text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="h-[3.25rem] w-full rounded-full bg-[hsl(var(--highlight))] px-9 text-[1.0625rem] font-bold text-slate-900 hover:brightness-105 disabled:opacity-50 sm:w-auto">{busy ? "Sending" : "Send"}</button>
      </form>
    </div>
  );
}
