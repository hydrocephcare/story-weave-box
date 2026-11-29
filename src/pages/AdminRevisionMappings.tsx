import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { AlertTriangle, CheckCircle2, Loader2, Search, ShieldCheck } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { getAcademicYears, getUnitsForYear, type Unit } from "@/lib/academic";

type TopicCandidate = { slug: string; name: string; category: string | null; status: string };
type YearOption = { id: string; year_number: number };

const normalise = (value: string) => value.toLowerCase().replace(/&/g, "and").replace(/paediatrics/g, "pediatrics").replace(/^year\s*\d\s*:\s*/i, "").replace(/[^a-z0-9]/g, "");

export default function AdminRevisionMappings() {
  const { isAdmin, loading: authLoading } = useAuth();
  const [topics, setTopics] = useState<TopicCandidate[]>([]);
  const [years, setYears] = useState<YearOption[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isAdmin) { setLoading(false); return; }
    let alive = true;
    (async () => {
      const [yearRows, topicResult] = await Promise.all([
        getAcademicYears(),
        supabase.from("topic_pages").select("slug,name,category,status").eq("status", "published").order("name").limit(1000),
      ]);
      if (!alive) return;
      setYears(yearRows.map((y) => ({ id: y.id, year_number: y.year_number })));
      setTopics((topicResult.data || []) as TopicCandidate[]);
      if (topicResult.error) setError(topicResult.error.message);
      const unitRows = await Promise.all(yearRows.map((y) => getUnitsForYear(y.year_number)));
      if (!alive) return;
      const allUnits = unitRows.flat();
      setUnits(allUnits);
      setSelected(Object.fromEntries(((topicResult.data || []) as TopicCandidate[]).map((topic) => {
        const category = normalise(topic.category || "");
        const exact = allUnits.filter((unit) => [unit.legacy_category, unit.name, unit.short_name].filter(Boolean).some((name) => normalise(String(name)) === category));
        return [topic.slug, exact.length === 1 ? exact[0].id : ""];
      })));
      setLoading(false);
    })().catch((e) => { if (alive) { setError(e instanceof Error ? e.message : "Could not load mapping candidates."); setLoading(false); } });
    return () => { alive = false; };
  }, [isAdmin]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return topics.filter((topic) => !q || topic.name.toLowerCase().includes(q) || (topic.category || "").toLowerCase().includes(q)).slice(0, 100);
  }, [topics, query]);

  const approve = async (topic: TopicCandidate) => {
    const unitId = selected[topic.slug];
    if (!unitId) return;
    const unit = units.find((row) => row.id === unitId);
    if (!unit) return;
    setSaving(topic.slug); setError(""); setMessage("");
    const { error: saveError } = await supabase.from("medical_concepts").upsert({
      canonical_term: topic.name.trim(),
      unit_id: unit.id,
      approved: true,
      enabled: true,
    }, { onConflict: "canonical_term" });
    setSaving(null);
    if (saveError) { setError(saveError.message); return; }
    setMessage(`Approved “${topic.name}” → ${unit.name}. This creates a curated concept-to-unit mapping; it does not claim a specific syllabus-topic link.`);
  };

  if (authLoading || (isAdmin && loading)) return <main className="mx-auto flex min-h-[50vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></main>;
  if (!isAdmin) return <main className="mx-auto max-w-xl px-5 py-16 text-center"><h1 className="font-serif text-2xl font-bold">Administrator access required</h1><Link to="/login" className="mt-4 inline-block text-primary">Sign in</Link></main>;

  return <main className="mx-auto max-w-6xl px-5 py-8">
    <Helmet><title>Revision mappings | OmpathStudy</title><meta name="robots" content="noindex" /></Helmet>
    <nav className="mb-4 text-xs text-muted-foreground"><Link to="/admin" className="hover:text-primary">Admin</Link> › <span className="text-foreground">Revision mappings</span></nav>
    <p className="text-xs font-bold uppercase tracking-widest text-primary">Curriculum quality control</p>
    <h1 className="mt-1 font-serif text-3xl font-bold">Revision topic mappings</h1>
    <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Review published topic pages and explicitly approve their canonical medical concept → academic unit relationship. Suggestions are based only on exact category/unit-name matches. No topic is mapped automatically.</p>
    <div className="mt-5 flex flex-wrap gap-3">
      <div className="flex min-w-[240px] flex-1 items-center gap-2 rounded-xl border border-border bg-card px-3"><Search className="h-4 w-4 text-muted-foreground" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search topic pages or categories" className="h-11 w-full bg-transparent text-sm outline-none" /></div>
      <div className="rounded-xl border border-border bg-card px-4 py-3 text-sm"><strong>{topics.length}</strong><span className="ml-2 text-muted-foreground">published topic pages loaded</span></div>
    </div>
    {error && <p role="alert" className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    {message && <p role="status" className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm">{message}</p>}
    <div className="mt-5 space-y-3">
      {filtered.map((topic) => {
        const category = normalise(topic.category || "");
        const exact = units.filter((unit) => [unit.legacy_category, unit.name, unit.short_name].filter(Boolean).some((name) => normalise(String(name)) === category));
        const suggested = exact.length === 1;
        return <article key={topic.slug} className="rounded-2xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0"><h2 className="font-semibold">{topic.name}</h2><p className="mt-1 text-xs text-muted-foreground">{topic.category || "No category"} · <Link to={`/topic/${topic.slug}`} className="text-primary hover:underline">Open topic page</Link></p></div>
            {suggested ? <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary"><ShieldCheck className="h-3 w-3" /> Exact category match</span> : <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-[11px] text-muted-foreground"><AlertTriangle className="h-3 w-3" /> Manual review</span>}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select value={selected[topic.slug] || ""} onChange={(e) => setSelected((s) => ({ ...s, [topic.slug]: e.target.value }))} className="h-10 min-w-[220px] flex-1 rounded-lg border border-border bg-background px-3 text-sm">
              <option value="">Select academic unit</option>
              {years.map((year) => <optgroup key={year.id} label={`Year ${year.year_number}`}>{units.filter((unit) => unit.academic_year_id === year.id).map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}</optgroup>)}
            </select>
            <button type="button" disabled={!selected[topic.slug] || saving === topic.slug} onClick={() => void approve(topic)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50">{saving === topic.slug ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Approve mapping</button>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">{suggested ? `Suggestion: exact normalised match against ${exact[0].legacy_category || exact[0].name}. Approval is still manual.` : "No unique exact match. Choose a unit only after checking the topic content and curriculum."}</p>
        </article>;
      })}
      {!filtered.length && <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No topic pages match this search.</p>}
    </div>
    {topics.length > 0 && filtered.length === 100 && <p className="mt-4 text-center text-xs text-muted-foreground">Showing the first 100 matches. Refine your search to review more pages.</p>}
  </main>;
}
