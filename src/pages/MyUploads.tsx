import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { FileText, Loader2, Plus, Sparkles } from "lucide-react";
import { updateMetaTags } from "@/lib/seo";
import { getJobs, initQueue, subscribe } from "@/lib/upload-queue";
import { JobRow } from "@/pages/Contribute";
import UnlockPanel from "@/components/UnlockPanel";
import { canonicalUnit } from "@/lib/examMeta";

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

  const readyCount = uploaded.filter((j) => meta[j.slug as string]?.ready).length;
  const groups = useMemo(() => {
    const map = new Map<string, { year: number | null; unit: string; items: typeof uploaded }>();
    for (const j of uploaded) {
      const m = meta[j.slug as string];
      const k = m ? `${m.year ?? 0}|${m.unit}` : "new";
      const g = map.get(k) || { year: m?.year ?? null, unit: m?.unit || "Just added", items: [] };
      g.items.push(j); map.set(k, g);
    }
    return [...map.values()].sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.unit.localeCompare(b.unit));
  }, [uploaded, meta]);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-bold tracking-tight text-foreground">My uploads</h1>
          <p className="mt-1 text-sm text-muted-foreground">{uploaded.length ? `${uploaded.length} paper${uploaded.length === 1 ? "" : "s"} · ${readyCount} ready for practice${uploaded.length - readyCount ? ` · ${uploaded.length - readyCount} being prepared` : ""}` : "Papers you add are sorted by unit and turned into practice automatically."}</p>
        </div>
        <Link to="/contribute" className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground shadow-sm sm:py-2.5"><Plus className="h-4 w-4" aria-hidden /> Add papers</Link>
      </header>

      <UnlockPanel compact />

      {active.length > 0 && <ul className="mt-6 grid gap-3 sm:grid-cols-2">{active.map((j) => <JobRow key={j.id} job={j} />)}</ul>}

      <div className="mt-6 space-y-5">
        {groups.map((g) => (
          <section key={`${g.year}|${g.unit}`} className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-4 py-3">
              <h2 className="font-semibold text-foreground">{g.unit}{g.year ? <span className="ml-2 text-sm font-normal text-muted-foreground">Year {g.year}</span> : null}</h2>
              {g.year ? <Link to={`/exam-revision?year=${g.year}&unit=${encodeURIComponent(canonicalUnit(g.unit))}&sem=all`} className="text-sm font-semibold text-primary hover:underline">Revise this unit →</Link> : null}
            </div>
            <ul className="divide-y divide-border">
              {g.items.map((j) => {
                const m = meta[j.slug as string];
                const sub = m ? [m.university?.match(/\(([^)]+)\)/)?.[1], m.title !== j.name ? j.name : ""].filter(Boolean).join(" · ") : "Added";
                return (
                  <li key={j.id}>
                    <Link to={`/contributed/${j.slug}`} className="flex flex-col gap-2 px-4 py-3.5 transition hover:bg-muted/40 sm:flex-row sm:items-center sm:gap-4">
                      <span className="flex min-w-0 flex-1 items-start gap-3">
                        <FileText className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
                        <span className="min-w-0">
                          <span className="block break-words font-semibold leading-snug text-foreground">{m?.title || j.name}</span>
                          {sub && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{sub}</span>}
                        </span>
                      </span>
                      {m?.ready
                        ? <span className="ml-8 inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary sm:ml-0"><Sparkles className="h-3.5 w-3.5" aria-hidden /> Practice ready</span>
                        : <span className="ml-8 inline-flex w-fit shrink-0 items-center gap-1.5 text-xs font-semibold text-muted-foreground sm:ml-0"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Preparing</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {!uploaded.length && !active.length && <p className="mt-10 text-center text-muted-foreground">Nothing yet. <Link to="/contribute" className="font-semibold text-primary underline">Add your first paper</Link>.</p>}
    </main>
  );
}
