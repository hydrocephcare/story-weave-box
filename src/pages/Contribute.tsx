import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, CloudUpload, Copy, FileText, Loader2, RotateCcw, ShieldCheck, Trash2, Plus } from "lucide-react";
import { updateMetaTags } from "@/lib/seo";
import { UNIVERSITIES, getUniversity } from "@/lib/university";
import { addFiles, cancelJob, getJobs, initQueue, retryJob, subscribe, type Job } from "@/lib/upload-queue";
import PageBand from "@/components/PageBand";
import { useAuth } from "@/hooks/useAuth";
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
      <p className="mt-3 break-words text-sm font-semibold text-foreground">{job.name}</p>
      <p className="text-xs text-muted-foreground">{size(job.size)}</p>
      {live && (
        <div className="mt-2 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${Math.max(pct, 3)}%` }} />
          </div>
          <span className="text-xs font-semibold tabular-nums text-muted-foreground">{job.state === "working" ? `Uploading · ${pct}%` : "Waiting"}</span>
        </div>
      )}
      {!live && <p className={`mt-2 text-xs font-semibold ${tone}`}>{job.pages ? `${job.state === "uploaded" ? "Uploaded" : "Already on the site"}. Saving page ${job.pages.sent + 1}${job.pages.total ? ` of ${job.pages.total}` : ""}` : job.state === "uploaded" ? "Uploaded" : job.message || job.stage}</p>}
      {job.state === "uploaded" && job.slug && <Link to={`/contributed/${job.slug}`} className="mt-1 inline-block text-xs font-bold text-primary underline">See your paper</Link>}
      {job.state === "error" && <button type="button" onClick={() => retryJob(job.id)} className="mt-2 inline-flex w-fit items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground"><RotateCcw className="h-3 w-3" /> Retry</button>}
      {job.state === "duplicate" && job.slug && <Link to={`/contributed/${job.slug}`} className="mt-1 inline-block text-xs font-bold text-primary underline">See the existing copy</Link>}
    </li>
  );
}

export default function Contribute() {
  const { user, loading: checking } = useAuth();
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
      // one paper opens as it was uploaded; several open the list of uploads
      let live = true;
      const slug = mine.find((j) => j.state === "uploaded" && j.slug)?.slug;
      const t = window.setTimeout(() => {
        if (live) navigate(mine.length === 1 && slug ? `/contributed/${slug}` : "/my-uploads");
      }, 1200);
      return () => { live = false; window.clearTimeout(t); };
    }
  }, [mine, pending, navigate]);

  const pick = (list: FileList | null) => { const files = Array.from(list || []); if (files.length && user) void addFiles(files, university); };
  const total = mine.length, done = mine.filter((j) => j.state !== "queued" && j.state !== "working").length;

  const drop = !user ? (
    <div className="flex min-h-56 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-primary/40 bg-primary/5 px-6 py-10 text-center" aria-busy={checking}>
      {checking ? <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden /> : <>
        <CloudUpload className="h-10 w-10 text-primary" aria-hidden />
        <h2 className="mt-3 font-serif text-2xl font-bold">Sign in to add papers</h2>
        <p className="mx-auto mt-1 max-w-sm text-muted-foreground">It is free, and your papers count towards 14 days of Premium.</p>
        <Link to="/login?redirect=/contribute" className="mt-5 rounded-xl bg-primary px-6 py-3 font-bold text-primary-foreground hover:opacity-90">Sign in</Link>
      </>}
    </div>
  ) : (
    <div
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files); }}
      className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 text-center transition-colors ${total ? "py-8" : "py-12 sm:py-16"} ${drag ? "border-primary bg-primary/10" : "border-primary/40 bg-primary/5"}`}
    >
      <CloudUpload className="h-10 w-10 text-primary" aria-hidden />
      <button type="button" onClick={() => input.current?.click()} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 font-bold text-primary-foreground hover:opacity-90"><Plus className="h-5 w-5" aria-hidden /> {total ? "Add more papers" : "Choose papers"}</button>
      <p className="mt-3 text-sm text-muted-foreground"><span className="hidden sm:inline">Or drop them here. </span>PDF, Word or clear photos, up to 40 MB each. Add as many as you like.</p>
      <input ref={input} type="file" multiple accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,application/pdf,image/*" className="sr-only" aria-label="Choose papers to add" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
    </div>
  );
  return (
    <main className="pb-16">
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Past papers", to: "/papers" }, { label: "Add papers" }]}
        title="Share your papers, help other students"
        lead="Every accepted paper becomes practice questions for your class, and three new ones give you 14 days of Premium."
        aside={<Link to="/my-uploads" className="rounded-full border border-white/30 px-4 py-2 text-sm font-semibold hover:border-white hover:bg-white/10">My uploads</Link>}
      />
      <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-10 px-5 py-6 sm:py-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <label htmlFor="uni" className="block text-sm font-semibold text-foreground">Which university set these papers?</label>
          <select id="uni" value={university} onChange={(e) => setUniversity(e.target.value)} className="mb-5 mt-1.5 h-11 w-full max-w-md rounded-xl border border-border bg-card px-3 text-[15px]">
            {UNIVERSITIES.map((u) => <option key={u} value={u}>{u}</option>)}
            <option value="">Not sure / other</option>
          </select>
          {drop}
          <section aria-live="polite" aria-label="Upload progress">
            {total > 0 && <>
              <h2 className="mb-3 mt-8 font-serif text-2xl font-bold">{pending ? `Uploading ${done} of ${total}` : "Your papers"}</h2>
              <ul className="grid gap-4 sm:grid-cols-2">{mine.map((j) => <JobRow key={j.id} job={j} />)}</ul>
            </>}
          </section>
          <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /> We keep small, watermarked pictures of the pages for everyone to read, and never your original file. By uploading you confirm you may share these papers.</p>
        </div>
        <aside className="min-w-0">
          <UnlockPanel bar />
          <h2 className="mt-8 font-serif text-2xl font-bold">What happens next</h2>
          <ol className="mt-3 border-t border-border">
            {[["We sort it", "The unit, year and CAT are read from the paper, so you type nothing."], ["We tidy it", "Blurred or missing words are repaired, and every question gets an answer and an explanation."], ["Everyone practises", "It appears under its unit in past papers, ready to use."]].map(([t, d], i) => (
              <li key={t} className="flex gap-3 border-b border-border py-3.5">
                <span className="font-serif text-xl font-bold leading-6 text-primary">{i + 1}</span>
                <span><span className="block font-semibold text-foreground">{t}</span><span className="block text-sm text-muted-foreground">{d}</span></span>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </main>
  );
}
