import { useEffect, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { FileText, Loader2, Plus, Sparkles } from "lucide-react";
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
    <main className="mx-auto w-full max-w-4xl px-4 pb-44 pt-8 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-foreground sm:text-3xl">My uploads</h1>
        <Link to="/contribute" className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground shadow-sm"><Plus className="h-4 w-4" aria-hidden /> Add papers</Link>
      </div>
      {active.length > 0 && <ul className="mt-6 grid gap-4 sm:grid-cols-2">{active.map((j) => <JobRow key={j.id} job={j} />)}</ul>}
      <ul className="mt-6 divide-y divide-border border-y border-border">
        {uploaded.map((j) => {
          const m = meta[j.slug as string];
          return (
            <li key={j.id}>
              <Link to={`/contributed/${j.slug}`} className="flex items-center gap-3 py-4 transition hover:bg-muted/40">
                <FileText className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-3">
                  <span className="block truncate font-semibold text-foreground">{m?.title || j.name}</span>
                  <span className="block truncate text-sm text-muted-foreground">{m ? [m.university?.match(/\(([^)]+)\)/)?.[1], m.unit, m.year ? `Year ${m.year}` : ""].filter(Boolean).join(" · ") : "Added"}</span>
                </span>
                {m?.ready
                  ? <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary"><Sparkles className="h-3.5 w-3.5" aria-hidden /> Practice ready</span>
                  : <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Preparing</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      {!uploaded.length && !active.length && <p className="mt-10 text-center text-muted-foreground">Nothing yet. <Link to="/contribute" className="font-semibold text-primary underline">Add your first paper</Link>.</p>}
      <UnlockPanel bar />
    </main>
  );
}
