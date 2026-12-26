import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, CloudUpload, Copy, FileText, Loader2, RotateCcw, ShieldCheck, Trash2, Plus, Lock, Eye, Download } from "lucide-react";
import { updateMetaTags } from "@/lib/seo";
import { UNIVERSITIES, getUniversity } from "@/lib/university";
import { canonicalUnit } from "@/lib/examMeta";
import { addFiles, cancelJob, getJobs, initQueue, retryJob, subscribe, type Job } from "@/lib/upload-queue";
import UnlockPanel from "@/components/UnlockPanel";

const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function JobRow({ job }: { job: Job }) {
  const pct = Math.round(job.fraction * 100);
  const live = job.state === "working" || job.state === "queued";
  const tone = job.state === "uploaded" ? "text-emerald-600" : job.state === "duplicate" ? "text-sky-600" : job.state === "declined" || job.state === "error" ? "text-destructive" : "text-muted-foreground";
  return (
    <li className="flex flex-col rounded-2xl border border-border bg-card p-3">
      <div className="relative flex aspect-[16/10] items-center justify-center rounded-xl bg-muted/60">
        <FileText className="h-9 w-9 text-muted-foreground/50" aria-hidden />
        <span className="absolute bottom-2 left-2 rounded-full bg-foreground/70 px-2.5 py-0.5 text-[11px] font-bold text-background">{(job.name.split(".").pop() || "FILE").slice(0, 4).toUpperCase()}</span>
        {(live || job.state === "error") && <button type="button" onClick={() => cancelJob(job.id)} aria-label={`Remove ${job.name}`} className="absolute right-2 top-2 rounded-full bg-card p-1.5 text-muted-foreground shadow hover:text-foreground"><Trash2 className="h-4 w-4" /></button>}
        {job.state === "uploaded" && <CheckCircle2 className="absolute right-2 top-2 h-6 w-6 rounded-full bg-card text-emerald-600" aria-hidden />}
      </div>
      <p className="mt-3 truncate text-sm font-semibold text-foreground" title={job.name}>{job.name}</p>
      <p className="text-xs text-muted-foreground">{size(job.size)}</p>
      {live && (
        <div className="mt-2 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${Math.max(pct, 3)}%` }} />
          </div>
          <span className="text-xs font-semibold tabular-nums text-muted-foreground">{job.state === "working" ? `Uploading · ${pct}%` : "Waiting"}</span>
        </div>
      )}
      {!live && <p className={`mt-2 text-xs font-semibold ${tone}`}>{job.state === "uploaded" ? "Uploaded" : job.message || job.stage}</p>}
      {job.state === "error" && <button type="button" onClick={() => retryJob(job.id)} className="mt-2 inline-flex w-fit items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground"><RotateCcw className="h-3 w-3" /> Retry</button>}
      {job.state === "duplicate" && job.slug && <Link to={`/contributed/${job.slug}`} className="mt-1 inline-block text-xs font-bold text-primary underline">See the existing copy</Link>}
    </li>
  );
}

