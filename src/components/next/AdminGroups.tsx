import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type Group = { id: string; slug: string; name: string; about: string; who: string; country: string; url: string; note: string };
const field = "h-10 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary";
/** Admin: groups whose link does not say what they are, so a person opens it once. */
export default function AdminGroups() {
  const [rows, setRows] = useState<Group[]>([]), [msg, setMsg] = useState("");
  const table = () => (supabase as unknown as { from: (t: string) => any }).from("health_groups"); // eslint-disable-line @typescript-eslint/no-explicit-any
  useEffect(() => { void table().select("id,slug,name,about,who,country,url,note").eq("status", "pending").order("created_at", { ascending: false }).limit(100).then(({ data, error }: { data: Group[] | null; error: unknown }) => { setRows(data ?? []); if (error) setMsg("The groups could not be read."); }); }, []);
  const edit = (id: string, part: Partial<Group>) => setRows((l) => l.map((r) => (r.id === id ? { ...r, ...part } : r)));
  const decide = async (g: Group, status: "published" | "rejected") => {
    const slug = status === "published" && /^sent-/.test(g.slug) ? `${g.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)}-${g.id.slice(0, 4)}` : g.slug;
    const { data, error } = await table().update({ name: g.name, about: g.about.slice(0, 220), who: g.who, country: g.country.toUpperCase().slice(0, 2), slug, status, checked_at: new Date().toISOString() }).eq("id", g.id).select("id");
    if (error || !data?.length) { setMsg("It could not be saved."); return; }
    setRows((l) => l.filter((x) => x.id !== g.id)); setMsg(status === "published" ? `Published: ${g.name}` : `Removed: ${g.name}`);
  };
  return (
    <section className="mt-14"><h2 className="text-xl font-bold">Groups to check</h2>
      {msg && <p role="status" className="mt-3 rounded-lg bg-muted px-4 py-3 text-sm font-semibold">{msg}</p>}
      {!rows.length && <p className="mt-4">No group is waiting.</p>}
      <ul className="mt-5 space-y-5">{rows.map((g) => <li key={g.id} className="space-y-3 rounded-xl border border-border p-5">
        <input aria-label="Name" className={field} value={g.name} onChange={(e) => edit(g.id, { name: e.target.value })} />
        <div className="grid gap-3 sm:grid-cols-2"><input aria-label="Who can join" placeholder="Who can join" className={field} value={g.who} onChange={(e) => edit(g.id, { who: e.target.value })} /><input aria-label="Country, two letters" placeholder="Country, two letters, or empty" className={field} value={g.country} onChange={(e) => edit(g.id, { country: e.target.value })} /></div>
        <textarea aria-label="About" rows={3} className={`${field} h-auto py-2`} value={g.about} onChange={(e) => edit(g.id, { about: e.target.value })} />
        <p className="break-all text-sm text-muted-foreground">{g.url}</p>
        <div className="flex gap-3"><a href={g.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center rounded-lg bg-muted px-4 text-sm font-bold">Open the link</a><button type="button" onClick={() => decide(g, "published")} className="h-10 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground">Publish</button><button type="button" onClick={() => decide(g, "rejected")} className="h-10 rounded-lg bg-muted px-5 text-sm font-bold">Remove</button></div>
      </li>)}</ul></section>
  );
}
