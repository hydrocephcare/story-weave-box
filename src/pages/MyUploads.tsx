import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import PageBand from "@/components/PageBand";
import PictureRow, { rowGrid } from "@/components/PictureRow";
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

  const preparing = uploaded.length - readyCount;
  return (
    <main>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Past papers", to: "/papers" }, { label: "My uploads" }]}
        title="My uploads"
        lead={uploaded.length ? `${uploaded.length} paper${uploaded.length === 1 ? "" : "s"}, ${readyCount} ready to practise${preparing ? `, ${preparing} being prepared` : ""}.` : "Papers you add are sorted by unit and turned into practice questions."}
        aside={<Link to="/contribute" className="inline-flex items-center gap-2 rounded-full bg-[hsl(var(--highlight))] px-5 py-2.5 text-sm font-bold text-[hsl(var(--ink))] hover:opacity-90"><Plus className="h-4 w-4" aria-hidden /> Add papers</Link>}
      />
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
        {active.length > 0 && <ul className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{active.map((j) => <JobRow key={j.id} job={j} />)}</ul>}
        {!uploaded.length && !active.length && <section className="py-8 text-center"><h2 className="font-serif text-2xl font-bold">You have not added a paper yet</h2><p className="mx-auto mt-1 max-w-md text-muted-foreground">Add a photo, PDF or Word file. Its pages show here, small and watermarked, with practice questions beside them.</p><Link to="/contribute" className="mt-5 inline-block rounded-xl bg-primary px-6 py-3 font-bold text-primary-foreground hover:opacity-90">Add your first paper</Link></section>}
        {groups.map((g) => (
          <section key={`${g.year}|${g.unit}`} className="mb-10">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className="font-serif text-2xl font-bold">{g.unit}{g.year ? <span className="ml-2 font-sans text-base font-normal text-muted-foreground">Year {g.year}</span> : null}</h2>
              {g.year ? <Link to={`/exam-revision?year=${g.year}&unit=${encodeURIComponent(canonicalUnit(g.unit))}&sem=all`} className="text-sm font-semibold text-primary hover:underline">Revise this unit</Link> : null}
            </div>
            <ul className={`mt-1 ${rowGrid}`}>
              {g.items.map((j) => {
                const m = meta[j.slug as string];
                return <li key={j.id} className="min-w-0"><PictureRow to={`/contributed/${j.slug}`} title={m?.title || j.name} iconFrom={`${m?.unit ?? ""} ${m?.title ?? j.name}`} detail={<><span className={m?.ready ? "font-semibold text-emerald-700 dark:text-emerald-400" : ""}>{m?.ready ? "Ready to practise" : "Being prepared"}</span>{m?.university?.match(/\(([^)]+)\)/)?.[1] ? ` · ${m.university.match(/\(([^)]+)\)/)![1]}` : ""}</>} /></li>;
              })}
            </ul>
          </section>
        ))}
        <UnlockPanel compact />
      </div>
    </main>
  );
}