export default function Contribute() {
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [drag, setDrag] = useState(false);
  const [university, setUniversity] = useState<string>(() => getUniversity() || UNIVERSITIES[0]);
  const jobs = useSyncExternalStore(subscribe, getJobs);
  const sessionStart = useRef(Date.now());
  const everQueued = useRef(false);
  useEffect(() => {
    updateMetaTags({
      title: "Add a past paper: share exam papers, unlock premium free",
      description: "Upload past papers or CATs as PDF, Word or photos. We file them for everyone, and three accepted papers unlock premium for two weeks. No payment needed.",
    });
    void initQueue();
  }, []);

  const mine = useMemo(() => jobs.filter((j) => j.addedAt >= sessionStart.current || j.state === "queued" || j.state === "working" || j.state === "error"), [jobs]);
  const pending = mine.some((j) => j.state === "queued" || j.state === "working");
  useEffect(() => {
    if (mine.length) everQueued.current = true;
    // once the whole batch has gone up, take the person to their uploads
    if (everQueued.current && mine.length && !pending && mine.some((j) => j.state === "uploaded")) {
      // take the person to the unit's revision page (every CAT and exam for that unit), falling back to their uploads
      let live = true;
      const slug = mine.find((j) => j.state === "uploaded" && j.slug)?.slug;
      const t = window.setTimeout(async () => {
        let to = "/my-uploads";
        try {
          const p = slug ? (await (await fetch(`/api/contribute?slug=${encodeURIComponent(slug)}`)).json()).paper : null;
          if (p?.year && p?.unit) to = `/exam-revision?year=${p.year}&unit=${encodeURIComponent(canonicalUnit(p.unit))}&sem=all`;
        } catch { /* fall back to uploads */ }
        if (live) navigate(to);
      }, 1200);
      return () => { live = false; window.clearTimeout(t); };
    }
  }, [mine, pending, navigate]);

  const pick = (list: FileList | null) => { const files = Array.from(list || []); if (files.length) void addFiles(files, university); };
  const total = mine.length, done = mine.filter((j) => j.state !== "queued" && j.state !== "working").length;

  const steps = ["Upload", "Details", "Done"];
  const step = !total ? 0 : pending ? 1 : 2;
  const addTile = (
    <div
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files); }}
      className={`flex min-h-[15rem] flex-col items-center justify-center rounded-2xl border border-dashed p-6 text-center transition-colors ${drag ? "border-primary bg-primary/5" : "border-border bg-muted/30"}`}
    >
      <button type="button" onClick={() => input.current?.click()} aria-label="Add papers" className="flex h-14 w-14 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition hover:border-primary hover:text-primary"><Plus className="h-6 w-6" /></button>
      <p className="mt-3 font-semibold text-foreground">Add papers</p>
      <p className="mt-1 max-w-[16rem] text-sm text-muted-foreground">Add as many files as you like · PDF, Word or photos · up to 40 MB each</p>
      <input ref={input} type="file" multiple accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,application/pdf,image/*" className="sr-only" aria-label="Choose papers to add" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
    </div>
  );
  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-44 pt-8 sm:px-6">
      <ol className="mx-auto flex max-w-md items-center justify-center gap-3 text-sm" aria-label="Steps">
        {steps.map((t, i) => (
          <li key={t} className="flex items-center gap-3">
            <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${i === step ? "bg-foreground text-background" : i < step ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{i < step ? <CheckCircle2 className="h-4 w-4" /> : i + 1}</span>
            <span className={i === step ? "font-semibold text-foreground" : "text-muted-foreground"}>{t}</span>
            {i < steps.length - 1 && <span className="h-px w-10 bg-border" aria-hidden />}
          </li>
        ))}
      </ol>

      <h1 className="mt-10 text-center text-2xl font-bold text-foreground sm:text-3xl">Share your papers, help other students</h1>
      <p className="mt-2 text-center text-muted-foreground">Every accepted paper also earns you free Premium.</p>

      <div className="mx-auto mt-6 flex max-w-sm flex-col items-center gap-1.5">
        <label htmlFor="uni" className="text-xs font-semibold text-muted-foreground">Which university set these papers?</label>
        <select id="uni" value={university} onChange={(e) => setUniversity(e.target.value)} className="w-full rounded-full border border-border bg-card px-4 py-2 text-center text-sm">
          {UNIVERSITIES.map((u) => <option key={u} value={u}>{u}</option>)}
          <option value="">Not sure / other</option>
        </select>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 font-medium text-muted-foreground"><Eye className="h-4 w-4" aria-hidden /> Premium reading</span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1 font-semibold text-primary"><Download className="h-4 w-4" aria-hidden /> Read + practise · 14 days</span>
      </div>
      <section className="mt-3" aria-live="polite" aria-label="Upload progress">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {mine.map((j) => <JobRow key={j.id} job={j} />)}
          <li className="contents">{addTile}</li>
          <li className="flex min-h-[15rem] flex-col items-center justify-center rounded-2xl border border-dashed border-primary/30 bg-primary/5 p-6 text-center">
            <Lock className="h-8 w-8 text-primary/50" aria-hidden />
            <p className="mt-3 font-semibold text-foreground">Unlocks with your 3rd paper</p>
          </li>
        </ul>
      </section>
      <p className="mt-4 text-center text-sm text-muted-foreground">Premium unlocks with 3 new papers in total. Copies of papers already on the site do not count. {total > 0 && <Link to="/my-uploads" className="font-semibold text-primary underline">My uploads</Link>}</p>
      <p className="mx-auto mt-8 flex max-w-xl items-start gap-2 text-center text-xs text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /> We keep a small watermarked copy of each page, never your original file. By uploading you confirm you may share these papers.</p>
      <UnlockPanel bar />
    </main>
  );
}
