import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, CloudUpload, Loader2, ShieldCheck, Plus } from "lucide-react";
import { updateMetaTags } from "@/lib/seo";
import { UNIVERSITIES, getUniversity } from "@/lib/university";
import { addFiles, getJobs, initQueue, subscribe } from "@/lib/upload-queue";
import PageBand from "@/components/PageBand";
import { COURSES, isCourse } from "@/lib/courses.js";
import { useAuth } from "@/hooks/useAuth";
import UnlockPanel from "@/components/UnlockPanel";

export default function Contribute() {
  const { user, loading: checking } = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [drag, setDrag] = useState(false);
  const [university, setUniversity] = useState<string>(() => getUniversity() || "");
  const [params] = useSearchParams();
  // the course of this link, or the one chosen last time; empty means that it is read from the paper
  const [course, setCourse] = useState<string>(() => { const c = params.get("course") ?? (() => { try { return localStorage.getItem("ompath_course"); } catch { return null; } })() ?? ""; return isCourse(c) ? c : ""; });
  const choose = (c: string) => { setCourse(c); try { localStorage.setItem("ompath_course", c); } catch { /* only for this visit */ } };
  const jobs = useSyncExternalStore(subscribe, getJobs);
  useEffect(() => {
    updateMetaTags({
      title: "Add a past paper: share exam papers, unlock premium free",
      description: "Upload past papers or CATs of any course as PDF, Word or photos. Three accepted papers unlock premium for two weeks. No payment needed.",
    });
    void initQueue();
  }, []);

  const working = jobs.filter((j) => j.state === "queued" || j.state === "working" || !!j.pages).length;
  // the file is safe in this browser at once, so nobody waits here: the uploads page shows how it is going
  const pick = (list: FileList | null) => {
    const files = Array.from(list || []);
    if (!files.length || !user) return;
    void addFiles(files, university, course);
    navigate("/my-uploads");
  };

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
      className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 text-center transition-colors py-12 sm:py-16 ${drag ? "border-primary bg-primary/10" : "border-primary/40 bg-primary/5"}`}
    >
      <CloudUpload className="h-10 w-10 text-primary" aria-hidden />
      <button type="button" onClick={() => { input.current?.click(); void import("@/lib/extract-text").then((m) => m.warmReader()).catch(() => undefined); }} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 font-bold text-primary-foreground hover:opacity-90"><Plus className="h-5 w-5" aria-hidden /> Choose papers</button>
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
          <div className="mb-5 grid gap-4 sm:grid-cols-2">
          <div><label htmlFor="course" className="block text-sm font-semibold text-foreground">Which course are they from?</label>
          <select id="course" value={course} onChange={(e) => choose(e.target.value)} className="mt-1.5 h-12 w-full rounded-xl border border-border bg-card px-3 text-base">
            <option value="">Read it from the paper</option>
            {COURSES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select></div>
          <div><label htmlFor="uni" className="block text-sm font-semibold text-foreground">Which university set them?</label>
          <select id="uni" value={university} onChange={(e) => setUniversity(e.target.value)} className="mt-1.5 h-12 w-full rounded-xl border border-border bg-card px-3 text-base">
            <option value="">Read it from the paper</option>
            {UNIVERSITIES.map((u) => <option key={u} value={u}>{u}</option>)}
            <option value="">Not sure / other</option>
          </select></div>
          </div>
          {drop}
          {working > 0 && <Link to="/my-uploads" aria-live="polite" className="mt-5 flex items-center gap-3 rounded-2xl border border-border bg-card p-4 font-semibold hover:border-primary">
            <Loader2 className="h-5 w-5 shrink-0 animate-spin text-primary" aria-hidden />
            <span className="flex-1">We're working on {working === 1 ? "your paper" : `your ${working} papers`}</span>
            <ArrowRight className="h-4 w-4 text-primary" aria-hidden />
          </Link>}
          <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /> We keep small, watermarked pictures of the pages for everyone to read, and never your original file. By uploading you confirm you may share these papers.</p>
        </div>
        <aside className="min-w-0">
          <UnlockPanel bar />
          <h2 className="mt-8 font-serif text-2xl font-bold">What happens next</h2>
          <ol className="mt-3 border-t border-border">
            {[["We sort it", "The course, unit, year and CAT are read from the paper, so you type nothing."], ["We finish it", "Every question gets an answer and an explanation. You can leave and come back."], ["Everyone practises", "It appears with the papers of your course, ready to use."]].map(([t, d], i) => (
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
