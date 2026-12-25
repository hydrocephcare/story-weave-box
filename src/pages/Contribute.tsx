import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, CloudUpload, Copy, FileText, Loader2, RotateCcw, ShieldCheck, X } from "lucide-react";
import { updateMetaTags } from "@/lib/seo";
import { UNIVERSITIES, getUniversity } from "@/lib/university";
import { addFiles, cancelJob, getJobs, initQueue, retryJob, subscribe, type Job } from "@/lib/upload-queue";
import UnlockPanel from "@/components/UnlockPanel";

const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function JobRow({ job }: { job: Job }) {
  const pct = Math.round(job.fraction * 100);
  const live = job.state === "working" || job.state === "queued";
  const tone = job.state === "uploaded" ? "text-emerald-600" : job.state === "duplicate" ? "text-sky-600" : job.state === "declined" || job.state === "error" ? "text-destructive" : "text-muted-foreground";
  return (
    <li className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><FileText className="h-5 w-5" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-foreground">{job.name}</p>
          <p className="text-xs text-muted-foreground">{size(job.size)}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {job.state === "working" && <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden />}
          {job.state === "uploaded" && <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden />}
          <span className={`text-sm font-bold tabular-nums ${tone}`}>{job.state === "working" ? `${pct}%` : job.stage}</span>
          {live && <button type="button" onClick={() => cancelJob(job.id)} aria-label={`Cancel ${job.name}`} className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="h-4 w-4" /></button>}
          {job.state === "error" && <button type="button" onClick={() => retryJob(job.id)} className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground"><RotateCcw className="h-3 w-3" /> Retry</button>}
        </div>
      </div>
      {(job.state === "working" || job.state === "queued") && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-gradient-to-r from-primary to-emerald-400 transition-[width] duration-500" style={{ width: `${Math.max(pct, 3)}%` }} />
        </div>
      )}
      {job.message && job.state !== "uploaded" && <p className={`mt-2 text-sm ${tone}`}>{job.message}</p>}
      {job.state === "duplicate" && job.slug && <Link to={`/contributed/${job.slug}`} className="mt-1 inline-block text-sm font-bold text-primary underline">See the existing copy</Link>}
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
      const t = window.setTimeout(() => navigate("/my-uploads"), 1200);
      return () => window.clearTimeout(t);
    }
  }, [mine, pending, navigate]);

  const pick = (list: FileList | null) => { const files = Array.from(list || []); if (files.length) void addFiles(files, university); };
  const total = mine.length, done = mine.filter((j) => j.state !== "queued" && j.state !== "working").length;

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-24 pt-10 sm:px-6">
      <p className="text-xs font-bold uppercase tracking-widest text-primary">Share a paper</p>
      <h1 className="mt-1 font-serif text-3xl font-bold leading-tight text-foreground sm:text-4xl">Add past papers, unlock premium free</h1>
      <p className="mt-3 text-muted-foreground">Upload past papers, CATs or exam papers: PDF, Word or photos, as many as you like. Three accepted papers unlock premium for two weeks. Your files can go up on a slow connection, and carry on if you refresh.</p>

      <UnlockPanel />

      <label className="mt-6 block text-sm font-semibold text-foreground">Which university set these papers?
        <select value={university} onChange={(e) => setUniversity(e.target.value)} className="mt-1.5 block w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm font-normal">
          {UNIVERSITIES.map((u) => <option key={u} value={u}>{u}</option>)}
          <option value="">Not sure / other</option>
        </select>
      </label>

      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files); }}
        className={`mt-4 flex flex-col items-center rounded-3xl border-2 border-dashed p-10 text-center transition-colors ${drag ? "border-primary bg-primary/5" : "border-border bg-card"}`}
      >
        <CloudUpload className="h-10 w-10 text-primary" aria-hidden />
        <p className="mt-3 font-semibold text-foreground">Drop your files here</p>
        <p className="mt-1 text-sm text-muted-foreground">PDF (scans too), Word, photos · up to 40 MB each · pick many at once</p>
        <button type="button" onClick={() => input.current?.click()} className="mt-5 rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-primary-foreground shadow-sm transition hover:opacity-90">Choose files</button>
        <input ref={input} type="file" multiple accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,application/pdf,image/*" className="sr-only" aria-label="Choose papers to add" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
      </div>

      {total > 0 && (
        <section className="mt-6" aria-live="polite" aria-label="Upload progress">
          <div className="mb-2 flex items-center justify-between text-sm"><span className="font-semibold text-foreground">{pending ? `Uploading ${done + 1} of ${total}` : `${done} of ${total} finished`}</span><Link to="/my-uploads" className="font-semibold text-primary underline">My uploads</Link></div>
          <ul className="space-y-3">{mine.map((j) => <JobRow key={j.id} job={j} />)}</ul>
        </section>
      )}

      <p className="mt-8 flex items-start gap-2 text-xs text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /> We keep a small watermarked copy of each page, never your original file. Papers the site already has are recognised and not added twice. <Copy className="hidden" /></p>
    </main>
  );
}
