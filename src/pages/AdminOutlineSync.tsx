import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarCheck, CheckCircle2, Loader2, Sparkles, Trash2, UploadCloud } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { STATIC_NOTES } from "@/data/staticNotes";
import { clearAcademicCache } from "@/lib/academic";
import { loadOutlineDocs, matchOutline, saveOutlineDocs, semesterLabel, useOutlineDocs, type OutlineDoc, type OutlineRow } from "@/lib/outlineSync";

const field = "h-11 w-full rounded-lg border border-border bg-background px-3 text-[15px] outline-none focus:border-primary";
const slugify = (value: string) => value.toLowerCase().trim().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const normalise = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export default function AdminOutlineSync() {
  const docs = useOutlineDocs();
  const [year, setYear] = useState(4);
  const [semester, setSemester] = useState("2");
  const [unit, setUnit] = useState("");
  const [courseCode, setCourseCode] = useState("");
  const [startDate, setStartDate] = useState("");
  const [text, setText] = useState("");
  const [rows, setRows] = useState<OutlineRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [structureReady, setStructureReady] = useState(false);
  useEffect(() => { void loadOutlineDocs(true); }, []);

  const read = async () => {
    setBusy(true); setMsg(""); setStructureReady(false);
    try {
      const { data } = await supabase.auth.getSession();
      const r = await fetch("/api/outline-parse", { method: "POST", headers: { "content-type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` }, body: JSON.stringify({ text, year, semester, unit }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Could not read it (${r.status}).`);
      if (Number.isInteger(j.year) && j.year >= 1 && j.year <= 6) setYear(j.year);
      if (Number.isInteger(j.semester) && j.semester >= 1 && j.semester <= 3) setSemester(String(j.semester));
      if (j.unit) setUnit(String(j.unit));
      if (j.course_code) setCourseCode(String(j.course_code));
      setRows((j.items as Omit<OutlineRow, "id">[]).map((x, i) => ({ id: `r${Date.now()}${i}`, week: x.week ?? "", topic: x.topic, lecturer: x.lecturer ?? "", detail: x.detail ?? "" })));
      setStructureReady(true);
      setMsg(`AI extracted ${j.items.length} teaching topics${j.unit ? ` for ${j.unit}` : ""}. Check the curriculum details and topics before approving.`);
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };

  const save = async () => {
    const cleanRows = rows.filter((r) => r.topic.trim());
    const semesterNumber = Number(semester);
    if (!cleanRows.length || !unit.trim() || ![1, 2, 3].includes(semesterNumber)) return;
    setBusy(true); setMsg("");
    try {
      const { data: yearRow, error: yearError } = await supabase.from("academic_years").select("id").eq("year_number", year).maybeSingle();
      if (yearError) throw yearError;
      if (!yearRow?.id) throw new Error(`Year ${year} is not configured in the academic catalogue.`);

      const { data: semesterRow, error: semesterError } = await supabase.from("semesters").upsert({
        academic_year_id: yearRow.id, semester_number: semesterNumber,
        title: `Semester ${semesterNumber}`, display_order: semesterNumber,
      }, { onConflict: "academic_year_id,semester_number" }).select("id").single();
      if (semesterError) throw semesterError;

      const unitSlug = slugify(unit);
      if (!unitSlug) throw new Error("The unit name is not valid.");
      const { data: existingUnit, error: findUnitError } = await supabase.from("units").select("id").eq("academic_year_id", yearRow.id).eq("slug", unitSlug).maybeSingle();
      if (findUnitError) throw findUnitError;
      let unitId = existingUnit?.id as string | undefined;
      if (unitId) {
        const patch: Record<string, unknown> = { semester_id: semesterRow.id };
        if (courseCode.trim()) patch.course_code = courseCode.trim();
        const { error } = await supabase.from("units").update(patch).eq("id", unitId);
        if (error) throw error;
      } else {
        const { data: inserted, error } = await supabase.from("units").insert({
          academic_year_id: yearRow.id, semester_id: semesterRow.id, name: unit.trim(),
          slug: unitSlug, short_name: null, course_code: courseCode.trim() || null,
          description: null, display_order: 999, published: true,
        }).select("id").single();
        if (error) throw error;
        unitId = inserted.id;
      }
      if (!unitId) throw new Error("The unit could not be created or located.");

      const { data: existingTopics, error: topicReadError } = await supabase.from("syllabus_topics").select("title").eq("unit_id", unitId).limit(2000);
      if (topicReadError) throw topicReadError;
      const known = new Set((existingTopics || []).map((t) => normalise(t.title)));
      const additions = cleanRows.filter((r) => !known.has(normalise(r.topic))).map((r, i) => ({
        unit_id: unitId, title: r.topic.trim(), description: r.detail.trim() || null,
        display_order: (existingTopics?.length || 0) + i + 1, importance: "core", published: true,
      }));
      if (additions.length) {
        const { error } = await supabase.from("syllabus_topics").insert(additions);
        if (error) throw error;
      }

      const id = `y${year}-s${semester}-${unitSlug}`;
      const doc: OutlineDoc = { id, year, semester, unit: unit.trim(), startDate, rows: cleanRows };
      await saveOutlineDocs([...docs.filter((d) => d.id !== id), doc]);
      clearAcademicCache();
      setRows([]); setText(""); setStructureReady(false);
      setMsg(`Approved. Year ${year} · Semester ${semester} · ${unit}. Added ${additions.length} new syllabus topics; ${cleanRows.length - additions.length} already existed. The teaching weeks and lecturer details were also saved.`);
    } catch (e) { setMsg((e as Error).message || "Could not save the curriculum."); } finally { setBusy(false); }
  };

  const unmatched = useMemo(() => (docs.length ? STATIC_NOTES.filter((n) => !n.paper && !matchOutline(docs, { title: n.title, year: n.year, unit: n.unit })).slice(0, 40) : []), [docs]);

  return (
    <main className="mx-auto max-w-4xl px-5 py-10">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">AI curriculum administration</p>
      <h1 className="mt-1 font-serif text-3xl font-bold sm:text-4xl">Add a semester or unit with AI</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Upload or paste a course outline. AI extracts the year, semester, unit, teaching topics, weeks and lecturers. You review one proposed batch, then approve it. OmpathStudy creates the missing semester/unit/topic records and keeps the teaching schedule—no manual row-by-row setup.</p>

      <section className="mt-7 space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6">
        <div className="flex items-center gap-2 font-semibold"><UploadCloud className="h-5 w-5 text-primary" /> Source material</div>
        <textarea className="min-h-[190px] w-full rounded-xl border border-border bg-background p-3 text-sm outline-none focus:border-primary" placeholder="Paste the course outline or curriculum text here…" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="text-sm text-muted-foreground">Or load a text file (.txt, .md, .csv)
            <input type="file" accept=".txt,.md,.csv,text/plain,text/markdown,text/csv" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); }} className="mt-1 block max-w-full text-xs" />
          </label>
          <button type="button" disabled={busy || text.trim().length < 40} onClick={read} className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Let AI organise this</button>
        </div>
      </section>

      {structureReady && (
        <section className="mt-6 rounded-2xl border border-primary/30 bg-primary/5 p-4 sm:p-6">
          <div className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-primary" /><h2 className="font-semibold">AI-proposed curriculum structure</h2></div>
          <p className="mt-1 text-xs text-muted-foreground">Check the detected details. Edit only if the source was unclear or AI misread it.</p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="text-xs font-semibold">Year<select className={field} value={year} onChange={(e) => setYear(Number(e.target.value))}>{[1, 2, 3, 4, 5, 6].map((y) => <option key={y} value={y}>Year {y}</option>)}</select></label>
            <label className="text-xs font-semibold">Semester<select className={field} value={semester} onChange={(e) => setSemester(e.target.value)}>{["1", "2", "3"].map((s) => <option key={s} value={s}>Semester {s}</option>)}</select></label>
            <label className="col-span-2 text-xs font-semibold">Unit / course name<input className={field} placeholder="AI will identify this" value={unit} onChange={(e) => setUnit(e.target.value)} /></label>
            <label className="col-span-2 text-xs font-semibold sm:col-span-1">Course code (optional)<input className={field} value={courseCode} onChange={(e) => setCourseCode(e.target.value)} placeholder="If stated" /></label>
            <label className="col-span-2 text-xs font-semibold sm:col-span-3">Week 1 start date (optional)<input type="date" className={field} value={startDate} onChange={(e) => setStartDate(e.target.value)} /></label>
          </div>
          <div className="mt-5 flex items-center justify-between gap-3"><h3 className="font-semibold">Extracted teaching topics ({rows.length})</h3><span className="text-xs text-muted-foreground">Review and edit before approval</span></div>
          <ul className="mt-3 space-y-2">
            {rows.map((r) => <li key={r.id} className="grid gap-2 rounded-xl border border-border bg-background p-3 sm:grid-cols-[90px_minmax(0,1fr)_160px_auto]">
              <input className={field} value={r.week} aria-label="Teaching week" placeholder="Week" onChange={(e) => setRows(rows.map((x) => x.id === r.id ? { ...x, week: e.target.value } : x))} />
              <div className="space-y-1"><input className={field} value={r.topic} aria-label="Topic" onChange={(e) => setRows(rows.map((x) => x.id === r.id ? { ...x, topic: e.target.value } : x))} /><input className="h-8 w-full rounded-lg border border-border bg-background px-3 text-xs" value={r.detail} placeholder="Short description (optional)" onChange={(e) => setRows(rows.map((x) => x.id === r.id ? { ...x, detail: e.target.value } : x))} /></div>
              <input className={field} value={r.lecturer} placeholder="Lecturer" aria-label="Lecturer" onChange={(e) => setRows(rows.map((x) => x.id === r.id ? { ...x, lecturer: e.target.value } : x))} />
              <button type="button" aria-label="Remove topic" onClick={() => setRows(rows.filter((x) => x.id !== r.id))} className="p-2 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
            </li>)}
          </ul>
          <label className="mt-4 block text-xs font-semibold">First day of week 1<input type="date" className={field} value={startDate} onChange={(e) => setStartDate(e.target.value)} /></label>
          <button type="button" disabled={busy || !unit.trim() || !rows.some((r) => r.topic.trim())} onClick={() => void save()} className="mt-5 inline-flex h-12 items-center gap-2 rounded-full bg-primary px-7 text-sm font-bold text-primary-foreground disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Approve and add to curriculum</button>
          <p className="mt-2 text-xs text-muted-foreground">Approval adds missing curriculum records only. Existing topics are preserved and not duplicated. Teaching weeks and lecturers are stored in the outline schedule.</p>
        </section>
      )}

      {msg && <p role="status" className="mt-4 rounded-xl border border-border bg-card p-3 text-sm font-medium">{msg}</p>}

      <section className="mt-12">
        <h2 className="font-serif text-2xl font-bold">Saved teaching outlines</h2>
        {docs.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">None yet.</p> : <ul className="mt-3 space-y-2">{docs.map((d) => <li key={d.id} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3"><CalendarCheck className="h-4 w-4 text-primary" /><span className="min-w-0 flex-1 text-sm font-semibold">Year {d.year} · {semesterLabel(d.semester)}{d.unit ? ` · ${d.unit}` : ""} <span className="font-normal text-muted-foreground">({d.rows.length} topics)</span></span><button type="button" onClick={async () => { if (window.confirm("Remove this teaching outline? This does not delete curriculum topics.")) await saveOutlineDocs(docs.filter((x) => x.id !== d.id)); }} className="text-xs font-semibold text-muted-foreground hover:text-destructive">Remove outline</button></li>)}</ul>}
      </section>

      {unmatched.length > 0 && <section className="mt-10"><h2 className="font-serif text-xl font-bold">Notes not yet matched to an outline</h2><ul className="mt-3 space-y-1">{unmatched.map((n) => <li key={n.slug}><Link to={`/notes/${n.slug}`} className="text-sm font-semibold hover:text-primary">{n.title}</Link></li>)}</ul></section>}
    </main>
  );
}
