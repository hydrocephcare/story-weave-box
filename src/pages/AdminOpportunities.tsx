import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import AdminGroups from "@/components/next/AdminGroups";
import { KINDS } from "@/next/rules.js";

type Row = { id: string; slug: string; title: string; kind: string; organiser: string; summary: string; apply_url: string; closes_on: string | null; starts_on: string | null; place: string; note: string; created_at: string };
const field = "h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary";

/** Admin: what readers sent and the daily desk could not confirm by itself, such as a poster from Instagram. */
export default function AdminOpportunities() {
  const [rows, setRows] = useState<Row[] | null>(null), [msg, setMsg] = useState("");
  // the table is newer than the generated types
  const table = () => (supabase as unknown as { from: (t: string) => any }).from("opportunities"); // eslint-disable-line @typescript-eslint/no-explicit-any
  useEffect(() => { void table().select("id,slug,title,kind,organiser,summary,apply_url,closes_on,starts_on,place,note,created_at").eq("status", "pending").order("created_at", { ascending: false }).limit(100).then(({ data, error }: { data: Row[] | null; error: unknown }) => { setRows(data ?? []); if (error) setMsg("The list could not be read."); }); }, []);
  const edit = (id: string, part: Partial<Row>) => setRows((l) => l!.map((r) => (r.id === id ? { ...r, ...part } : r)));
  const decide = async (r: Row, status: "published" | "rejected") => {
    if (status === "published" && (!/^https:\/\//.test(r.apply_url) || (!r.closes_on && !r.starts_on))) { setMsg("It needs a full https:// link and at least one date before it can be shown."); return; }
    const slug = status === "published" && /^sent-/.test(r.slug) ? `${r.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)}-${r.id.slice(0, 4)}` : r.slug;
    const { data, error } = await table().update({ title: r.title, kind: r.kind, organiser: r.organiser, summary: r.summary.slice(0, 220), apply_url: r.apply_url, closes_on: r.closes_on || null, starts_on: r.starts_on || null, place: r.place, slug, status, checked_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", r.id).select("id");
    if (error || !data?.length) { setMsg("It could not be saved."); return; }
    setRows((l) => l!.filter((x) => x.id !== r.id)); setMsg(status === "published" ? `Published: ${r.title}` : `Removed: ${r.title}`);
  };
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-10">
      <h1 className="text-2xl font-bold">Opportunities to check</h1>
      {msg && <p role="status" className="mt-3 rounded-lg bg-muted px-4 py-3 text-sm font-semibold">{msg}</p>}
      {rows?.length === 0 && <p className="mt-6">Nothing is waiting.</p>}
      <ul className="mt-6 space-y-6">{(rows ?? []).map((r) => <li key={r.id} className="rounded-xl border border-border p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <input aria-label="Title" className={field} value={r.title} onChange={(e) => edit(r.id, { title: e.target.value })} /><input aria-label="Organiser" placeholder="Organiser" className={field} value={r.organiser} onChange={(e) => edit(r.id, { organiser: e.target.value })} />
          <select aria-label="Kind" className={field} value={r.kind} onChange={(e) => edit(r.id, { kind: e.target.value })}>{KINDS.map((k) => <option key={k.id} value={k.id}>{k.one}</option>)}</select><input aria-label="Place" placeholder="Place" className={field} value={r.place} onChange={(e) => edit(r.id, { place: e.target.value })} />
          <label className="text-sm font-semibold">Closes<input type="date" className={field} value={r.closes_on ?? ""} onChange={(e) => edit(r.id, { closes_on: e.target.value || null })} /></label><label className="text-sm font-semibold">Takes place<input type="date" className={field} value={r.starts_on ?? ""} onChange={(e) => edit(r.id, { starts_on: e.target.value || null })} /></label>
        </div>
        <input aria-label="Link" placeholder="https://" className={`${field} mt-3`} value={r.apply_url} onChange={(e) => edit(r.id, { apply_url: e.target.value })} />
        <textarea aria-label="Text" rows={5} className={`${field} mt-3 h-auto py-2`} value={r.summary} onChange={(e) => edit(r.id, { summary: e.target.value })} />
        <p className="mt-2 text-sm text-muted-foreground">{r.note}. The first 220 letters of the text are shown to readers.</p>
        <div className="mt-4 flex gap-3">{/^https?:/.test(r.apply_url) && <a href={r.apply_url} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center rounded-lg bg-muted px-4 text-sm font-bold">Open the link</a>}<button type="button" onClick={() => decide(r, "published")} className="h-10 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground">Publish</button><button type="button" onClick={() => decide(r, "rejected")} className="h-10 rounded-lg bg-muted px-5 text-sm font-bold">Remove</button></div>
      </li>)}</ul>
      <AdminGroups />
    </div>
  );
}
