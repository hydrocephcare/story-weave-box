import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowLeft, Eye, Loader2, RotateCcw, Sparkles, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { parseMcqText } from "@/lib/mcqParse";
import { parseSaq } from "@/lib/essayPaper";
import PaperBody from "@/components/PaperBody";
import { extractFullPaper } from "@/lib/adminWriter";
import { saveMcqSet } from "@/lib/store";
import { McqPracticeBank } from "@/pages/McqSet";
import type { McqSetRow } from "@/lib/mcqSet";
import { PublicationDestinationDialog, type PublicationDestination } from "@/components/admin/PublicationDestinationDialog";
import PublishingConnectorAdmin from "@/components/admin/PublishingConnectorAdmin";
import { resolvePublicationUnit, yearScopedCategory } from "@/lib/publicationUnit";

type Mcq = { question: string; options: string[]; correct_answer: number; explanation?: string };
type Written = { question: string; answer: string; marks?: number };
type QueuedPaper = { id: string; label: string; text: string; addedAt: number };
type FullPaper = {
  id: string; title: string; slug: string; category: string; university: string; school: string;
  unit: string | null; academic_year: number | null; exam_type: string | null; exam_year: string | null; exam_date: string | null;
  duration_minutes: number | null; instructions: string; introduction: string; mcqs: Mcq[];
  essay_questions: Written[]; short_answer_questions: Written[]; long_answer_questions: Written[];
  published: boolean; created_at: string; meta_title?: string | null; meta_description?: string | null; publication_destinations?: PublicationDestination[];
};

const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90) || "full-paper";

function parseMcqs(raw: string): { questions: Mcq[]; skipped: string[] } {
  const input = raw.trim();
  if (!input) return { questions: [], skipped: [] };
  try {
    const json = JSON.parse(input);
    if (Array.isArray(json)) {
      const questions = json.map((q: any) => {
        const options = Array.isArray(q.options) ? q.options.map((v: unknown) => String(v).trim()) : [];
        const correct = Number.isInteger(q.correct_answer) ? q.correct_answer : Number.isInteger(q.correctIndex) ? q.correctIndex : -1;
        if (!String(q.question || "").trim() || options.length < 4 || options.length > 5 || options.some((option: string) => !option) || correct < 0 || correct >= options.length) return null;
        return { question: String(q.question).trim(), options, correct_answer: correct, explanation: q.explanation ? String(q.explanation).trim() : "" };
      }).filter(Boolean) as Mcq[];
      return { questions, skipped: questions.length === json.length ? [] : ["Some JSON MCQs are missing a question, four or five complete options, or a valid answer index."] };
    }
  } catch { /* use the text parser below */ }
  const result = parseMcqText(input);
  return { questions: result.questions.map((q: any) => ({ question: q.question, options: q.options, correct_answer: q.correct_answer, explanation: q.explanation || "" })), skipped: result.skipped.map((q: any) => `Q${q.n}: ${q.why}`) };
}

function parseWritten(raw: string): Written[] {
  if (!raw.trim()) return [];
  const parsed = parseSaq(raw);
  return parsed?.items.filter((q) => q.stem.trim() && q.answer.trim()).map((q) => ({ question: q.stem, answer: q.answer, marks: 0 })) || [];
}

function toWrittenMarkdown(questions: Written[]) {
  return questions.flatMap((q, i) => [`## Question ${i + 1}. ${q.question.replace(/\n/g, " ")}`, "", "### Model answer", "", q.answer, ""]).join("\n");
}

const EMPTY = {
  title: "", university: "Mount Kenya University", school: "School of Medicine", category: "", unit: "", academic_year: "", exam_type: "Main Examination", exam_year: "", exam_date: "",
  duration_minutes: "", instructions: "", introduction: "", mcqRaw: "", essayRaw: "", saqRaw: "", laqRaw: "",
};

