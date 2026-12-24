import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, FileUp, Loader2, ShieldCheck, TriangleAlert } from "lucide-react";
import { updateMetaTags } from "@/lib/seo";
import { extractText, renderPageImages } from "@/lib/extract-text";
import { useEffect } from "react";
import { UNIVERSITIES, getUniversity } from "@/lib/university";

type Result =
  | { kind: "idle" }
  | { kind: "working"; step: string; fraction?: number }
  | { kind: "done"; slug: string; title: string; path: string | null; tidied: boolean; filed: Record<string, unknown> }
  | { kind: "duplicate"; message: string; slug?: string; title?: string }
  | { kind: "declined"; message: string };

export default function Contribute() {
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [mine, setMine] = useState<Array<{ slug: string; fileName: string; at: number }>>(() => { try { return JSON.parse(localStorage.getItem("ompath_my_uploads") || "[]"); } catch { return []; } });
  const [drag, setDrag] = useState(false);
  const [state, setState] = useState<Result>({ kind: "idle" });
  const [university, setUniversity] = useState<string>(() => getUniversity() || UNIVERSITIES[0]);
  useEffect(() => {
    updateMetaTags({
      title: "Add a past paper: share exam papers with your classmates",
      description: "Upload a past paper or CAT as a PDF or Word file. We read the questions, check it is new, file it by year and unit and delete your file, so everyone can revise from it free.",
    });
  }, []);

  const send = async (file: File) => {
    try {
      // Reading, checking and tidying all happen quietly behind one calm message.
      const STEP = "Uploading your paper";
      setState({ kind: "working", step: STEP, fraction: 0.02 });
      const pages = await renderPageImages(file).catch(() => [] as string[]);
      const text = await extractText(file, (_step, fraction) => setState({ kind: "working", step: STEP, fraction: 0.05 + (fraction ?? 0) * 0.8 }));
      setState({ kind: "working", step: STEP, fraction: 0.88 });
      const response = await fetch("/api/contribute", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, fileName: file.name, university }) });
      const data = await response.json().catch(() => ({}));
      if (response.status === 201) {
        for (let n = 0; n < pages.length; n++) {
          await fetch("/api/contribute", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "page", slug: data.slug, token: data.pageToken, n: n + 1, image: pages[n] }) }).catch(() => undefined);
        }
        setState({ kind: "working", step: STEP, fraction: 0.93 });
        setState({ kind: "working", step: STEP, fraction: 1 });
        try {
          const list = [{ slug: data.slug as string, fileName: file.name, at: Date.now() }, ...mine.filter((m) => m.slug !== data.slug)].slice(0, 50);
          localStorage.setItem("ompath_my_uploads", JSON.stringify(list)); setMine(list);
          localStorage.setItem("ompath_upload_name_" + data.slug, file.name);
        } catch { /* storage blocked */ }
        navigate(`/contributed/${data.slug}`);
      }
      else if (response.status === 409) setState({ kind: "duplicate", message: data.error || "Already on the site.", slug: data.existing?.slug, title: data.existing?.title });
      else setState({ kind: "declined", message: data.error || "We could not add that file. Please try again." });
    } catch (error) {
      setState({ kind: "declined", message: error instanceof Error ? error.message : "We could not read that file." });
    }
  };
  const pick = (files: FileList | null) => { const f = files?.[0]; if (f) void send(f); };
  const busy = state.kind === "working";

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-24 pt-10 sm:px-6">
      <p className="text-xs font-bold uppercase tracking-widest text-primary">Share a paper</p>
      <h1 className="mt-1 font-serif text-3xl font-bold leading-tight text-foreground sm:text-4xl">Add a past paper, help everyone revise</h1>
      <p className="mt-3 text-muted-foreground">Upload a past paper, CAT or exam paper. We read the questions in your browser, check the site does not already have it, file it under the right year, unit and CAT, and share the text with everyone for free. Your file is never stored.</p>

      <label className="mt-6 block text-sm font-semibold text-foreground">Which university set this paper?
        <select value={university} onChange={(e) => setUniversity(e.target.value)} disabled={busy} className="mt-1.5 block w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm font-normal">
          {UNIVERSITIES.map((u) => <option key={u} value={u}>{u}</option>)}
          <option value="">Not sure / other</option>
        </select>
      </label>

      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files); }}
        className={`mt-4 flex flex-col items-center rounded-3xl border-2 border-dashed p-10 text-center transition-colors ${drag ? "border-primary bg-primary/5" : "border-border bg-card"}`}
      >
        {busy ? <Loader2 className="h-9 w-9 animate-spin text-primary" aria-hidden /> : <FileUp className="h-9 w-9 text-primary" aria-hidden />}
        <p className="mt-3 font-semibold text-foreground">{busy ? `${(state as { step: string }).step}${typeof (state as { fraction?: number }).fraction === "number" ? " · " + Math.round(((state as { fraction?: number }).fraction || 0) * 100) + "%" : "…"}` : "Drop a PDF, Word file or photo here"}</p>
        {busy && typeof (state as { fraction?: number }).fraction === "number" && <div className="mt-3 h-1.5 w-56 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(((state as { fraction?: number }).fraction || 0) * 100)} aria-valuemin={0} aria-valuemax={100}><div className="h-full bg-primary transition-all" style={{ width: `${Math.round(((state as { fraction?: number }).fraction || 0) * 100)}%` }} /></div>}
        <p className="mt-1 text-sm text-muted-foreground">PDF (scans too), Word (.docx), photo or text · up to 40 MB · one paper at a time</p>
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="mt-5 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-60">Choose a file</button>
        <input ref={input} type="file" accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,application/pdf,image/*" className="sr-only" aria-label="Choose a paper to add" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
      </div>

      {mine.length > 0 && (
        <section className="mt-8" aria-label="Your uploads">
          <h2 className="font-serif text-lg font-bold text-foreground">Your uploads</h2>
          <ul className="mt-2 divide-y divide-border rounded-2xl border border-border bg-card">
            {mine.map((m) => (
              <li key={m.slug}><Link to={`/contributed/${m.slug}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-muted/40"><span className="truncate font-semibold text-foreground">{m.fileName}</span><span className="shrink-0 text-xs text-muted-foreground">{new Date(m.at).toLocaleDateString()}</span></Link></li>
            ))}
          </ul>
        </section>
      )}

      <div aria-live="polite" className="mt-6">
        {state.kind === "done" && (
          <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5">
            <p className="flex items-center gap-2 font-bold text-foreground"><CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden /> Added. Thank you!</p>
            <p className="mt-1 text-sm text-muted-foreground">Filed as <strong>{state.title}</strong>{state.filed.unit ? ` · ${String(state.filed.unit)}` : ""}{state.filed.year ? ` · Year ${String(state.filed.year)}` : ""}{state.filed.assessment ? ` · ${String(state.filed.assessment)}` : ""}.</p>
            <p className="mt-1 text-sm text-muted-foreground">{state.tidied ? "It is on the site as you uploaded it, plus a tidied MCQ version with answers." : "We will tidy the questions shortly."}</p>
            <div className="mt-3 flex flex-wrap gap-4">
              {state.path && <Link to={state.path} className="font-bold text-primary underline">Practise it as MCQs</Link>}
              <Link to={`/contributed/${state.slug}`} className="font-bold text-primary underline">Open the paper</Link>
            </div>
          </div>
        )}
        {state.kind === "duplicate" && (
          <div className="rounded-2xl border border-sky-500/40 bg-sky-500/10 p-5">
            <p className="font-bold text-foreground">Already on the site</p>
            <p className="mt-1 text-sm text-muted-foreground">{state.message} Please add a different paper.</p>
            {state.slug && <Link to={`/contributed/${state.slug}`} className="mt-3 inline-block font-bold text-primary underline">See {state.title || "it"}</Link>}
          </div>
        )}
        {state.kind === "declined" && (
          <div role="alert" className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5">
            <p className="flex items-center gap-2 font-bold text-foreground"><TriangleAlert className="h-5 w-5 text-amber-600" aria-hidden /> Not added</p>
            <p className="mt-1 text-sm text-muted-foreground">{state.message}</p>
          </div>
        )}
      </div>

      <ul className="mt-10 space-y-3 text-sm text-muted-foreground">
        <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /> Links, emails and phone numbers are removed from every paper.</li>
        <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /> Only question papers are accepted: past papers, CATs, exams and revision questions, medical or not.</li>
        <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /> Scanned PDFs and photos are read for you (the first 25 pages), so it can take a minute. Clear, straight scans work best.</li>
      </ul>
      <p className="mt-8 text-sm"><Link to="/exam-revision" className="font-bold text-primary underline">See all papers by CAT</Link></p>
    </main>
  );
}
