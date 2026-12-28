import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import PageBand from "@/components/PageBand";
import PictureRow, { rowGrid } from "@/components/PictureRow";
import { updateMetaTags } from "@/lib/seo";
import { getJobs, initQueue, subscribe } from "@/lib/upload-queue";
import UploadCard from "@/components/UploadCard";
import UnlockPanel from "@/components/UnlockPanel";
import { canonicalUnit } from "@/lib/examMeta";

type Meta = { title: string; unit: string; year: number | null; university: string | null; ready: boolean; practice: boolean; mcq_path?: string | null };

export default function MyUploads() {
  const jobs = useSyncExternalStore(subscribe, getJobs);
  const [meta, setMeta] = useState<Record<string, Meta>>({});
  useEffect(() => { updateMetaTags({ title: "My uploads", description: "Papers you have added to OmpathStudy." }); void initQueue(); }, []);
  const uploaded = jobs.filter((j) => j.slug && (j.state === "uploaded"));
  const active = jobs.filter((j) => j.state !== "uploaded" && j.state !== "canceled" && (j.state !== "duplicate" || !!j.pages || Date.now() - j.addedAt < 86400000));
  const finishing = uploaded.filter((j) => j.pages || (meta[j.slug as string] && !meta[j.slug as string].ready) || (!meta[j.slug as string] && Date.now() - j.addedAt < 600000));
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
          if (live) setMeta((m) => ({ ...m, [j.slug as string]: { title: p.title, unit: p.unit, year: p.year, university: p.university, ready, practice: !!(p.mcq_path || p.tidy?.written?.length), mcq_path: p.mcq_path } }));
          if (!ready) void fetch("/api/contribute", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "tidy", slug: j.slug }) }).catch(() => undefined);
        } catch { waiting = true; }
      }
      if (live && waiting) timer = window.setTimeout(load, 15000);
    };
    void load();
    return () => { live = false; window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const readyCount = uploaded.filter((j) => meta[j.slug as string]?.practice).length;
  const groups = useMemo(() => {
    const map = new Map<string, { year: number | null; unit: string; items: typeof uploaded }>();
    for (const j of uploaded) {
      if (finishing.includes(j)) continue;
      const m = meta[j.slug as string];
      const k = m ? `${m.year ?? 0}|${m.unit}` : "new";
      const g = map.get(k) || { year: m?.year ?? null, unit: m?.unit || "Just added", items: [] };
      g.items.push(j); map.set(k, g);
    }
    return [...map.values()].sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.unit.localeCompare(b.unit));
  }, [uploaded, meta]);

  const inWork = finishing.length + active.filter((j) => j.state === "queued" || j.state === "working" || j.pages).length;
  const sending = [...active, ...finishing].some((j) => j.state === "queued" || j.state === "working" || j.pages);
  return (
    <main>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Past papers", to: "/papers" }, { label: "My uploads" }]}
        title="My uploads"
        lead={uploaded.length ? `${uploaded.length} paper${uploaded.length === 1 ? "" : "s"}, ${readyCount} ready to practise.` : "Papers you add are sorted by unit and turned into practice questions."}
        aside={<Link to="/contribute" className="inline-flex items-center gap-2 rounded-full bg-[hsl(var(--highlight))] px-5 py-2.5 text-sm font-bold text-[hsl(var(--ink))] hover:opacity-90"><Plus className="h-4 w-4" aria-hidden /> Add papers</Link>}
      />
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
        {active.length + finishing.length > 0 && <section aria-live="polite" className="mb-10">
          <h2 className="font-serif text-2xl font-bold">{inWork ? `We're working on ${inWork === 1 ? "your paper" : `${inWork} papers`}` : "Your last files"}</h2>
          {inWork > 0 && <p className="mt-1 max-w-2xl text-muted-foreground">{sending ? "Carry on studying anywhere on OmpathStudy while the circle fills up. If you close the site, it carries on when you open it again." : "You can leave now and come back in a few minutes. Everything will be here, with answers and explanations."}</p>}
          <ul className="mt-4 grid gap-3 md:grid-cols-2">{[...active, ...finishing].map((j) => <UploadCard key={j.id} job={j} title={j.slug ? meta[j.slug]?.title || j.title : undefined} />)}</ul>
        </section>}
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
                return <li key={j.id} className="min-w-0"><PictureRow to={`/contributed/${j.slug}`} title={m?.title || j.name} iconFrom={`${m?.unit ?? ""} ${m?.title ?? j.name}`} detail={<><span className={m?.practice ? "font-semibold text-emerald-700 dark:text-emerald-400" : ""}>{m?.practice ? "Ready to practise" : "Ready to read"}</span>{m?.university?.match(/\(([^)]+)\)/)?.[1] ? ` · ${m.university.match(/\(([^)]+)\)/)![1]}` : ""}</>} /></li>;
              })}
            </ul>
          </section>
        ))}
        <UnlockPanel compact />
      </div>
    </main>
  );
}