export function FullPaperAdmin() {
  const { toast } = useToast();
  const [rows, setRows] = useState<FullPaper[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [extractBusy, setExtractBusy] = useState(false);
  const [rawPaper, setRawPaper] = useState("");
  const [pasteQueue, setPasteQueue] = useState<QueuedPaper[]>(() => { try { return JSON.parse(localStorage.getItem("ompath-paper-paste-queue") || "[]"); } catch { return []; } });
  const [activeQueueId, setActiveQueueId] = useState<string | null>(null);
  const [extractWarnings, setExtractWarnings] = useState<string[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<"mobile" | "desktop">("desktop");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [destinationOpen, setDestinationOpen] = useState(false);
  const [destinations, setDestinations] = useState<PublicationDestination[]>(["mcq_library", "past_papers", "exam_center", "full_papers"]);
  const mcqs = useMemo(() => parseMcqs(form.mcqRaw), [form.mcqRaw]);
  const essays = useMemo(() => parseWritten(form.essayRaw), [form.essayRaw]);
  const saqs = useMemo(() => parseWritten(form.saqRaw), [form.saqRaw]);
  const laqs = useMemo(() => parseWritten(form.laqRaw), [form.laqRaw]);

  const refresh = async () => {
    setLoading(true);
    const { data, error } = await (supabase as any).from("full_papers").select("*").is("deleted_at", null).order("created_at", { ascending: false }).limit(100);
    if (error) toast({ title: "Could not load full papers", description: error.message, variant: "destructive" });
    setRows((data || []) as FullPaper[]);
    setLoading(false);
  };
  useEffect(() => { void refresh(); }, []);
  useEffect(() => { try { window.localStorage.setItem("ompath-paper-paste-queue", JSON.stringify(pasteQueue)); } catch { /* queue remains usable for this session if storage is unavailable */ } }, [pasteQueue]);

  const reset = () => { setEditingId(null); setForm(EMPTY); setPreviewOpen(false); };

  const edit = (paper: FullPaper) => {
    setEditingId(paper.id);
    setDestinations(paper.publication_destinations || ["mcq_library", "past_papers", "exam_center", "full_papers"]);
    const toRaw = (items: Written[]) => items.map((q, i) => `## Question ${i + 1}. ${q.question}\n\n### Model answer\n\n${q.answer}`).join("\n\n");
    setForm({
      ...EMPTY, title: paper.title, university: paper.university || "Mount Kenya University", school: paper.school || "School of Medicine", category: paper.category || "", unit: paper.unit || "", academic_year: paper.academic_year ? String(paper.academic_year) : "",
      exam_type: paper.exam_type || "Main Examination", exam_year: paper.exam_year || "",
      exam_date: paper.exam_date || "", duration_minutes: paper.duration_minutes ? String(paper.duration_minutes) : "",
      instructions: paper.instructions || "", introduction: paper.introduction || "",
      mcqRaw: JSON.stringify(paper.mcqs || [], null, 2), essayRaw: toRaw(paper.essay_questions || []),
      saqRaw: toRaw(paper.short_answer_questions || []), laqRaw: toRaw(paper.long_answer_questions || []),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async (publish: boolean, selectedDestinations: PublicationDestination[] = destinations) => {
    if (!form.title.trim()) { toast({ title: "Enter the paper title first", variant: "destructive" }); return; }
    if (publish && !form.academic_year) { toast({ title: "Choose the academic year", description: "This places the paper under the correct year in Past Papers.", variant: "destructive" }); return; }
    if (publish && !form.category.trim()) { toast({ title: "Confirm the unit title", description: "This places the paper under the correct subject in Past Papers.", variant: "destructive" }); return; }
    if (form.academic_year && !/^[1-6]$/.test(form.academic_year.trim())) { toast({ title: "Choose an academic year from 1 to 6", variant: "destructive" }); return; }
    if (publish && !(mcqs.questions.length + essays.length + saqs.length + laqs.length)) {
      toast({ title: "The paper is empty", description: "Add at least one MCQ, essay, SAQ or LAQ before publishing. MCQ-only and written-only papers are both supported.", variant: "destructive" });
      return;
    }
    if (publish && mcqs.skipped.length) {
      toast({ title: "Fix the MCQs before publishing", description: mcqs.skipped.slice(0, 3).join(" · "), variant: "destructive" }); return;
    }
    setSaving(true);
    try {
      let slug = slugify(form.title + (form.academic_year ? `-year-${form.academic_year}` : "") + (form.exam_year ? `-${form.exam_year}` : "") + (form.unit ? `-${form.unit}` : ""));
      const { data: duplicate } = await supabase.from("full_papers").select("id").eq("slug", slug).is("deleted_at", null).maybeSingle();
      if (duplicate?.id && duplicate.id !== editingId) slug = `${slug}-${form.exam_type.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
      // Every published full paper containing MCQs also gets a self-paced MCQ-library entry.
      const finalDestinations: PublicationDestination[] = publish && mcqs.questions.length
        ? [...new Set([...selectedDestinations, "mcq_library" as const])]
        : selectedDestinations;
      const scopedCategory = yearScopedCategory(form.category.trim(), Number(form.academic_year));
      const publicationUnit = await resolvePublicationUnit(scopedCategory);
      const payload = {
        title: form.title.trim(), slug, category: scopedCategory || "Uncategorized",
        university: form.university.trim() || "Mount Kenya University", school: form.school.trim() || "School of Medicine", unit: publicationUnit.unit || form.unit.trim() || null,
        exam_type: form.exam_type.trim() || null, exam_year: form.exam_year.trim() || null,
        academic_year: Number(form.academic_year) || null, exam_date: form.exam_date || null, duration_minutes: Number(form.duration_minutes) || null,
        instructions: form.instructions.trim(), introduction: form.introduction.trim(),
        mcqs: mcqs.questions, essay_questions: essays, short_answer_questions: saqs, long_answer_questions: laqs,
        published: publish, publication_destinations: publish ? finalDestinations : [], meta_title: `${form.title.trim()} | Full Examination Paper`.slice(0, 60),
        meta_description: `Complete ${form.exam_type || "examination"} paper: ${mcqs.questions.length} MCQs, ${essays.length} essay questions, ${saqs.length} SAQs and ${laqs.length} LAQs with model answers.`.slice(0, 155),
        updated_at: new Date().toISOString(),
      };
      const query = editingId
        ? await supabase.from("full_papers").update(payload).eq("id", editingId).select("id,slug").single()
        : await supabase.from("full_papers").insert(payload).select("id,slug").single();
      if (query.error) throw query.error;
      const { data: linkedBank } = await (supabase as any).from("mcq_sets").select("id").eq("source_type", "full_paper_projection").eq("source_reference", query.data.id).is("deleted_at", null).maybeSingle();
      if (publish && finalDestinations.includes("mcq_library") && mcqs.questions.length) {
          await saveMcqSet({
            ...(linkedBank?.id ? { id: linkedBank.id } : {}),
            title: `${form.title.trim()} — MCQs`, category: scopedCategory || "Uncategorized",
            questions: mcqs.questions, published: true, original_notes: rawPaper || form.mcqRaw,
            access_password: "", is_raw: false, source_type: "full_paper_projection", source_reference: query.data.id,
            exam_type: form.exam_type.trim() || null, exam_year: form.exam_year.trim() || null,
            unit: publicationUnit.unit || form.unit.trim() || null, ...publicationUnit, publication_destinations: ["mcq_library"],
          } as any);
      } else if (linkedBank?.id) {
        const { error: hideError } = await (supabase as any).from("mcq_sets").update({ published: false, deleted_at: new Date().toISOString() }).eq("id", linkedBank.id);
        if (hideError) throw hideError;
      }
      toast({ title: publish ? "Full paper published" : "Draft saved", description: publish ? `Open /papers/${query.data.slug}` : "You can continue editing this paper." });
      reset();
      if (activeQueueId) {
        setPasteQueue((queue) => queue.filter((item) => item.id !== activeQueueId));
        setActiveQueueId(null);
        setRawPaper("");
      }
      await refresh();
    } catch (error: any) {
      toast({ title: "Save failed", description: error?.message || "Could not save this paper.", variant: "destructive" });
    } finally { setSaving(false); }
  };

  const preparePaper = async (sourceText = rawPaper) => {
    if (!sourceText.trim()) { toast({ title: "Paste the complete paper first", variant: "destructive" }); return; }
    setExtractBusy(true); setExtractWarnings([]);
    try {
      const data = await extractFullPaper(sourceText);
      const toRaw = (items: { question: string; answer: string; marks?: number | null }[]) => items.map((q, i) => `## Question ${i + 1}. ${q.question}\n\n### Model answer\n\n${q.answer}`).join("\n\n");
      setForm((f) => ({
        ...f, title: data.title || f.title || "Untitled examination paper",
        university: data.university || f.university, school: data.school || f.school,
        category: data.unit_title || f.category, unit: data.unit_code || f.unit,
        academic_year: data.academic_year ? String(data.academic_year) : f.academic_year,
        exam_type: data.exam_type || f.exam_type, exam_year: data.exam_year || f.exam_year,
        exam_date: data.exam_date || f.exam_date,
        duration_minutes: data.duration_minutes ? String(data.duration_minutes) : f.duration_minutes,
        instructions: data.instructions || f.instructions, introduction: data.introduction || f.introduction,
        mcqRaw: JSON.stringify(data.mcqs || [], null, 2),
        essayRaw: toRaw(data.essay_questions || []), saqRaw: toRaw(data.short_answer_questions || []), laqRaw: toRaw(data.long_answer_questions || []),
      }));
      const warnings = [...(data.warnings || [])];
      if (data.dropped_mcqs) warnings.push(`${data.dropped_mcqs} MCQ(s) could not be parsed into complete question-and-option records; check the original paste.`);
      if (!data.academic_year) warnings.push("Academic year was not clear. Select the correct year before publishing.");
      if (!data.unit_title) warnings.push("Unit title was not detected. Confirm the unit/category before publishing.");
      if (!data.mcqs?.length) warnings.push("No MCQs were extracted.");
      if (!(data.essay_questions?.length || data.short_answer_questions?.length || data.long_answer_questions?.length)) warnings.push("No written questions were extracted.");
      setExtractWarnings(warnings); setPreviewOpen(true);
      toast({ title: "Paper extracted — review before publishing", description: `${data.mcqs?.length || 0} MCQs · ${data.essay_questions?.length || 0} essays · ${data.short_answer_questions?.length || 0} SAQs · ${data.long_answer_questions?.length || 0} LAQs` });
    } catch (error: any) {
      toast({ title: "Could not extract the paper", description: error?.message || "Your pasted source has been kept. Try again.", variant: "destructive" });
    } finally { setExtractBusy(false); }
  };

  const addPasteToQueue = () => {
    const text = rawPaper.trim();
    if (text.length < 80) { toast({ title: "Paste a complete paper first", description: "Each queued paper needs at least 80 characters.", variant: "destructive" }); return; }
    const firstLine = text.split("\n").map((line) => line.trim()).find(Boolean) || "Untitled paper";
    const label = firstLine.replace(/^#+\s*/, "").slice(0, 72);
    setPasteQueue((queue) => [...queue, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, label, text, addedAt: Date.now() }]);
    setRawPaper("");
    toast({ title: "Added to publishing queue", description: "The source text is saved in this browser. Add another paper or prepare the next one." });
  };

  const prepareNextQueuedPaper = () => {
    if (activeQueueId) { toast({ title: "Finish the current queued paper first", description: "Publish it or save it as a draft before moving to the next item." }); return; }
    const next = pasteQueue[0];
    if (!next) { toast({ title: "The publishing queue is empty" }); return; }
    setActiveQueueId(next.id);
    setRawPaper("");
    setExtractWarnings([]);
    setForm(EMPTY);
    void preparePaper(next.text);
  };

  const remove = async (paper: FullPaper) => {
    if (!window.confirm(`Move “${paper.title}” to the recycle bin?`)) return;
    const { error } = await supabase.from("full_papers").update({ deleted_at: new Date().toISOString(), published: false }).eq("id", paper.id);
    if (error) toast({ title: "Could not remove paper", description: error.message, variant: "destructive" });
    else { toast({ title: "Moved to recycle bin" }); await refresh(); }
  };

  if (loading) return <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading full papers…</div>;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-primary">Admin · Publishing</p>
        <h2 className="mt-1 font-serif text-2xl font-bold">Full paper publisher</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Create one complete examination paper with four distinct sections. MCQs use the practice-bank question structure; written questions use the standard reveal-answer cards.</p>
      </header>

      <PublishingConnectorAdmin />

      <div className="rounded-2xl border border-primary/25 bg-card p-4 sm:p-6">
        <h3 className="font-serif text-xl font-bold">Paste the complete examination paper</h3>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">Paste everything together — university heading, MCQs, answer keys, essays, SAQs and LAQs. AI extracts metadata and separates the sections in one request. It does not generate replacement questions.</p>
        <Textarea value={rawPaper} onChange={(e) => setRawPaper(e.target.value)} rows={18} className="mt-3 font-mono text-xs" placeholder="Paste the complete paper here…"/>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button onClick={() => void preparePaper()} disabled={extractBusy || saving || Boolean(activeQueueId) || rawPaper.trim().length < 80}><Sparkles className="mr-2 h-4 w-4"/>{extractBusy ? "Extracting paper…" : "Extract paper with AI"}</Button>
          <Button type="button" variant="outline" onClick={addPasteToQueue} disabled={extractBusy || saving || rawPaper.trim().length < 80}>Add paste to queue</Button>
          <span className="text-xs text-muted-foreground">{rawPaper.length.toLocaleString()} / 60,000 characters · one extraction request per paper</span>
        </div>
        <div className="mt-4 rounded-xl border border-border bg-background p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-sm font-semibold">Publishing queue <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs">{pasteQueue.length}</span></p><p className="text-xs text-muted-foreground">Queue several papers, prepare them one at a time, review, then publish. The queue survives a page refresh on this browser.</p></div>
            <Button size="sm" onClick={prepareNextQueuedPaper} disabled={!pasteQueue.length || Boolean(activeQueueId) || extractBusy || saving}><Sparkles className="mr-2 h-4 w-4"/>Prepare next paper</Button>
          </div>
          {activeQueueId && <p className="mt-3 rounded-lg bg-primary/5 px-3 py-2 text-xs font-medium text-primary">Currently reviewing a queued paper. Save it as a draft or publish it to remove it from the queue before preparing the next.</p>}
          {pasteQueue.length > 0 && <ol className="mt-3 divide-y divide-border">{pasteQueue.map((item, index) => <li key={item.id} className="flex items-center gap-3 py-2"><span className="w-6 shrink-0 text-xs tabular-nums text-muted-foreground">{index + 1}.</span><span className="min-w-0 flex-1 truncate text-sm">{item.label}</span><span className="shrink-0 text-[11px] text-muted-foreground">{activeQueueId === item.id ? "In review" : "Waiting"}</span><Button size="sm" variant="ghost" disabled={activeQueueId === item.id} onClick={() => setPasteQueue((queue) => queue.filter((entry) => entry.id !== item.id))}>Remove</Button></li>)}</ol>}
        </div>
        {extractWarnings.length > 0 && <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3"><p className="text-sm font-bold">Please check these items</p><ul className="mt-1 list-disc space-y-1 pl-5 text-xs leading-relaxed">{extractWarnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>}
        {extractWarnings.some((w) => w.includes("Academic year")) && <label className="mt-4 block max-w-xs text-sm font-semibold">Which academic year should this paper appear under?
          <select value={form.academic_year} onChange={(e) => setForm((f) => ({ ...f, academic_year: e.target.value }))} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
            <option value="">Select year</option>{[1,2,3,4,5,6].map((y) => <option key={y} value={String(y)}>Year {y}</option>)}
          </select>
        </label>}
        {extractWarnings.some((w) => w.includes("Unit title")) && <label className="mt-4 block max-w-xl text-sm font-semibold">Confirm the unit / subject title
          <Input value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} placeholder="e.g. Junior Clerkship in Paediatrics and Child Health" className="mt-1"/>
        </label>}
      </div>

      <details className="rounded-2xl border border-border bg-card p-4 sm:p-6">
        <summary className="cursor-pointer text-sm font-semibold">Paper details and extracted sections — review or correct before publishing</summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm font-semibold">Paper title<Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. Paediatrics Main Examination 2026" className="mt-1" /></label>
          <label className="text-sm font-semibold">University<Input value={form.university} onChange={(e) => setForm((f) => ({ ...f, university: e.target.value }))} placeholder="Mount Kenya University" className="mt-1" /></label>
          <label className="text-sm font-semibold">School / faculty<Input value={form.school} onChange={(e) => setForm((f) => ({ ...f, school: e.target.value }))} placeholder="School of Medicine" className="mt-1" /></label>
          <label className="text-sm font-semibold">Unit title / category<Input value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} placeholder="Paediatrics and Child Health" className="mt-1" /></label>
          <label className="text-sm font-semibold">Unit code / name<Input value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))} placeholder="MBPE 4300" className="mt-1" /></label>
          <label className="text-sm font-semibold">Academic year (1–6)<Input type="number" min="1" max="6" value={form.academic_year} onChange={(e) => setForm((f) => ({ ...f, academic_year: e.target.value }))} placeholder="4" className="mt-1" /></label>
          <label className="text-sm font-semibold">Exam type<Input value={form.exam_type} onChange={(e) => setForm((f) => ({ ...f, exam_type: e.target.value }))} placeholder="Main Examination / CAT" className="mt-1" /></label>
          <label className="text-sm font-semibold">Exam year<Input value={form.exam_year} onChange={(e) => setForm((f) => ({ ...f, exam_year: e.target.value }))} placeholder="2026" className="mt-1" /></label>
          <label className="text-sm font-semibold">Exam date<Input type="date" value={form.exam_date} onChange={(e) => setForm((f) => ({ ...f, exam_date: e.target.value }))} className="mt-1" /></label>
          <label className="text-sm font-semibold">Duration (minutes)<Input type="number" min="1" value={form.duration_minutes} onChange={(e) => setForm((f) => ({ ...f, duration_minutes: e.target.value }))} placeholder="180" className="mt-1" /></label>
        </div>
        <label className="mt-4 block text-sm font-semibold">Candidate instructions<Textarea value={form.instructions} onChange={(e) => setForm((f) => ({ ...f, instructions: e.target.value }))} rows={2} placeholder="Answer all questions. Choose the single best answer…" className="mt-1" /></label>
        <label className="mt-4 block text-sm font-semibold">Paper introduction (optional)<Textarea value={form.introduction} onChange={(e) => setForm((f) => ({ ...f, introduction: e.target.value }))} rows={2} placeholder="Institutional heading, course details, or introductory notes…" className="mt-1" /></label>
      </details>

      <details className="rounded-2xl border border-border bg-card p-4 sm:p-6">
        <summary className="cursor-pointer text-sm font-semibold">Advanced section corrections (optional)</summary>
        <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between gap-2"><h3 className="font-serif text-lg font-bold">1. MCQs</h3><span className="text-xs font-bold text-muted-foreground">{mcqs.questions.length} parsed</span></div>
          <p className="mt-1 text-xs text-muted-foreground">Paste MCQ JSON or numbered questions with four options and an answer key.</p>
          <Textarea value={form.mcqRaw} onChange={(e) => setForm((f) => ({ ...f, mcqRaw: e.target.value }))} rows={12} className="mt-3 font-mono text-xs" placeholder={'Q1. Question stem\nA) Option one\nB) Option two\nC) Option three\nD) Option four\nAnswer: B\nExplanation: …'} />
          {mcqs.skipped.length > 0 && <p className="mt-2 text-xs text-destructive">{mcqs.skipped.slice(0, 2).join(" · ")}</p>}
        </section>
        <section className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between gap-2"><h3 className="font-serif text-lg font-bold">2. Essay questions</h3><span className="text-xs font-bold text-muted-foreground">{essays.length} parsed</span></div>
          <p className="mt-1 text-xs text-muted-foreground">Each question needs a model answer or marking guide.</p>
          <Textarea value={form.essayRaw} onChange={(e) => setForm((f) => ({ ...f, essayRaw: e.target.value }))} rows={12} className="mt-3 font-mono text-xs" placeholder={'## Question 1. Discuss …\n\n### Model answer\n\n- Point one\n- Point two'} />
        </section>
        <section className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between gap-2"><h3 className="font-serif text-lg font-bold">3. Short-answer questions (SAQs)</h3><span className="text-xs font-bold text-muted-foreground">{saqs.length} parsed</span></div>
          <p className="mt-1 text-xs text-muted-foreground">Use numbered question headings followed by “Model answer”.</p>
          <Textarea value={form.saqRaw} onChange={(e) => setForm((f) => ({ ...f, saqRaw: e.target.value }))} rows={12} className="mt-3 font-mono text-xs" placeholder={'## Question 1. List four causes of …\n\n### Model answer\n\n1. …\n2. …'} />
        </section>
        <section className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between gap-2"><h3 className="font-serif text-lg font-bold">4. Long-answer questions (LAQs)</h3><span className="text-xs font-bold text-muted-foreground">{laqs.length} parsed</span></div>
          <p className="mt-1 text-xs text-muted-foreground">Long structured answers are displayed in the same expandable cards as the reference page.</p>
          <Textarea value={form.laqRaw} onChange={(e) => setForm((f) => ({ ...f, laqRaw: e.target.value }))} rows={12} className="mt-3 font-mono text-xs" placeholder={'## Question 1. Discuss the management of …\n\n### Model answer\n\n### Initial assessment\n- …'} />
        </section>
        </div>
      </details>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setPreviewOpen((v) => !v)}><Eye className="mr-2 h-4 w-4" />{previewOpen ? "Hide preview" : "Preview paper"}</Button>
        <Button variant="outline" onClick={() => save(false)} disabled={saving || extractBusy}><Save className="mr-2 h-4 w-4" />Save draft</Button>
        <Button onClick={() => { setDestinations(editingId ? destinations : ["past_papers", "exam_center", "full_papers"]); setDestinationOpen(true); }} disabled={saving || extractBusy}><Save className="mr-2 h-4 w-4" />{saving ? "Saving…" : "Publish complete paper"}</Button>
        <Button variant="ghost" onClick={reset} disabled={saving}><RotateCcw className="mr-2 h-4 w-4" />Clear form</Button>
      </div>

      {previewOpen && (
        <section className="rounded-2xl border border-border bg-muted/20 p-4 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div><h3 className="font-serif text-xl font-bold">Live student preview</h3><p className="text-xs text-muted-foreground">The same responsive components used by the published paper.</p></div>
            <div className="flex gap-2"><Button size="sm" variant={previewDevice === "mobile" ? "default" : "outline"} onClick={() => setPreviewDevice("mobile")}>Mobile</Button><Button size="sm" variant={previewDevice === "desktop" ? "default" : "outline"} onClick={() => setPreviewDevice("desktop")}>Desktop</Button></div>
          </div>
          <div className={previewDevice === "mobile" ? "mx-auto max-w-[390px] overflow-hidden rounded-2xl border border-border bg-background p-3" : "w-full rounded-2xl border border-border bg-background p-5 sm:p-7"}>
            <header className="rounded-2xl border border-border bg-card p-4 sm:p-6">
              <p className="text-[10px] font-bold uppercase tracking-widest text-primary">{form.university || "Mount Kenya University"} · {form.school || "School of Medicine"}</p>
              <h2 className="mt-2 font-serif text-xl font-bold leading-tight sm:text-3xl">{form.title || "Untitled examination paper"}</h2>
              <p className="mt-2 text-xs text-muted-foreground">{[form.academic_year ? `Year ${form.academic_year}` : null, form.unit, form.category, form.exam_type, form.exam_year, form.exam_date].filter(Boolean).join(" · ")}</p>
              {form.instructions && <p className="mt-3 rounded-xl bg-muted/60 p-3 text-sm">{form.instructions}</p>}
            </header>
            {mcqs.questions.length > 0 && <McqPracticeBank set={{ id: "full-paper-preview", title: form.title || "Full examination paper", slug: null, category: form.category || "", questions: mcqs.questions, exam_year: form.exam_year || null, source_type: "past_paper" } satisfies McqSetRow} track={false} />}
            {essays.length > 0 && <section className="mt-8"><h2 className="mb-4 font-serif text-2xl font-bold">Section B · Essay questions</h2><PaperBody text={toWrittenMarkdown(essays)} onClick={() => {}} showSubscribeModal={true} /></section>}
            {saqs.length > 0 && <section className="mt-8"><h2 className="mb-4 font-serif text-2xl font-bold">Section C · Short-answer questions</h2><PaperBody text={toWrittenMarkdown(saqs)} onClick={() => {}} showSubscribeModal={essays.length === 0} /></section>}
            {laqs.length > 0 && <section className="mt-8"><h2 className="mb-4 font-serif text-2xl font-bold">Section D · Long-answer questions</h2><PaperBody text={toWrittenMarkdown(laqs)} onClick={() => {}} showSubscribeModal={essays.length === 0 && saqs.length === 0} /></section>}
          </div>
        </section>
      )}

      <PublicationDestinationDialog open={destinationOpen} value={destinations} onChange={setDestinations} onCancel={() => setDestinationOpen(false)} onConfirm={() => { setDestinationOpen(false); void save(true, destinations); }} busy={saving} allowed={["past_papers", "exam_center", "full_papers", ...(mcqs.questions.length ? ["mcq_library" as const] : [])]} title="Where should this examination paper appear?" />

      <section className="rounded-2xl border border-border bg-muted/20 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="font-serif text-xl font-bold">Saved full papers</h3><p className="text-sm text-muted-foreground">Edit, publish or move a paper to the recycle bin.</p></div>
          <Button variant="outline" size="sm" onClick={() => void refresh()}>Refresh list</Button>
        </div>
        {rows.length === 0 ? <p className="py-8 text-sm text-muted-foreground">No full papers have been created yet.</p> : <ul className="mt-4 divide-y divide-border">
          {rows.map((paper) => <li key={paper.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0 flex-1"><p className="truncate font-semibold">{paper.title}</p><p className="mt-0.5 text-xs text-muted-foreground">{paper.academic_year ? `Year ${paper.academic_year}` : "All years"} · {paper.category} · {paper.exam_year || "Undated"} · {paper.mcqs?.length || 0} MCQs · {(paper.essay_questions?.length || 0) + (paper.short_answer_questions?.length || 0) + (paper.long_answer_questions?.length || 0)} written</p></div>
            <div className="flex items-center gap-2"><span className={paper.published ? "text-xs font-bold text-emerald-600" : "text-xs font-bold text-muted-foreground"}>{paper.published ? "Published" : "Draft"}</span>{paper.published && <Link to={`/papers/${paper.slug}`} target="_blank" className="text-xs font-bold text-primary hover:underline">View</Link>}<Button size="sm" variant="outline" onClick={() => edit(paper)}>Edit</Button><Button size="icon" variant="ghost" aria-label="Move to recycle bin" onClick={() => void remove(paper)}><Trash2 className="h-4 w-4" /></Button></div>
          </li>)}
        </ul>}
      </section>
    </div>
  );
}

