import { useEffect, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Loader2, Plus } from "lucide-react";
import { updateMetaTags } from "@/lib/seo";
import { getJobs, initQueue, subscribe } from "@/lib/upload-queue";
import { JobRow } from "@/pages/Contribute";
import UnlockPanel from "@/components/UnlockPanel";

type Meta = { title: string; unit: string; year: number | null; university: string | null; ready: boolean; mcq_path?: string | null };

export default function MyUploads() {
  const jobs = useSyncExternalStore(subscribe, getJobs);
  const [meta, setMeta] = useState<Record<string, Meta>>({});
  useEffect(() => { updateMetaTags({ title: "My uploads", description: "Papers you have added to OmpathStudy." }); void initQueue(); }, []);
  const uploaded = jobs.filter((j) => j.slug && (j.state === "uploaded"));
  const active = jobs.filter((j) => j.state === "queued" || j.state === "working" || j.state === "error");
  const key = uploaded.map((j) => j.slug).join(",");
  useEffect(() => {
    let live = true, timer = 0;
    const load = async () => {
      let waiting = false;
      for (const j of uploaded) {
        try {
          const r = await fetch(`/api/contribute?slug=${encodeURIComponent(j.slug as string)}`, { cache: "no-store" });
          if (!r.ok) continue;
          const p = (await r.json()).paper;
          const ready = !!p.tidy;
          if (!ready) waiting = true;
          if (live) setMeta((m) => ({ ...m, [j.slug as string]: { title: p.title, unit: p.unit, year: p.year, university: p.university, ready, mcq_path: p.mcq_path } }));
          if (!ready) void fetch("/api/contribute", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "tidy", slug: j.slug }) }).catch(() => undefined);
        } catch { waiting = true; }
      }
      if (live && waiting) timer = window.setTimeout(load, 15000);
    };
    void load();
    return () => { live = false; window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-24 pt-10 sm:px-6">
      <div className="flex items-end justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-widest text-primary">Your library</p><h1 className="mt-1 font-serif text-3xl font-bold text-foreground">My uploads</h1></div>
        <Link to="/contribute" className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground"><Plus className="h-4 w-4" aria-hidden /> Add papers</Link>
      </div>
      <UnlockPanel compact />
      {active.length > 0 && <ul className="mt-6 space-y-3">{active.map((j) => <JobRow key={j.id} job={j} />)}</ul>}
      <ul className="mt-6 space-y-3">
        {uploaded.map((j) => {
          const m = meta[j.slug as string];
          return (
            <li key={j.id}>
              <Link to={`/contributed/${j.slug}`} className="block rounded-2xl border border-border bg-card p-4 transition hover:border-primary/50 hover:shadow-sm">
                <p className="truncate font-semibold text-foreground">{j.name}</p>
                <p className="mt-0.5 truncate text-sm text-muted-foreground">{m ? [m.university?.match(/\(([^)]+)\)/)?.[1], m.unit, m.year ? `Year ${m.year}` : ""].filter(Boolean).join(" · ") : "Added"}</p>
                <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold">
                  {m?.ready ? <><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden /> <span className="text-emerald-700 dark:text-emerald-400">Ready · MCQ practice available</span></> : <><Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" aria-hidden /> <span className="text-muted-foreground">Original ready · practice version on its way</span></>}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
      {!uploaded.length && !active.length && <p className="mt-10 text-center text-muted-foreground">Nothing yet. <Link to="/contribute" className="font-semibold text-primary underline">Add your first paper</Link>.</p>}
    </main>
  );
}
