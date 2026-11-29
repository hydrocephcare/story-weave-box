import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import PolishConnect from "@/components/PolishConnect";

interface RecentRow { article_id: string; status: string; verification_count: number; ai_review_status: string | null; ai_reviewed_at: string | null; last_changes?: { summary?: string; changed?: boolean; issues_fixed?: any[] } | null; articles: { title: string; category: string; slug: string | null } | null }
interface Row { article_id: string; status: string; verdict: string | null; reason: string | null; title: string | null; updated_at: string; ai_review_status: string | null; ai_review_issues: any[] | null; verification_count?: number; last_changes?: { changed?: boolean; summary?: string; issues_fixed?: any[] } | null; last_opened_at?: string | null; articles: { title: string; category: string; slug: string | null } | null }
type Db = { from: (t: string) => any };

/** /admin/polish: access-triggered Gemini review history, correction details and unresolved article issues. */
export default function AdminPolish() {
  const [rows, setRows] = useState<Row[]>([]);
  const [recentRows, setRecentRows] = useState<RecentRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(true);
  const db = supabase as unknown as Db;

  const load = useCallback(async () => {
    setBusy(true);
    const flagged = await db.from("blog_polish").select("article_id,status,verdict,reason,title,updated_at,ai_review_status,ai_review_issues,verification_count,last_changes,last_opened_at,articles(title,category,slug)").or("verdict.in.(irrelevant,review),ai_review_status.eq.held").order("updated_at", { ascending: false }).limit(200);
    if (flagged.error) { setMsg(/relation|does not exist|schema cache/i.test(flagged.error.message) ? "setup" : flagged.error.message); setBusy(false); return; }
    setRows((flagged.data ?? []) as Row[]);
    const recent = await db.from("blog_polish").select("article_id,status,verification_count,ai_review_status,ai_reviewed_at,last_changes,articles(title,category,slug)").gt("verification_count", 0).order("ai_reviewed_at", { ascending: false }).limit(30);
    setRecentRows((recent.data ?? []) as RecentRow[]);
    const all = await db.from("blog_polish").select("status,ai_review_status,verification_count").limit(5000);
    const c: Record<string, number> = {};
    for (const r of (all.data ?? []) as { status: string; ai_review_status: string | null; verification_count?: number }[]) {
      c[r.status] = (c[r.status] ?? 0) + 1;
      c.checks = (c.checks ?? 0) + Number(r.verification_count || 0);
      if (r.ai_review_status === "passed") c.verified = (c.verified ?? 0) + 1;
      if (r.ai_review_status === "held") c.held = (c.held ?? 0) + 1;
    }
    setCounts(c);
    setMsg(""); setBusy(false);
  }, [db]);
  useEffect(() => { void load(); }, [load]);

  const hide = async (r: Row) => {
    const { error } = await db.from("articles").update({ published: false, deleted_at: new Date().toISOString() }).eq("id", r.article_id);
    setMsg(error ? error.message : `Hidden: ${r.articles?.title ?? r.article_id}. It can be restored from the database.`);
    if (!error) setRows((x) => x.filter((y) => y.article_id !== r.article_id));
  };
  const keep = async (r: Row) => {
    const { error } = await db.from("blog_polish").update({ verdict: "keep" }).eq("article_id", r.article_id);
    if (error) setMsg(error.message); else setRows((x) => x.filter((y) => y.article_id !== r.article_id));
  };

  const total = (counts.done ?? 0) + (counts.partial ?? 0) + (counts.working ?? 0) + (counts.failed ?? 0);
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Admin</p>
      <h1 className="mt-1 font-serif text-4xl font-bold">Article quality reviews</h1>
      <p className="mt-3 text-[16px] leading-relaxed text-muted-foreground">Published articles are drafted by Grok (xAI) and independently refined and checked by Gemini. Article content and bounded prior versions are stored in Neon; Supabase is used as a technical AI gateway and does not store article bodies. Only passed articles receive the AI cross-check label. Articles that fail verification remain unchanged and can be retried on a later access; AI verification is not clinician review.</p>

      <PolishConnect />

      {msg === "setup" ? (
        <p className="mt-8 max-w-2xl text-[16px] leading-relaxed text-muted-foreground">The database tables for this are being set up. Try again in a few minutes.</p>
      ) : (
        <>
          {busy && <p className="mt-8 flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>}
          {!busy && (
            <p className="mt-6 text-[16px] text-foreground/85">{total} articles processed: {counts.done ?? 0} finished, {counts.verified ?? 0} Gemini-verified, {counts.held ?? 0} held for automatic correction, {counts.checks ?? 0} total completed checks, {counts.partial ?? 0} partly complete, {counts.working ?? 0} in progress, {counts.failed ?? 0} failed.</p>
          )}
          {msg && <p className="mt-3 text-sm font-semibold text-primary" role="status">{msg}</p>}
          {!busy && rows.length === 0 && !msg && <p className="mt-8 text-muted-foreground">Nothing flagged yet.</p>}
          <ul className="mt-8 space-y-8">
            {rows.map((r) => (
              <li key={r.article_id}>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">{r.verdict === "irrelevant" ? "Not study material" : r.ai_review_status === "held" ? "AI review held · automatic retry" : "Weak or unclear"} · {r.articles?.category ?? ""}</p>
                <p className="mt-1 font-serif text-2xl font-bold">{r.articles?.title ?? r.article_id}</p>
                {r.reason && <p className="mt-1 text-[15px] text-muted-foreground">{r.reason}</p>}
                <p className="mt-2 text-sm font-semibold text-foreground/75">Gemini checks completed: {Number(r.verification_count || 0)}</p>
                {r.last_changes?.summary && <p className="mt-1 text-sm text-muted-foreground">Latest change: {r.last_changes.summary}</p>}
                {r.ai_review_status === "held" && <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">Gemini did not clear this article. The original remains visible; the next article access will trigger another background review. The published text remains unchanged until a review passes.</p>}
                {r.ai_review_status === "passed" && <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-300">Gemini cross-check passed.</p>}
                {Array.isArray(r.ai_review_issues) && r.ai_review_issues.length > 0 && (
                  <ul className="mt-3 space-y-2 rounded-xl bg-muted/40 p-3">
                    {r.ai_review_issues.map((issue: any, index: number) => (
                      <li key={index} className="text-sm">
                        <p className="font-semibold">{String(issue.severity || "review").toUpperCase()} · {issue.where || "Article content"}</p>
                        <p className="mt-1 text-muted-foreground">{issue.problem}</p>
                        {issue.fix && <p className="mt-1"><span className="font-semibold">Correction:</span> {issue.fix}</p>}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-3 flex flex-wrap gap-2 text-sm font-bold">
                  {r.articles?.slug && <Link to={`/blog/${r.articles.slug}`} className="rounded-full border border-border px-4 py-2 hover:border-primary/60">Open</Link>}
                  <button type="button" onClick={() => hide(r)} className="rounded-full bg-destructive px-4 py-2 text-destructive-foreground">Hide this page</button>
                  <button type="button" onClick={() => keep(r)} className="rounded-full border border-border px-4 py-2 hover:border-primary/60">Keep it</button>
                </div>
              </li>
            ))}
          </ul>
          <section className="mt-14 border-t border-border pt-8">
            <h2 className="font-serif text-2xl font-bold">Recent access-triggered checks</h2>
            <p className="mt-2 text-sm text-muted-foreground">Latest completed Gemini reviews, including articles that passed without needing a correction.</p>
            {recentRows.length === 0 ? <p className="mt-5 text-sm text-muted-foreground">No completed article checks yet.</p> : (
              <ul className="mt-5 divide-y divide-border">
                {recentRows.map((r) => (
                  <li key={r.article_id} className="py-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold">{r.articles?.title ?? r.article_id}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{r.articles?.category ?? "Medical notes"} · {r.ai_reviewed_at ? new Date(r.ai_reviewed_at).toLocaleString() : "Review time unavailable"}</p>
                      </div>
                      <span className="shrink-0 rounded-full border border-border px-3 py-1 text-xs font-semibold">{r.verification_count} {r.verification_count === 1 ? "check" : "checks"}</span>
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">{r.last_changes?.summary || (r.ai_review_status === "passed" ? "Gemini review passed." : "Review did not pass.")}</p>
                    {(r.last_changes?.issues_fixed?.length ?? 0) > 0 && (
                      <ul className="mt-2 space-y-1 pl-4 text-xs text-muted-foreground">
                        {(r.last_changes?.issues_fixed ?? []).slice(0, 5).map((issue: any, index: number) => (
                          <li key={index}>Corrected: {issue.problem || issue.where || "Content issue"}{issue.fix ? " — " + issue.fix : ""}</li>
                        ))}
                      </ul>
                    )}
                    {r.articles?.slug && <Link to={"/blog/" + r.articles.slug} className="mt-2 inline-block text-sm font-semibold text-primary hover:underline">Open article</Link>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}