export default function FullPaperPage() {
  const { slug } = useParams();
  const [paper, setPaper] = useState<FullPaper | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    if (!slug) return;
    supabase.from("full_papers").select("*").eq("slug", slug).eq("published", true).is("deleted_at", null).maybeSingle()
      .then(({ data, error }) => { if (active) setPaper(error ? null : data as FullPaper | null); });
    return () => { active = false; };
  }, [slug]);
  if (paper === undefined) return <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /> Loading examination paper…</div>;
  if (!paper) return <main className="mx-auto max-w-3xl px-4 py-16"><Link to="/papers" className="text-sm font-bold text-primary">← Back to past papers</Link><h1 className="mt-5 font-serif text-3xl font-bold">Paper not found</h1></main>;
  const section = (label: string, items: Written[], showSubscribeModal = false) => items.length ? <section className="mt-9"><h2 className="mb-4 font-serif text-2xl font-bold">{label}</h2><PaperBody text={toWrittenMarkdown(items)} onClick={() => {}} showSubscribeModal={showSubscribeModal} /></section> : null;
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <Helmet><title>{paper.meta_title || paper.title}</title><meta name="description" content={paper.meta_description || `Complete examination paper with ${paper.mcqs.length} MCQs and written questions with model answers.`} /><link rel="canonical" href={`https://www.ompathstudy.com/papers/${paper.slug}`} /></Helmet>
      <Link to="/papers" className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" /> Past papers</Link>
      <header className="mt-5 rounded-2xl border border-border bg-card p-5 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">{paper.university} · {paper.school}</p>
        <h1 className="mt-2 font-serif text-2xl font-bold leading-tight sm:text-4xl">{paper.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{[paper.academic_year ? `Year ${paper.academic_year}` : null, paper.unit, paper.category, paper.exam_type, paper.exam_year, paper.exam_date].filter(Boolean).join(" · ")}</p>
        {paper.duration_minutes && <p className="mt-2 text-sm font-semibold">Duration: {paper.duration_minutes} minutes</p>}
        {paper.instructions && <div className="mt-4 rounded-xl bg-muted/60 p-3 text-sm leading-relaxed"><strong>Instructions:</strong> {paper.instructions}</div>}
        {paper.introduction && <p className="mt-4 text-sm leading-relaxed">{paper.introduction}</p>}
      </header>
      <McqPracticeBank set={{ id: paper.id, title: paper.title, slug: null, category: paper.category, questions: paper.mcqs || [], exam_year: paper.exam_year, source_type: "past_paper" } satisfies McqSetRow} track={false} />
      {section("Section B · Essay questions", paper.essay_questions || [], (paper.essay_questions || []).length > 0)}
      {section("Section C · Short-answer questions", paper.short_answer_questions || [], !(paper.essay_questions || []).length)}
      {section("Section D · Long-answer questions", paper.long_answer_questions || [], !(paper.essay_questions || []).length && !(paper.short_answer_questions || []).length)}
      <div className="mt-10 border-t border-border pt-5 text-xs text-muted-foreground">OmpathStudy · Full examination paper · Written model answers are provided for revision.</div>
    </main>
  );
}
