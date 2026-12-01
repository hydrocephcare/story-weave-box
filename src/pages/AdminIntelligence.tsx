import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, BookOpen, ExternalLink, GraduationCap, Globe2, MousePointerClick, RefreshCw, Search, Users, Activity, FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type Row = Record<string, string | number | null>;
type Intelligence = {
  since: string;
  topPages: { path: string; views: number }[];
  topSearches: { query: string; searches: number; zero_results: number }[];
  academicYears: { study_year: number; accounts: number; active_users: number; events: number; resource_opens: number; mcq_answers: number }[];
  studentActivity: { first_name: string; study_year: number | null; active_days: number; events: number; resource_opens: number; mcq_answers: number; flashcard_reviews: number; exam_starts: number; exam_completes: number }[];
  navigation: { label: string; target: string; clicks: number }[];
  acquisition: { source: string; visits: number }[];
  engagement: { event_name: string; events: number }[];
};
const PERIODS = [{ value: 7, label: "7 days" }, { value: 30, label: "30 days" }, { value: 90, label: "90 days" }, { value: 365, label: "12 months" }];
const fmt = (v: number) => Number(v || 0).toLocaleString("en-GB");
const yearLabel = (y: number | null) => y ? `Year ${y}` : "Not set";
const card = "rounded-2xl border border-border bg-card p-4 sm:p-5";
const tabs = [
  ["overview", "Overview"], ["pages", "Popular pages"], ["searches", "Site searches"],
  ["years", "Academic years"], ["students", "Active students"], ["navigation", "Navigation"],
  ["acquisition", "Traffic sources"], ["learning", "Learning activity"], ["google", "Google Search"],
] as const;

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-7 text-center text-sm text-muted-foreground">{children}</p>;
}
function Rows({ rows, label, value }: { rows: { label: string; value: number }[]; label: string; value: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <Empty>No data yet. New activity will appear here after analytics is deployed.</Empty>;
  return <div className="mt-3 space-y-3">{rows.map((r) => <div key={r.label}>
    <div className="flex items-start justify-between gap-3 text-sm"><span className="min-w-0 break-all font-medium">{r.label}</span><span className="shrink-0 tabular-nums text-muted-foreground">{fmt(r.value)}</span></div>
    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(1, r.value / max * 100)}%` }} /></div>
  </div>)}</div>;
}

export default function AdminIntelligence() {
  const [days, setDays] = useState(30);
  const [tab, setTab] = useState<(typeof tabs)[number][0]>("overview");
  const [data, setData] = useState<Intelligence | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    const { data: result, error: issue } = await (supabase as any).rpc("admin_site_intelligence", { p_days: days });
    if (issue) setError(issue.message || "Could not load analytics.");
    else setData(result as Intelligence);
    setLoading(false);
  }, [days]);
  useEffect(() => { void load(); }, [load]);

  const totals = useMemo(() => ({
    pageViews: data?.topPages.reduce((s, x) => s + Number(x.views || 0), 0) ?? 0,
    searches: data?.topSearches.reduce((s, x) => s + Number(x.searches || 0), 0) ?? 0,
    activeStudents: data?.academicYears.reduce((s, x) => s + Number(x.active_users || 0), 0) ?? 0,
    navClicks: data?.navigation.reduce((s, x) => s + Number(x.clicks || 0), 0) ?? 0,
  }), [data]);

  return <main className="mx-auto min-w-0 max-w-6xl px-4 py-5 sm:px-6 sm:py-9">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Admin intelligence</p>
        <h1 className="mt-1 font-serif text-3xl font-bold sm:text-4xl">How OmpathStudy is used</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Page popularity, internal searches, academic-year usage, navigation, learning activity and acquisition. Student reporting shows first names and daily totals only.</p></div>
      <div className="flex items-center gap-2">
        <select aria-label="Analytics period" value={days} onChange={(e) => setDays(Number(e.target.value))} className="h-10 rounded-full border border-border bg-background px-3 text-sm font-semibold">
          {PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
        <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 text-sm font-semibold"><RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} /> Refresh</button>
      </div>
    </div>

    <div className="mt-6 flex gap-2 overflow-x-auto pb-2" role="tablist" aria-label="Analytics sections">
      {tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold ${tab === id ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary/50"}`}>{label}</button>)}
    </div>
    {error && <div role="alert" className="mt-5 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}
    {loading && !data && <div className="mt-8 flex items-center gap-2 text-sm text-muted-foreground"><RefreshCw className="h-4 w-4 animate-spin" /> Loading analytics…</div>}
    {data && <>
      {tab === "overview" && <>
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[[FileText,"Tracked page views",totals.pageViews],[Search,"Internal searches",totals.searches],[Users,"Active student accounts",totals.activeStudents],[MousePointerClick,"Navigation clicks",totals.navClicks]].map(([Icon,label,value]: any) => <section key={label} className={card}><Icon className="h-5 w-5 text-primary" /><p className="mt-3 font-serif text-3xl font-bold tabular-nums">{fmt(value)}</p><p className="text-xs text-muted-foreground">{label}</p></section>)}
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <section className={card}><h2 className="font-serif text-xl font-bold">Most visited pages</h2><Rows rows={data.topPages.slice(0,6).map(x=>({label:x.path,value:Number(x.views)}))} label="Page" value="Views" /></section>
          <section className={card}><h2 className="font-serif text-xl font-bold">Most searched terms</h2><Rows rows={data.topSearches.slice(0,6).map(x=>({label:x.query,value:Number(x.searches)}))} label="Query" value="Searches" /></section>
          <section className={card}><h2 className="font-serif text-xl font-bold">Academic year activity</h2><Rows rows={data.academicYears.map(x=>({label:yearLabel(x.study_year),value:Number(x.events)}))} label="Year" value="Events" /></section>
          <section className={card}><h2 className="font-serif text-xl font-bold">Where visitors come from</h2><Rows rows={data.acquisition.map(x=>({label:x.source,value:Number(x.visits)}))} label="Source" value="Visits" /></section>
        </div>
      </>}
      {tab === "pages" && <section className={`${card} mt-5`}><div className="flex items-center gap-2"><BookOpen className="h-5 w-5 text-primary" /><h2 className="font-serif text-xl font-bold">Most accessed pages</h2></div><p className="mt-1 text-xs text-muted-foreground">Top 100 routes, ranked by page views during the selected period.</p>
        <div className="mt-4 divide-y divide-border">{data.topPages.map((x,i)=><div key={x.path} className="flex items-center gap-3 py-3"><span className="w-7 text-xs text-muted-foreground">{i+1}.</span><a className="min-w-0 flex-1 break-all text-sm font-medium text-primary hover:underline" href={`https://www.ompathstudy.com${x.path}`} target="_blank" rel="noreferrer">{x.path}</a><span className="shrink-0 text-sm font-bold tabular-nums">{fmt(x.views)}</span></div>)}{!data.topPages.length&&<Empty>Page-level counts begin after this analytics update goes live.</Empty>}</div></section>}
      {tab === "searches" && <section className={`${card} mt-5`}><div className="flex items-center gap-2"><Search className="h-5 w-5 text-primary" /><h2 className="font-serif text-xl font-bold">What students search for inside OmpathStudy</h2></div><p className="mt-1 text-xs text-muted-foreground">Search terms are anonymised and aggregated. No search is attached to a student account.</p>
        <div className="mt-4 divide-y divide-border">{data.topSearches.map((x,i)=><div key={x.query} className="grid grid-cols-[2rem_1fr_auto_auto] items-center gap-2 py-3 text-sm"><span className="text-muted-foreground">{i+1}</span><span className="break-words font-medium">{x.query}</span><span className="tabular-nums">{fmt(x.searches)} searches</span><span className={`text-xs ${x.zero_results ? "text-amber-600" : "text-muted-foreground"}`}>{fmt(x.zero_results)} no results</span></div>)}{!data.topSearches.length&&<Empty>Search reports will populate as students submit searches after deployment.</Empty>}</div></section>}
      {tab === "years" && <section className={`${card} mt-5`}><div className="flex items-center gap-2"><GraduationCap className="h-5 w-5 text-primary" /><h2 className="font-serif text-xl font-bold">Which academic years use the platform most?</h2></div><p className="mt-1 text-xs text-muted-foreground">Accounts come from learner profiles; active users and activity count only accounts with recorded learning events in the selected period.</p>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="text-xs text-muted-foreground"><tr><th className="py-2">Academic year</th><th>Registered accounts</th><th>Active students</th><th>Learning events</th><th>Resource opens</th><th>MCQ answers</th></tr></thead><tbody>{data.academicYears.map(x=><tr key={x.study_year} className="border-t border-border"><td className="py-3 font-semibold">{yearLabel(x.study_year)}</td><td>{fmt(x.accounts)}</td><td>{fmt(x.active_users)}</td><td>{fmt(x.events)}</td><td>{fmt(x.resource_opens)}</td><td>{fmt(x.mcq_answers)}</td></tr>)}</tbody></table>{!data.academicYears.length&&<Empty>No academic-year profiles found.</Empty>}</div></section>}
      {tab === "students" && <section className={`${card} mt-5`}><div className="flex items-center gap-2"><Users className="h-5 w-5 text-primary" /><h2 className="font-serif text-xl font-bold">Most active registered students</h2></div><p className="mt-1 text-xs text-muted-foreground">First name, academic year and daily learning totals only. No per-student page history, search history, email or phone number is exposed.</p>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="text-xs text-muted-foreground"><tr><th className="py-2">Student</th><th>Year</th><th>Active days</th><th>Learning events</th><th>Resources opened</th><th>MCQ answers</th></tr></thead><tbody>{data.studentActivity.map((x,i)=><tr key={i} className="border-t border-border"><td className="py-3 font-semibold">{x.first_name}</td><td>{yearLabel(x.study_year)}</td><td>{fmt(x.active_days)}</td><td>{fmt(x.events)}</td><td>{fmt(x.resource_opens)}</td><td>{fmt(x.mcq_answers)}</td></tr>)}</tbody></table>{!data.studentActivity.length&&<Empty>Named activity starts accumulating after this update. Existing historic activity was aggregate-only.</Empty>}</div></section>}
      {tab === "navigation" && <section className={`${card} mt-5`}><div className="flex items-center gap-2"><MousePointerClick className="h-5 w-5 text-primary" /><h2 className="font-serif text-xl font-bold">Navigation and tab clicks</h2></div><Rows rows={data.navigation.map(x=>({label:`${x.label} → ${x.target}`,value:Number(x.clicks)}))} label="Navigation item" value="Clicks" /></section>}
      {tab === "acquisition" && <section className={`${card} mt-5`}><div className="flex items-center gap-2"><Globe2 className="h-5 w-5 text-primary" /><h2 className="font-serif text-xl font-bold">Traffic acquisition</h2></div><p className="mt-1 text-xs text-muted-foreground">Referral categories derived from the referring domain: Google, Bing, social, other referral and direct.</p><Rows rows={data.acquisition.map(x=>({label:x.source,value:Number(x.visits)}))} label="Source" value="Visits" /></section>}
      {tab === "learning" && <section className={`${card} mt-5`}><div className="flex items-center gap-2"><Activity className="h-5 w-5 text-primary" /><h2 className="font-serif text-xl font-bold">Learning engagement</h2></div><p className="mt-1 text-xs text-muted-foreground">Aggregate course opens, resource opens, MCQ answers, flashcard reviews and exam activity. No question or answer content is collected.</p><Rows rows={data.engagement.map(x=>({label:x.event_name.replaceAll("_"," "),value:Number(x.events)}))} label="Event" value="Events" /></section>}
      {tab === "google" && <section className={`${card} mt-5`}><div className="flex items-center gap-2"><Globe2 className="h-5 w-5 text-primary" /><h2 className="font-serif text-xl font-bold">Google Search performance</h2></div><p className="mt-2 text-sm text-muted-foreground">Google Search Console provides the authoritative clicks, impressions, click-through rate and average position for queries and pages. The website's own analytics cannot calculate Google rankings. The Google property is available separately; a secure website-side Google connection is required before those metrics can refresh inside this admin page.</p><a href="https://search.google.com/search-console?resource_id=sc-domain%3Aompathstudy.com" target="_blank" rel="noreferrer" className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground">Open OmpathStudy in Search Console <ExternalLink className="h-4 w-4" /></a><p className="mt-3 text-xs text-muted-foreground">Once connected, this section should show query and page rankings, impressions, clicks, CTR, average position, indexing status and changes over time.</p></section>}
    </>}
    <p className="mt-6 text-xs text-muted-foreground">Analytics period uses East Africa Time. New page, search and navigation reports start accumulating after the updated site is live; historical records cannot be reconstructed where the old tracker did not record them.</p>
  </main>;
}
