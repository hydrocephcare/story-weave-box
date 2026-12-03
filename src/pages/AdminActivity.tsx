import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, RefreshCw, CheckCircle2, AlertTriangle, Clock3, ExternalLink, Bell, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import AdminErrors from "@/components/AdminErrors";

type Db = { from: (t: string) => any; rpc: (f: string, a?: Record<string, unknown>) => Promise<{ data: any; error: unknown }> };
type WorkflowRun = { id: string; github_run_id: number; workflow_name: string; status: string; started_at: string; completed_at: string | null; success_steps: number; failed_steps: number; run_url: string | null; summary: Record<string, string> };
type WorkflowNotification = { id: string; run_id: string; title: string; message: string; created_at: string };
const MILESTONES = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];
const passed = (n: number) => [...MILESTONES].reverse().find((m) => n >= m) ?? 0;
interface Key { provider: string; ok: boolean; status: number; configuredKeys: number }

/** /admin/activity: aggregate usage counts, AI key health and content queues. No individual student activity is shown. */
export default function AdminActivity() {
  const db = supabase as unknown as Db;
  const [busy, setBusy] = useState(true);
  const [counts, setCounts] = useState<{ drafts: number | null; polish: Record<string, number>; searches: number }>({ drafts: null, polish: {}, searches: 0 });
  const [keys, setKeys] = useState<Key[] | null>(null);
  const [keyMsg, setKeyMsg] = useState("");
  const [growth, setGrowth] = useState<{ accounts: number; newWeek: number; visitors: number; online: number } | null>(null);
  const [party, setParty] = useState<string[]>([]);
  const [workflowRuns, setWorkflowRuns] = useState<WorkflowRun[] | null>(null);
  const [workflowNotifications, setWorkflowNotifications] = useState<WorkflowNotification[]>([]);
  const [workflowError, setWorkflowError] = useState("");
  const [workflowBusy, setWorkflowBusy] = useState(false);
  const loadWorkflowActivity = useCallback(async (quiet = false) => {
    if (!quiet) setWorkflowBusy(true);
    setWorkflowError("");
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const [runs, notifications] = await Promise.all([
      db.from("admin_workflow_runs").select("id,github_run_id,workflow_name,status,started_at,completed_at,success_steps,failed_steps,run_url,summary").gte("started_at", since).order("started_at", { ascending: false }).limit(100),
      db.from("admin_workflow_notifications").select("id,run_id,title,message,created_at").is("read_at", null).is("resolved_at", null).order("created_at", { ascending: false }).limit(10),
    ]);
    if (runs.error) setWorkflowError("Workflow history could not be loaded. Check the Neon workflow activity migration and Data API access.");
    else setWorkflowRuns((runs.data || []) as WorkflowRun[]);
    if (!notifications.error) setWorkflowNotifications((notifications.data || []) as WorkflowNotification[]);
    if (!quiet) setWorkflowBusy(false);
  }, [db]);
  useEffect(() => {
    (async () => {
      const { data: stats } = await db.rpc("admin_site_stats", { p_days: 7 });
      const g = {
        accounts: Number(stats?.accounts?.total ?? 0),
        newWeek: Number(stats?.accounts?.new ?? 0),
        visitors: Number(stats?.totals?.visitors ?? 0),
        online: Number(stats?.online?.total ?? 0),
      };
      setGrowth(g);
      // congratulate once for each round number passed (remembered on this device)
      try {
        const seen = JSON.parse(localStorage.getItem("ompath_milestones") ?? "{}") as Record<string, number>;
        const notes: string[] = [];
        const a = passed(g.accounts); if (a > (seen.accounts ?? 0)) { notes.push(`Congratulations! ${a.toLocaleString()} people now have an account on Ompath Study.`); seen.accounts = a; }
        const v = passed(g.visitors); if (v > (seen.visitors ?? 0)) { notes.push(`Congratulations! ${v.toLocaleString()} different people visited in the last 7 days.`); seen.visitors = v; }
        localStorage.setItem("ompath_milestones", JSON.stringify(seen));
        setParty(notes);
      } catch { /* storage blocked */ }
    })();
  }, [db]);

  useEffect(() => {
    void loadWorkflowActivity();
    const timer = window.setInterval(() => void loadWorkflowActivity(true), 60000);
    return () => window.clearInterval(timer);
  }, [loadWorkflowActivity]);

  useEffect(() => {
    (async () => {
      const [engagement, drafts, polish] = await Promise.all([
        db.rpc("admin_site_engagement", { p_days: 7 }),
        db.from("ai_drafts").select("id", { count: "exact", head: true }).eq("status", "pending"),
        db.from("blog_polish").select("status").limit(3000),
      ]);
      const polishCounts: Record<string, number> = {};
      for (const row of (polish.data ?? []) as { status: string }[]) polishCounts[row.status] = (polishCounts[row.status] ?? 0) + 1;
      setCounts({
        drafts: drafts.error ? null : drafts.count ?? 0,
        polish: polishCounts,
        searches: Number(engagement.data?.counts?.searches ?? 0),
      });
      setBusy(false);
    })();
  }, [db]);

  const checkKeys = async () => {
    setKeyMsg("Checking Supabase AI providers…");
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error || !session?.access_token) { setKeyMsg("Sign in with an administrator account first."); return; }
      const r = await fetch("https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: "sb_publishable_HdlAHkp2wXjRCYqWLnPckw_dOUcjEVP",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ task: "provider_status" }),
        cache: "no-store",
      });
      const result = await r.json().catch(() => ({}));
      if (!r.ok || !result.providers) { setKeyMsg(result.error || "Supabase provider status could not be checked."); return; }
      setKeys([
        { provider: "Grok", ok: result.providers.grok.configured, status: result.providers.grok.configured ? 200 : 0, configuredKeys: result.providers.grok.configuredKeys },
        { provider: "Groq", ok: result.providers.groq.configured, status: result.providers.groq.configured ? 200 : 0, configuredKeys: result.providers.groq.configuredKeys },
        { provider: "Gemini", ok: result.providers.gemini.configured, status: result.providers.gemini.configured ? 200 : 0, configuredKeys: result.providers.gemini.configuredKeys },
      ]);
      setKeyMsg("Provider configuration read from Supabase.");
    } catch { setKeyMsg("Could not reach the Supabase AI gateway."); }
  };

  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <Link to="/admin/tools" className="text-sm font-semibold text-primary hover:underline">← Admin tools</Link>
      <h1 className="mt-2 font-serif text-4xl font-bold">Activity</h1>
      <p className="mt-2 text-[16px] text-muted-foreground">Aggregate platform usage, AI key health and what is waiting for you. Visitor totals are on <Link to="/admin/analytics" className="font-semibold text-primary hover:underline">Visitors</Link>.</p>
      <AdminErrors />
      {party.map((p) => (
        <div key={p} role="status" className="mt-6 flex items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-gradient-to-r from-amber-400/20 via-amber-300/10 to-transparent p-4"><p className="font-serif text-lg font-bold">🎉 {p}</p><button type="button" onClick={() => setParty((x) => x.filter((y) => y !== p))} className="text-xs font-bold text-muted-foreground hover:text-foreground">Thanks</button></div>
      ))}
      {growth && (
        <section className="mt-6 grid gap-3 sm:grid-cols-4" aria-label="Growth">
          <div className="rounded-xl border border-border p-4"><p className="text-3xl font-bold text-primary">{growth.accounts.toLocaleString()}</p><p className="text-sm text-muted-foreground">accounts (signed up)</p></div>
          <div className="rounded-xl border border-border p-4"><p className="text-3xl font-bold text-primary">+{growth.newWeek.toLocaleString()}</p><p className="text-sm text-muted-foreground">new accounts this week</p></div>
          <div className="rounded-xl border border-border p-4"><p className="text-3xl font-bold text-primary">{growth.visitors.toLocaleString()}</p><p className="text-sm text-muted-foreground">different visitors, 7 days</p></div>
          <div className="rounded-xl border border-border p-4"><p className="text-3xl font-bold text-primary">{growth.online.toLocaleString()}</p><p className="text-sm text-muted-foreground">online right now</p></div>
        </section>
      )}
      {growth && <p className="mt-2 text-xs text-muted-foreground">Visitor totals use a random browser identifier for guests and a pseudonymous account identifier for signed-in students. Page paths and browsing journeys are not retained.</p>}
      {busy ? <Loader2 className="mt-8 h-6 w-6 animate-spin text-primary" /> : (
        <>
          <section className="mt-8 grid gap-3 sm:grid-cols-3" aria-label="Waiting">
            <Link to="/admin/drafts" className="rounded-xl border border-border p-4 hover:border-primary/60"><p className="text-3xl font-bold text-primary">{counts.drafts ?? "—"}</p><p className="text-sm text-muted-foreground">AI notes to approve</p></Link>
            <Link to="/admin/polish" className="rounded-xl border border-border p-4 hover:border-primary/60"><p className="text-3xl font-bold text-primary">{counts.polish.done ?? 0}</p><p className="text-sm text-muted-foreground">blogs polished ({counts.polish.partial ?? 0} part-way)</p></Link>
            <div className="rounded-xl border border-border p-4"><p className="text-3xl font-bold text-primary">{counts.searches.toLocaleString()}</p><p className="text-sm text-muted-foreground">searches in 7 days</p></div>
          </section>

        </>
      )}

      <section className="mt-10 space-y-4" aria-label="Automated workflow activity">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-2xl font-bold">Automated workflow activity</h2>
            <p className="text-sm text-muted-foreground">Successful, failed and currently running publishing jobs across the last seven days. Refreshes automatically every minute.</p>
          </div>
          <button type="button" onClick={() => void loadWorkflowActivity()} disabled={workflowBusy} className="inline-flex h-9 items-center gap-2 rounded-full border border-border px-4 text-sm font-semibold hover:border-primary disabled:opacity-60">
            <RefreshCw className={`h-4 w-4 ${workflowBusy ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
        {workflowNotifications.length > 0 && (
          <div className="space-y-2">
            {workflowNotifications.map((notice) => (
              <div key={notice.id} role="alert" className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3">
                <Bell className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">{notice.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{notice.message}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">{new Date(notice.created_at).toLocaleString()}</p>
                </div>
                <button type="button" aria-label="Mark notification as read" className="rounded-full p-2 hover:bg-background" onClick={async () => {
                  const { error } = await db.from("admin_workflow_notifications").update({ read_at: new Date().toISOString() }).eq("id", notice.id);
                  if (!error) setWorkflowNotifications((current) => current.filter((item) => item.id !== notice.id));
                }}><Check className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        )}
        {workflowError && <p className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">{workflowError}</p>}
        {workflowRuns && (() => {
          const successful = workflowRuns.filter((run) => run.status === "success").length;
          const failed = workflowRuns.filter((run) => run.status === "failure").length;
          const running = workflowRuns.filter((run) => run.status === "in_progress" || run.status === "queued").length;
          return <>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border p-4"><p className="text-3xl font-bold text-emerald-600">{successful}</p><p className="text-sm text-muted-foreground">successful runs · 7 days</p></div>
              <div className="rounded-xl border border-border p-4"><p className="text-3xl font-bold text-destructive">{failed}</p><p className="text-sm text-muted-foreground">failed runs · 7 days</p></div>
              <div className="rounded-xl border border-border p-4"><p className="text-3xl font-bold text-primary">{running}</p><p className="text-sm text-muted-foreground">currently running</p></div>
            </div>
            <div className="overflow-hidden rounded-xl border border-border">
              <div className="border-b border-border px-4 py-3 text-sm font-bold">Recent workflow runs</div>
              {workflowRuns.length === 0 ? <p className="p-4 text-sm text-muted-foreground">No workflow reports have been received yet. New runs will appear here once reporting is active.</p> : (
                <div className="divide-y divide-border">
                  {workflowRuns.slice(0, 12).map((run) => {
                    const ok = run.status === "success";
                    const failedRun = run.status === "failure";
                    return <div key={run.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      {ok ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : failedRun ? <AlertTriangle className="h-4 w-4 text-destructive" /> : <Clock3 className="h-4 w-4 text-primary" />}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{run.workflow_name}</p>
                        <p className="text-xs text-muted-foreground">{new Date(run.started_at).toLocaleString()} · Run #{run.github_run_id}</p>
                      </div>
                      <span className={`text-xs font-semibold ${ok ? "text-emerald-600" : failedRun ? "text-destructive" : "text-primary"}`}>{run.status.replace("_", " ")}</span>
                      <span className="text-xs text-muted-foreground">{run.success_steps} passed · {run.failed_steps} failed stages</span>
                      {run.run_url && <a href={run.run_url} target="_blank" rel="noreferrer" aria-label="Open GitHub workflow run" className="rounded-full p-2 hover:bg-muted"><ExternalLink className="h-4 w-4" /></a>}
                    </div>;
                  })}
                </div>
              )}
            </div>
          </>;
        })()}
      </section>

      <section className="mt-10" aria-label="AI keys">
        <h2 className="font-serif text-2xl font-bold">AI keys</h2>
        <p className="text-sm text-muted-foreground">Checks each key the live site uses without spending any of the AI quota.</p>
        <button type="button" onClick={() => void checkKeys()} className="mt-3 h-11 rounded-full bg-primary px-6 font-bold text-primary-foreground">Check the keys</button>
        {keyMsg && <p className="mt-2 text-sm text-muted-foreground" role="status">{keyMsg}</p>}
        {keys && <ul className="mt-3 space-y-1.5">{keys.map((k, i) => <li key={i} className="flex items-center gap-3 text-sm"><span className={`h-2.5 w-2.5 rounded-full ${k.ok ? "bg-emerald-500" : "bg-destructive"}`} aria-hidden /><b>{k.provider}</b><span className="text-muted-foreground">{k.configuredKeys} configured keys</span><span className="text-muted-foreground">{k.ok ? "configured in Supabase" : "not configured"}</span></li>)}{keys.length === 0 && <li className="text-sm text-destructive">No AI keys are set on the server.</li>}</ul>}
      </section>
    </main>
  );
}
