import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { AlertTriangle, CheckCircle2, Loader2, Search, ShieldCheck } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

type ResourceKind = "article" | "mcq" | "flashcard";
type Resource = { id: string; title: string; category: string | null; kind: ResourceKind; slug: string | null };
type Topic = { id: string; title: string; unit_id: string };
type Mapping = { resource_type: ResourceKind; resource_id: string; topic_id: string; approved: boolean };

const normalise = (value: string) => value.toLowerCase().trim().replace(/\s+/g, " ").replace(/[^a-z0-9 ]/g, "");

export default function AdminRevisionResourceMappings() {
  const { isAdmin, loading: authLoading } = useAuth();
  const [resources, setResources] = useState<Resource[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | ResourceKind>("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!isAdmin) { setLoading(false); return; }
    let alive = true;
    (async () => {
      const [articleRows, mcqRows, flashRows, topicRows, mappingRows] = await Promise.all([
        supabase.from("articles").select("id,title,category,slug").eq("published", true).is("deleted_at", null).order("title").limit(1000),
        supabase.from("mcq_sets").select("id,title,category,slug").eq("published", true).is("deleted_at", null).order("title").limit(1000),
        supabase.from("flashcard_sets").select("id,title,category,slug").eq("published", true).is("deleted_at", null).order("title").limit(1000),
        supabase.from("syllabus_topics").select("id,title,unit_id").eq("published", true).order("title").limit(1000),
        supabase.from("resource_topics").select("resource_type,resource_id,topic_id,approved").limit(5000),
      ]);
      if (!alive) return;
      const failure = [articleRows, mcqRows, flashRows, topicRows, mappingRows].find((r) => r.error);
      if (failure?.error) setError(failure.error.message);
      const rows: Resource[] = [
        ...((articleRows.data || []) as Omit<Resource, "kind">[]).map((r) => ({ ...r, kind: "article" as const })),
        ...((mcqRows.data || []) as Omit<Resource, "kind">[]).map((r) => ({ ...r, kind: "mcq" as const })),
        ...((flashRows.data || []) as Omit<Resource, "kind">[]).map((r) => ({ ...r, kind: "flashcard" as const })),
      ];
      setResources(rows);
      setTopics((topicRows.data || []) as Topic[]);
      setMappings((mappingRows.data || []) as Mapping[]);
      setLoading(false);
    })().catch((e) => { if (alive) { setError(e instanceof Error ? e.message : "Could not load resources."); setLoading(false); } });
    return () => { alive = false; };
  }, [isAdmin]);

  const mappedKeys = useMemo(() => new Set(mappings.filter((m) => m.approved).map((m) => `${m.resource_type}:${m.resource_id}`)), [mappings]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return resources.filter((r) => (kind === "all" || r.kind === kind) && !mappedKeys.has(`${r.kind}:${r.id}`) &&
      (!q || r.title.toLowerCase().includes(q) || (r.category || "").toLowerCase().includes(q))).slice(0, 120);
  }, [resources, kind, query, mappedKeys]);

  const approve = async (resource: Resource) => {
    const topicId = selected[`${resource.kind}:${resource.id}`] || topics.find((t) => normalise(t.title) === normalise(resource.title))?.id || mappings.find((m) => m.resource_type === resource.kind && m.resource_id === resource.id && !m.approved)?.topic_id;
    if (!topicId) return;
    const exact = topics.find((t) => normalise(t.title) === normalise(resource.title));
    setSaving(resource.id); setError(""); setMessage("");
    const { error: saveError } = await supabase.from("resource_topics").upsert({
      resource_type: resource.kind,
      resource_id: resource.id,
      topic_id: topicId,
      relationship_type: "primary",
      relevance_score: exact?.id === topicId ? 1 : 0.8,
      approved: true,
    }, { onConflict: "resource_type,resource_id,topic_id,relationship_type" });
    setSaving(null);
    if (saveError) { setError(saveError.message); return; }
    setMappings((current) => [...current.filter((m) => !(m.resource_type === resource.kind && m.resource_id === resource.id && m.topic_id === topicId)), { resource_type: resource.kind, resource_id: resource.id, topic_id: topicId, approved: true }]);
    setMessage(`Approved mapping: “${resource.title}” → ${topics.find((t) => t.id === topicId)?.title || "selected topic"}.`);
  };

  if (authLoading || (isAdmin && loading)) return <main className="mx-auto flex min-h-[50vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></main>;
  if (!isAdmin) return <main className="mx-auto max-w-xl px-5 py-16 text-center"><h1 className="font-serif text-2xl font-bold">Administrator access required</h1><Link to="/login" className="mt-4 inline-block text-primary">Sign in</Link></main>;

  return <main className="mx-auto max-w-6xl px-5 py-8">
    <Helmet><title>Resource topic mappings | OmpathStudy</title><meta name="robots" content="noindex" /></Helmet>
    <nav className="mb-4 text-xs text-muted-foreground"><Link to="/admin" className="hover:text-primary">Admin</Link> › <Link to="/admin/revision-mappings" className="hover:text-primary">Revision mappings</Link> › Resources</nav>
    <p className="text-xs font-bold uppercase tracking-widest text-primary">Curriculum quality control</p>
    <h1 className="mt-1 font-serif text-3xl font-bold">Map learning resources to topics</h1>
    <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Connect published articles, MCQ banks and flashcard sets to the curated syllabus topics. Only exact title matches are suggested; all links require administrator approval. Existing approved links are excluded from this queue.</p>
    <div className="mt-5 flex flex-wrap gap-3">
      <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-border bg-card px-3"><Search className="h-4 w-4 text-muted-foreground" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search resources or categories" className="h-11 w-full bg-transparent text-sm outline-none" /></div>
      <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="h-11 rounded-xl border border-border bg-card px-3 text-sm"><option value="all">All resource types</option><option value="article">Articles</option><option value="mcq">MCQ banks</option><option value="flashcard">Flashcards</option></select>
      <div className="rounded-xl border border-border bg-card px-4 py-3 text-sm"><strong>{resources.length}</strong><span className="ml-2 text-muted-foreground">resources loaded</span></div>
    </div>
    {error && <p role="alert" className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    {message && <p role="status" className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm">{message}</p>}
    <div className="mt-5 space-y-3">
      {visible.map((resource) => {
        const key = `${resource.kind}:${resource.id}`;
        const exact = topics.filter((t) => normalise(t.title) === normalise(resource.title));
        const suggestion = exact.length === 1 ? exact[0].id : "";
        const current = mappings.find((m) => m.resource_type === resource.kind && m.resource_id === resource.id && !m.approved);
        return <article key={key} className="rounded-2xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0"><h2 className="font-semibold">{resource.title}</h2><p className="mt-1 text-xs text-muted-foreground">{resource.kind === "mcq" ? "MCQ bank" : resource.kind === "flashcard" ? "Flashcard set" : "Article"} · {resource.category || "No category"}</p></div>
            {suggestion ? <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary"><ShieldCheck className="h-3 w-3" /> Exact title match</span> : <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-[11px] text-muted-foreground"><AlertTriangle className="h-3 w-3" /> Manual review</span>}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select value={selected[key] || current?.topic_id || suggestion} onChange={(e) => setSelected((s) => ({ ...s, [key]: e.target.value }))} className="h-10 min-w-[240px] flex-1 rounded-lg border border-border bg-background px-3 text-sm">
              <option value="">Select syllabus topic</option>
              {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
            </select>
            <button type="button" disabled={!(selected[key] || current?.topic_id || suggestion) || saving === resource.id} onClick={() => void approve(resource)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50">{saving === resource.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Approve mapping</button>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">{suggestion ? "Suggested because the resource title exactly matches one published syllabus topic. Confirm relevance before approval." : "No exact topic-title match. Check the resource and syllabus topic before selecting a relationship."}</p>
        </article>;
      })}
      {!visible.length && <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No unmapped resources match this filter. More may exist beyond the first 1,000 records per resource type.</p>}
    </div>
    {visible.length === 120 && <p className="mt-4 text-center text-xs text-muted-foreground">Showing the first 120 matches. Refine your search to review more resources.</p>}
  </main>;
}
