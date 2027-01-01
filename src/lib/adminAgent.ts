import { supabase } from "@/integrations/supabase/client";
import {
  configureContestRound, createContest, createContestRound, importExamPaperToContestRound, loadAdminContests, loadAdminExamPapers, loadAllContestUniversities,
  setContestUniversityScope, updateContestStage, updateContestDetails, loadAdminContestRegistrations, type AdminExamPaper, type ContestUniversity,
} from "@/lib/contest-store";
import type { ContestStage } from "@/lib/contest";
import type { PosterSpec } from "@/lib/statusPoster";
import { loadCategories, removeItem } from "@/lib/adminWriter";
import { prepareNote } from "@/lib/noteClean";
import { SHELVES, addEvent, changesFor, editItem, findEverywhere, fixLine, fixPages, paymentsLine, paymentsOverview, seoErrors, setupPayments } from "@/lib/adminSiteTools";

export interface AgentAction { tool: "create_contest" | "delete_contest" | "set_stage" | "go_to" | "set_autopilot_mode" | "run_autopilot" | "seo_scan" | "seo_fix" | "site_stats" | "contest_report" | "publish_note" | "make_mcqs" | "remove_item" | "create_flashcards" | "write_article" | "find_content" | "clean_notifications" | "notification_report" | "send_notification" | "remember" | "forget" | "site_health" | "update_post" | "publish_post" | "restore_post" | "briefing" | "import_mcqs" | "generate_exam" | "check_questions" | "pending_summary" | "approve_paper_fixes" | "approve_drafts" | "job_control" | "set_subscriptions" | "billing_report" | "set_prices" | "grant_access" | "revoke_access" | "set_paywall" | "merge_posts" | "send_to_raw" | "delete_post" | "move_posts" | "set_published" | "prepare_curriculum_plan" | "manage_curriculum_plans" | "seo_errors" | "fix_pages" | "find_everywhere" | "edit_item" | "add_event" | "payments_overview" | "setup_payments"; args: Record<string, any> }
export interface AgentContext { memory?: string[]; autorun?: boolean; categories?: string[]; page?: string; problems?: { at: string; what: string }[]; now: string; universities: { slug: string; name: string }[]; exams: string[]; contests: { slug: string; title: string; stage: string }[] }
export interface PlanItem { action: AgentAction; line: string; danger: boolean; ok: boolean }

const nairobiNow = () => new Intl.DateTimeFormat("en-KE", { dateStyle: "full", timeStyle: "short", timeZone: "Africa/Nairobi" }).format(new Date());
const toDate = (local: string) => new Date(`${local}:00+03:00`);

export interface AgentWorld { memory: { id: string; note: string }[]; autorun: boolean; categories: string[]; universities: (ContestUniversity & { active: boolean })[]; papers: AdminExamPaper[]; contests: Awaited<ReturnType<typeof loadAdminContests>> }

export async function loadAgentWorld(): Promise<AgentWorld> {
  const db = supabase as any;
  const [universities, papers, contests, categories, mem, auto] = await Promise.all([loadAllContestUniversities(), loadAdminExamPapers(), loadAdminContests(), loadCategories().catch(() => [] as string[]), db.from("agent_memory").select("id,note").order("at", { ascending: false }).limit(30), db.from("agent_capabilities").select("mode").eq("key", "assistant_autorun").maybeSingle()]);
  return { universities: universities.filter((u) => u.active), papers, contests, categories, memory: mem.error ? [] : (mem.data || []), autorun: !auto.error && auto.data?.mode === "auto" };
}

export function agentContext(w: AgentWorld): AgentContext {
  return { memory: w.memory.map((m) => m.note), autorun: w.autorun, categories: w.categories, now: nairobiNow(), universities: w.universities.map((u) => ({ slug: u.slug, name: u.name })), exams: w.papers.map((p) => p.title), contests: w.contests.map((c) => ({ slug: c.slug, title: c.title, stage: c.stage })) };
}

/** Closest exam to the words the assistant gave: most shared words, ties go to the shorter title. */
export function pickExam(papers: AdminExamPaper[], words: string): AdminExamPaper | null {
  const want = words.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);
  if (!want.length) return null;
  let best: AdminExamPaper | null = null, score = 0;
  for (const p of papers) {
    const t = p.title.toLowerCase();
    const s = want.filter((w) => t.includes(w)).length;
    if (s > score || (s === score && best && s > 0 && p.title.length < best.title.length)) { best = p; score = s; }
  }
  return score >= Math.min(2, want.length) ? best : null;
}

/** Turns each planned action into a plain sentence for the confirm card, and says whether it can run. */
export function describe(actions: AgentAction[], w: AgentWorld): PlanItem[] {
  return actions.map((action) => {
    const a = action.args || {};
    if (action.tool === "create_contest") {
      const all = a.universities === "all";
      const slugs: string[] = Array.isArray(a.universities) ? a.universities : [];
      const unis = slugs.map((s) => w.universities.find((u) => u.slug === s)).filter(Boolean) as ContestUniversity[];
      const noQuestions = a.exam === "__none__";
      const exam = a.exam && !noQuestions ? pickExam(w.papers, String(a.exam)) : null;
      const start = a.start && !Number.isNaN(toDate(String(a.start)).getTime()) ? toDate(String(a.start)) : null;
      const problems = [!String(a.title || "").trim() && "no title", !all && unis.length < 2 && "needs at least 2 universities", !exam && !noQuestions && "no matching exam found", !start && "no valid start time"].filter(Boolean);
      const when = start ? new Intl.DateTimeFormat("en-KE", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Africa/Nairobi" }).format(start) : "?";
      return { action, danger: false, ok: problems.length === 0, line: `Create contest "${a.title}" for ${all ? "all universities" : unis.map((u) => u.abbreviation || u.name).join(" + ")}, Year ${(a.years || [1, 2, 3]).join(", ")}, ${noQuestions ? "no questions yet (add them later in contest setup)" : `questions from "${exam?.title ?? "?"}"`}, starting ${when} (EAT) for ${a.minutes || 30} minutes. Registration opens straight away${problems.length ? ` — cannot run: ${problems.join(", ")}` : ""}.` };
    }
    if (action.tool === "delete_contest") {
      const c = w.contests.find((x) => x.slug === a.slug);
      return { action, danger: true, ok: Boolean(c), line: c ? `DELETE the contest "${c.title}" (${c.stage}) permanently, with its registrations and results.` : `Delete contest "${a.slug}" — not found, cannot run.` };
    }
    if (action.tool === "go_to") return { action, danger: false, ok: /^\/admin(\/[a-z0-9-]+)*$/.test(String(a.path)), line: `Open ${a.path}.` };
    if (action.tool === "manage_curriculum_plans") return { action, danger: action.args?.operation === "apply" || action.args?.operation === "reject", ok: ["list", "approve", "reject", "apply"].includes(String(action.args?.operation)) && (action.args?.operation === "list" || /^[0-9a-f-]{36}$/i.test(String(action.args?.proposal_id || ""))), line: action.args?.operation === "list" ? "List the latest curriculum proposals awaiting review." : action.args?.operation === "apply" ? `Apply approved curriculum proposal ${action.args?.proposal_id} to Neon; duplicate topic titles will be skipped.` : `${String(action.args?.operation).toUpperCase()} curriculum proposal ${action.args?.proposal_id}.` };
    if (action.tool === "prepare_curriculum_plan") return { action, danger: true, ok: Number.isInteger(Number(a.year)) && Number(a.year) >= 1 && Number(a.year) <= 6 && Number.isInteger(Number(a.semester)) && Number(a.semester) >= 1 && Number(a.semester) <= 4 && String(a.source || "").trim().length >= 150, line: `Extract a Year ${a.year}, Semester ${a.semester} curriculum proposal from the attached official source. I will check evidence quotes and save it for review in Neon; the live catalogue will not be changed.` };
      if (action.tool === "set_autopilot_mode") return { action, danger: false, ok: ["approve_access", "daily_digest"].includes(a.key) && ["off", "ask", "auto"].includes(a.mode), line: `Set Autopilot job "${a.key}" to ${a.mode}${a.mode === "auto" ? " (it will act on its own, with an Undo in the log)" : ""}.` };
    if (action.tool === "fix_pages") { const line = fixLine(a); return { action, danger: false, ok: Boolean(line), line: line || "There is nothing to fix." }; }
    if (action.tool === "setup_payments") { const { line, problem } = paymentsLine(a); return { action, danger: true, ok: !problem, line: problem ? `${line} — cannot run: ${problem}` : line }; }
    if (action.tool === "add_event") return { action, danger: false, ok: Boolean(a.title && a.link && (a.closes_on || a.starts_on)), line: `Add "${a.title || "?"}" to OmpathPulse${a.starts_on ? `, starting ${a.starts_on}` : ""}${a.closes_on ? `, closing ${a.closes_on}` : ""}${a.link ? "" : " — cannot run: the link is missing"}.` };
    if (action.tool === "edit_item") {
      const shelf = SHELVES[String(a.kind)], { patch, problem } = shelf ? changesFor(shelf, a.changes) : { patch: {}, problem: "I do not know that kind of page" };
      const what = Object.entries((a.changes || {}) as Record<string, unknown>).map(([k, v]) => `${k.replace(/_/g, " ")} → "${String(v ?? "none").slice(0, 80)}"`).join(", ");
      return { action, danger: a.status === "hidden" && Boolean(a.all), ok: !problem && String(a.query || "").trim().length > 2 && (Boolean(Object.keys(patch).length) || ["live", "hidden"].includes(a.status)), line: `${a.status === "live" ? "Publish" : a.status === "hidden" ? "Take off the site" : "Change"} ${a.all ? "every" : "the"} ${shelf?.name ?? a.kind} "${a.query}"${what ? `: ${what}` : ""}. It can be undone.${problem ? ` Cannot run: ${problem}.` : ""}` };
    }
    if (action.tool === "run_autopilot") return { action, danger: false, ok: true, line: "Run the Autopilot jobs now." };
    if (action.tool === "approve_paper_fixes") return { action, danger: false, ok: true, line: `Approve ${a.count === "all" || !Number(a.count) ? "all" : a.count} pending written-paper changes from the AI paper doctor and update those pages (the old text is kept, so any page can be put back).` };
    if (action.tool === "approve_drafts") return { action, danger: false, ok: true, line: `Publish ${a.count === "all" || !Number(a.count) ? "all" : a.count} pending AI note drafts.` };
    if (action.tool === "billing_report") return { action, danger: false, ok: true, line: "Read the income, payments, access passes and current prices." };
    if (action.tool === "set_prices") { const bits = ["reveal_price", "exam_price", "mcq_price", "mcq_free_limit", "free_percent", "downloads", "plans"].filter((k) => a[k] !== undefined); return { action, danger: true, ok: bits.length > 0 && (a.plans === undefined || (Array.isArray(a.plans) && a.plans.every((p: any) => String(p?.label || "").trim() && Number(p?.price) >= 0 && Number(p?.days) >= 1))), line: `Change prices: ${bits.map((k) => (k === "plans" ? "plans: " + (a.plans || []).map((p: any) => `${p.label} KES ${p.price}/${p.days}d`).join(", ") : `${k.replace(/_/g, " ")} ${a[k]}`)).join("; ")}.` }; }
    if (action.tool === "grant_access") return { action, danger: false, ok: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(a.email || "")) && Number(a.days) >= 1 && Number(a.days) <= 1100, line: `Give ${a.email} free access for ${a.days} days.` };
    if (action.tool === "revoke_access") return { action, danger: true, ok: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(a.email || "")), line: `End ${a.email}'s access now.` };
    if (action.tool === "set_paywall") return { action, danger: true, ok: typeof a.enabled === "boolean", line: `Turn the answers payment pop-up ${a.enabled ? "ON" : "OFF"}${a.price ? ` at "${a.price}"` : ""}.` };
    if (action.tool === "set_subscriptions") return { action, danger: true, ok: ["on", "off"].includes(a.mode), line: a.mode === "on" ? "Switch subscriptions ON with the original defaults: Reveal KSh 5, 25% of locked pages free, plans Aponerosis KSh 150 / 90 days and Annual KSh 400, Pro features, daily free allowances." : "Switch subscriptions OFF: everything free for everyone." };
    if (action.tool === "job_control") return { action, danger: false, ok: ["weekly-exams", "review-questions", "paper-doctor", "note-mcqs", "note-flashcards"].includes(a.job) && ["pause", "resume", "every"].includes(a.action), line: `${a.action === "every" ? `Run ${a.job} every ${a.minutes} minutes` : `${a.action === "pause" ? "Pause" : "Resume"} ${a.job}`}.` };
    if (action.tool === "check_questions") return { action, danger: false, ok: true, line: "Have the AI examiner check 3 question sets: it answers every question blind, flags answers that disagree with the key, removes cut-off questions and writes missing explanations." };
    if (action.tool === "generate_exam") return { action, danger: false, ok: true, line: `Write ${Math.max(1, Math.min(3, Number(a.count) || 1))} new weekly exam${(Number(a.count) || 1) > 1 ? "s" : ""}${a.year ? ` for Year ${a.year}` : ""}${a.unit ? ` in "${a.unit}"` : ""}, published straight to the Exam Center (about a minute each).` };
    if (action.tool === "update_post") return { action, danger: false, ok: String(a.query || "").trim().length > 1 && Boolean(a.title || a.meta_description || a.category), line: `Change the post matching "${a.query}": ${[a.title && `title → "${a.title}"`, a.meta_description && "search description", a.category && `category → ${a.category}`].filter(Boolean).join(", ")}. The old values are kept so you can undo.` };
    if (action.tool === "merge_posts") return { action, danger: false, ok: String(a.query || "").trim().length > 3 && String(a.title || "").trim().length > 3, line: `Merge every post whose title has "${a.query}" into one note called "${a.title}"${a.category ? ` in ${a.category}` : ""}. The first post keeps its address; the other parts go to Raw, so nothing is lost and it can be undone.` };
    if (action.tool === "move_posts") return { action, danger: false, ok: String(a.query || "").trim().length > 3 && String(a.category || "").trim().length > 3, line: `Move every ${a.kind || "note"} whose title has "${a.query}" to ${a.category}.` };
    if (action.tool === "set_published") return { action, danger: false, ok: String(a.query || "").trim().length > 3, line: `${a.published ? "Publish" : "Unpublish"} every ${a.kind || "note"} whose title has "${a.query}".` };
    if (action.tool === "send_to_raw") return { action, danger: false, ok: String(a.query || "").trim().length > 3, line: `Move the posts whose title has "${a.query}" to Raw and unpublish them (reversible).` };
    if (action.tool === "delete_post") return { action, danger: true, ok: String(a.query || "").trim().length > 3, line: `DELETE the posts whose title has "${a.query}" (moved to the bin).` };
    if (action.tool === "publish_post") return { action, danger: false, ok: String(a.query || "").trim().length > 1, line: `Publish up to 5 unpublished drafts whose title matches "${a.query}".` };
    if (action.tool === "restore_post") return { action, danger: false, ok: Boolean(a.id), line: `Put "${a.label || "the post"}" back the way it was.` };
    if (action.tool === "clean_notifications") return { action, danger: false, ok: true, line: `Clear your notification bell: mark everything read and remove read ones older than ${Math.max(0, Number(a.days) || 14)} days.` };
    if (action.tool === "send_notification") return { action, danger: true, ok: String(a.title || "").trim().length > 2 && String(a.message || "").trim().length > 2 && ["all_users", "subscribers", "study_year"].includes(a.audience), line: `SEND to ${a.audience === "study_year" ? `Year ${a.year} students` : a.audience === "subscribers" ? "subscribers" : "ALL users"}: "${a.title}" — ${String(a.message).slice(0, 140)}${a.link ? ` (link ${a.link})` : ""}. Students will see it and may get an email.` };
    if (action.tool === "remember") return { action, danger: false, ok: String(a.note || "").trim().length > 2, line: `Remember: "${a.note}".` };
    if (action.tool === "forget") return { action, danger: false, ok: String(a.match || "").trim().length > 1, line: `Forget notes that mention "${a.match}".` };
    if (action.tool === "remove_item") return { action, danger: true, ok: Boolean(a.id) && ["articles", "mcq_sets"].includes(a.table), line: `Take "${a.title || "this page"}" off the site (it stays in the database, so it can be brought back).` };
    if (action.tool === "seo_fix") return { action, danger: false, ok: true, line: `Rewrite up to ${Math.min(15, Number(a.limit) || 10)} weak search descriptions with AI. The old text is kept so you can undo it.` };
    const c = w.contests.find((x) => x.slug === a.slug);
    const okStage = ["concept", "registration", "live", "completed"].includes(a.stage);
    return { action, danger: false, ok: Boolean(c) && okStage, line: c && okStage ? `Move "${c.title}" from ${c.stage} to ${a.stage}.` : `Change stage of "${a.slug}" — not found or invalid stage, cannot run.` };
  });
}

export interface ActionLink { label: string; href: string; external?: boolean }
/** What happened, plus where to go next. `partial` means it got part of the way and the links continue from there; `undo` is the action that reverses it. */
export interface HealthSection { title: string; status: "good" | "warn" | "bad"; lines: string[] }
export interface HealthReport { score: number; sections: HealthSection[] }
export interface ActionResult { poster?: PosterSpec; briefing?: { greeting: string; good: string[]; watch: string[]; suggestions: { label: string; prompt: string }[] }; health?: HealthReport; fixes?: AgentAction[]; thumb?: string; text: string; links?: ActionLink[]; undo?: AgentAction; partial?: boolean }
const SITE = "https://www.ompathstudy.com";
const wa = (t: string) => `https://wa.me/?text=${encodeURIComponent(t)}`;

/** Runs one confirmed action with the administrator's own login. If it stops half way it says where, and gives a link to carry on from there. */
export async function runAction(action: AgentAction, w: AgentWorld): Promise<ActionResult> {
  const a = action.args || {};
  if (action.tool === "prepare_curriculum_plan") {
    const { data: session } = await supabase.auth.getSession();
    const token = session.session?.access_token;
    if (!token) throw new Error("Log in as an administrator first.");
    const response = await fetch("/api/ai?task=curriculumPlan", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(90000),
      body: JSON.stringify({ year: Number(a.year), semester: Number(a.semester), source: String(a.source || "") }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Could not prepare the curriculum proposal.");
    const plan = result.plan || {};
    const units = Array.isArray(plan.units) ? plan.units : [];
    const topicCount = units.reduce((n: number, u: any) => n + (Array.isArray(u.teaching_weeks) ? u.teaching_weeks.reduce((m: number, w: any) => m + (Array.isArray(w.topics) ? w.topics.length : 0), 0) : 0), 0);
    const unitLines = units.slice(0, 15).map((u: any) => [`• ${u.name} (${Array.isArray(u.teaching_weeks) ? u.teaching_weeks.length : 0} teaching weeks)`, `  Source: ${u.evidence || "No unit evidence returned"}`, ...(u.teaching_weeks || []).slice(0, 12).map((w: any) => `  Week ${w.week ?? "—"}${w.date_range ? ` · ${w.date_range}` : ""}: ${(w.topics || []).slice(0, 8).map((t: any) => `${t.title}${t.evidence ? ` [source: ${t.evidence}]` : ""}`).join("; ") || "No topics stated"}`)].join("\n")).join("\n");
    return { text: `Saved curriculum proposal ${result.proposal?.id || ""} for Year ${a.year}, Semester ${a.semester}. Extracted ${units.length} units and ${topicCount} syllabus topics. ${(plan.unresolved || []).length} unresolved items need review.\n\n${unitLines}${units.length > 15 ? `\n…plus ${units.length - 15} more units` : ""}\n\nThis is a review proposal only; the live catalogue has not been changed.`, links: [{ label: "Open Study System", href: "/admin/study-system" }] };
  }

  if (action.tool === "manage_curriculum_plans") {
    const { data: session } = await supabase.auth.getSession();
    const token = session.session?.access_token;
    if (!token) throw new Error("Log in as an administrator first.");
    const operation = String(a.operation || "list");
    const response = await fetch("/api/ai?task=curriculumPlans", {
      method: operation === "list" ? "GET" : "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(30000),
      ...(operation === "list" ? {} : { body: JSON.stringify({ operation, proposal_id: String(a.proposal_id || "") }) }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Curriculum proposal request failed.");
    if (operation === "list") {
      const rows = Array.isArray(result.proposals) ? result.proposals : [];
      if (!rows.length) return { text: "There are no curriculum proposals awaiting review." };
      return { text: `Curriculum proposals (latest first):\n${rows.slice(0, 20).map((p: any) => `• Year ${p.academic_year}, Semester ${p.semester_number} — ${p.title}\n  Status: ${p.status} · ID: ${p.id} · Units: ${p.plan?.units?.length || 0}`).join("\n")}\n\nReview a proposal by its ID. Approve it first, then apply it.`, links: [{ label: "Open Study System", href: "/admin/study-system" }] };
    }
    if (operation === "apply") return { text: `Applied approved curriculum proposal. ${result.units} units processed and ${result.topics} topics processed. Existing units were matched by year and slug; duplicate topic titles were skipped. The operation was transactional.`, links: [{ label: "Open Study System", href: "/admin/study-system" }] };
    return { text: `Curriculum proposal ${result.proposal?.id || a.proposal_id} is now ${result.proposal?.status || operation + "d"}.`, links: [{ label: "Open Study System", href: "/admin/study-system" }] };
  }
  if (action.tool === "set_autopilot_mode") { const { error } = await (supabase as any).rpc("admin_agent_set_mode", { p_key: a.key, p_mode: a.mode }); if (error) throw new Error(/schema cache|admin_agent_set_mode/.test(error.message) ? "Run autopilot.sql first." : error.message); return { text: `Autopilot job ${a.key} is now ${a.mode}.`, links: [{ label: "Open Autopilot", href: "/admin/autopilot" }] }; }
  if (action.tool === "run_autopilot") { const { data, error } = await (supabase as any).rpc("admin_agent_run"); if (error) throw new Error(/schema cache|admin_agent_run/.test(error.message) ? "Run autopilot.sql first." : error.message); return { text: `Autopilot ran: ${data?.approved ?? 0} approved, ${data?.queued ?? 0} waiting for you.`, links: [{ label: "See the log", href: "/admin/autopilot" }] }; }
  if (action.tool === "approve_paper_fixes") {
    const db = supabase as any;
    const want = a.count === "all" || !Number(a.count) ? 500 : Math.max(1, Math.min(500, Number(a.count)));
    const { data, error } = await db.from("paper_fixes").select("id,article_id,old_title,new_title,new_description,new_content").eq("status", "pending").order("created_at", { ascending: true }).limit(want);
    if (error) throw new Error(error.message);
    let ok = 0; const failed: string[] = [];
    for (const f of data || []) {
      const { error: ue } = await db.from("articles").update({ title: f.new_title || f.old_title, content: f.new_content, meta_description: f.new_description, updated_at: new Date().toISOString() }).eq("id", f.article_id);
      if (ue) { failed.push(`${f.old_title}: ${ue.message}`); continue; }
      await db.from("paper_fixes").update({ status: "approved", decided_at: new Date().toISOString() }).eq("id", f.id);
      ok++;
    }
    return { text: `Approved ${ok} of ${(data || []).length} written-paper changes.${failed.length ? ` ${failed.length} failed (${failed[0]}).` : ""} The old text is kept: open Written papers, Approved, to put any page back.`, links: [{ label: "Written papers", href: "/admin/paper-fixes" }] };
  }
  if (action.tool === "approve_drafts") {
    const db = supabase as any;
    const want = a.count === "all" || !Number(a.count) ? 100 : Math.max(1, Math.min(100, Number(a.count)));
    const { data, error } = await db.from("ai_drafts").select("id,title,content,year").eq("status", "pending").order("asked", { ascending: false }).limit(want);
    if (error) throw new Error(error.message);
    const { saveArticle } = await import("@/lib/store");
    let ok = 0; const failed: string[] = [];
    for (const d of data || []) {
      try {
        const held = prepareNote(d.content, { title: d.title }).reasons;
        if (held.length) throw new Error(`held back: ${held.join(", ")}`);
        const art = await saveArticle({ title: d.title, content: d.content, created_at: new Date().toISOString(), published: true, original_notes: "", category: `Year ${d.year ?? 4}: ${d.title}` } as any);
        await db.from("ai_drafts").update({ status: "approved", article_id: art.id, decided_at: new Date().toISOString() }).eq("id", d.id);
        ok++;
      } catch (e) { failed.push(`${d.title}: ${(e as Error).message}`); }
    }
    return { text: `Published ${ok} of ${(data || []).length} AI note drafts.${failed.length ? ` ${failed.length} failed (${failed[0]}).` : ""}`, links: [{ label: "AI notes", href: "/admin/drafts" }] };
  }
  if (action.tool === "billing_report") { const { billingReport } = await import("@/lib/billing"); return { text: await billingReport(), links: [{ label: "Billing", href: "/admin/billing" }] }; }
  if (action.tool === "set_prices") {
    const { savePrices } = await import("@/lib/billing");
    const patch: Record<string, unknown> = {};
    if (a.reveal_price !== undefined) patch.revealPrice = Number(a.reveal_price);
    if (a.exam_price !== undefined) patch.examPrice = Number(a.exam_price);
    if (a.mcq_price !== undefined) patch.mcqPrice = Number(a.mcq_price);
    if (a.mcq_free_limit !== undefined) patch.mcqFreeLimit = Number(a.mcq_free_limit);
    if (a.free_percent !== undefined) patch.freePercent = Number(a.free_percent);
    if (a.downloads !== undefined) patch.downloads = a.downloads === true;
    if (a.plans !== undefined) patch.plans = (a.plans as any[]).map((p) => ({ id: String(p.id || p.label).toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30), label: String(p.label), price: Number(p.price), days: Number(p.days), download: p.download !== false }));
    await savePrices(patch as any);
    return { text: "Prices saved. Readers see them straight away.", links: [{ label: "Billing", href: "/admin/billing" }] };
  }
  if (action.tool === "grant_access") { const { grantPass } = await import("@/lib/billing"); const code = await grantPass(String(a.email), Number(a.days)); return { text: `Access given to ${a.email} for ${a.days} days. Their code: ${code}`, links: [{ label: "Billing", href: "/admin/billing" }] }; }
  if (action.tool === "revoke_access") { const { revokePass } = await import("@/lib/billing"); const n = await revokePass({ email: String(a.email) }); return { text: n ? `Ended ${n} active pass${n === 1 ? "" : "es"} for ${a.email}.` : `${a.email} has no active pass.`, links: [{ label: "Billing", href: "/admin/billing" }] }; }
  if (action.tool === "set_paywall") {
    const { loadPaywall, OFF } = await import("@/lib/answersPaywall");
    const cur = (await loadPaywall().catch(() => OFF)) || OFF;
    const next = { ...cur, enabled: a.enabled === true, ...(a.price ? { price: String(a.price) } : {}), ...(a.message ? { message: String(a.message) } : {}) };
    const { error } = await (supabase as any).from("site_flags").upsert({ key: "answers_paywall", value: next, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    return { text: `The answers payment pop-up is ${next.enabled ? "ON" : "OFF"}.`, links: [{ label: "Answers payment", href: "/admin/paywall" }] };
  }
  if (action.tool === "set_subscriptions") {
    const { setSubscriptionMode } = await import("@/lib/subscriptionMode");
    await setSubscriptionMode(a.mode === "on", a.mode === "on");
    return { text: a.mode === "on" ? "Subscriptions are ON with the original defaults. Change prices in Admin > Payments." : "Subscriptions are OFF: everything is free.", links: [{ label: "Payments", href: "/admin" }] };
  }
  if (action.tool === "job_control") {
    const { data, error } = await (supabase as any).rpc("admin_job_control", { p_job: String(a.job), p_action: String(a.action), p_minutes: a.minutes ? Number(a.minutes) : null });
    if (error) throw new Error(error.message);
    return { text: `${a.job} is now ${data}.` };
  }
  if (action.tool === "check_questions") {
    const lines: string[] = []; let remaining = 0;
    for (let n = 0; n < 3; n++) {
      const { data, error } = await supabase.functions.invoke("generate-exam", { body: { review: true } });
      if (error) throw new Error(error.message);
      if (data?.done) { lines.push("Every published question set has been checked."); break; }
      remaining = Number(data?.remaining) || 0;
      lines.push(`• ${data?.title}: ${data?.before} checked, ${data?.dropped} removed, ${data?.disputed} answer${data?.disputed === 1 ? "" : "s"} to look at, ${data?.fixed} explanations written`);
    }
    const { data: dis } = await (supabase as any).from("mcq_review_log").select("disputed").neq("disputed", "[]").limit(200);
    const total = (dis || []).reduce((n: number, r: any) => n + (r.disputed?.length || 0), 0);
    return { text: `${lines.join("\n")}${remaining ? `\n${remaining} more sets are checked automatically in the background.` : ""}\n${total} answers across the site are marked "AI disagrees with the key" for you to confirm.` };
  }
  if (action.tool === "generate_exam") {
    const { data, error } = await supabase.functions.invoke("generate-exam", { body: { units: Math.max(1, Math.min(3, Number(a.count) || 1)), year: Number(a.year) || undefined, unit: a.unit ? String(a.unit) : undefined, force: true } });
    if (error) throw new Error(error.message);
    if (data?.error) throw new Error(data.error);
    const made = (data?.exams || []) as { title: string; mcq_count: number }[];
    if (!made.length) throw new Error(data?.skipped?.[0] || "No unit needed an exam. Try naming a unit or a year.");
    return { text: `Published ${made.length} exam${made.length > 1 ? "s" : ""}:\n${made.map((m) => `• ${m.title} (${m.mcq_count} questions)`).join("\n")}`, links: [{ label: "Open the Exam Center", href: "/exams" }] };
  }
  if (action.tool === "fix_pages") return fixPages(a);
  if (action.tool === "edit_item") return editItem(a);
  if (action.tool === "add_event") return addEvent(a);
  if (action.tool === "setup_payments") return setupPayments(a);
  if (action.tool === "go_to") return { text: `Opened ${a.path}.` };
  if (action.tool === "seo_fix") return runSeoFix(Number(a.limit) || 10);
  if (action.tool === "update_post" || action.tool === "publish_post") {
    const q = String(a.query || "").trim().replace(/[%,()]/g, " ").slice(0, 80);
    const pub = action.tool === "publish_post";
    let query = (supabase as any).from("articles").select("id,title,slug,meta_description,category,published").is("deleted_at", null).ilike("title", `%${q}%`).limit(6);
    query = pub ? query.eq("published", false) : query;
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error(pub ? `No unpublished draft has "${q}" in its title.` : `No post has "${q}" in its title.`);
    if (!pub && data.length > 1) throw new Error(`More than one post matches "${q}": ${data.map((r: any) => `"${r.title}"`).slice(0, 4).join(", ")}. Say which one, using more of its title.`);
    const done: string[] = []; const before: any[] = [];
    for (const row of pub ? data.slice(0, 5) : data) {
      const patch: Record<string, unknown> = pub ? { published: true } : { ...(a.title ? { title: String(a.title).slice(0, 120) } : {}), ...(a.meta_description ? { meta_description: String(a.meta_description).slice(0, 160) } : {}), ...(a.category ? { category: String(a.category) } : {}) };
      const { error: ue } = await (supabase as any).from("articles").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", row.id);
      if (ue) throw new Error(ue.message);
      before.push({ id: row.id, title: row.title, meta_description: row.meta_description, category: row.category, published: row.published }); done.push(row.title);
    }
    return { text: `${pub ? "Published" : "Updated"} ${done.length}: ${done.map((t) => `"${t}"`).join(", ")}.`, links: [{ label: "Open it", href: `/blog/${data[0].slug || data[0].id}` }], undo: { tool: "restore_post", args: { items: before, label: done[0] } } };
  }
  if (["merge_posts", "send_to_raw", "delete_post", "move_posts", "set_published"].includes(action.tool)) {
    const TABLES: Record<string, string> = { note: "articles", mcq: "mcq_sets", flashcards: "flashcard_sets", essay: "essays", story: "stories" };
    const table = TABLES[String(a.kind || "note")] || "articles";
    const hasRaw = table === "articles" || table === "mcq_sets" || table === "flashcard_sets";
    const cols = table === "articles" ? "id,title,slug,content,category,published,is_raw,meta_description,deleted_at" : `id,title,slug,category,published,deleted_at${hasRaw ? ",is_raw" : ""}`;
    const q = String(a.query || "").trim().replace(/[%,]/g, " ").slice(0, 100);
    const { data, error } = await (supabase as any).from(table).select(cols).is("deleted_at", null).ilike("title", `%${q}%`).limit(60);
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error(`Nothing has "${q}" in its title.`);
    const num = (t: string) => Number(/part\s*(\d+)/i.exec(t)?.[1] ?? 0);
    const rows = [...data].sort((x: any, y: any) => num(x.title) - num(y.title) || String(x.title).localeCompare(String(y.title)));
    const keep = (r: any) => ({ ...r });
    const now = new Date().toISOString();
    const ids = rows.map((r: any) => r.id);
    const undo: AgentAction = { tool: "restore_post", args: { table, items: rows.map(keep), label: rows[0].title } };
    if (action.tool === "merge_posts") {
      if (table !== "articles") throw new Error("I can merge notes only.");
      if (rows.length < 2) throw new Error(`Only one post matches "${q}", so there is nothing to merge.`);
      const strip = (c: string) => String(c || "").replace(/^## [^\n]*part \d+ of \d+\s*\n+/im, "").replace(/\n*\*\*Next: part \d+ of \d+\*\*[^\n]*\s*$/im, "").trim();
      const merged = rows.map((r: any) => strip(r.content)).join("\n\n").replace(/\n{3,}/g, "\n\n");
      const title = String(a.title).trim().slice(0, 120);
      const held = prepareNote(merged, { title, existing: true }).reasons;
      if (held.length) throw new Error(`The merged note cannot go live yet: ${held.join(", ")}.`);
      const slug = title.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-").replace(/-+/g, "-").slice(0, 90);
      const first = rows[0];
      const category = String(a.category || "").trim() || first.category;
      const { error: e1 } = await (supabase as any).from("articles").update({ title, slug, content: merged, category, unit: category.replace(/^Year\s*\d+:\s*/i, ""), published: true, is_raw: false, toc_enabled: true, updated_at: now }).eq("id", first.id);
      if (e1) throw new Error(e1.message);
      const { error: e2 } = await (supabase as any).from("articles").update({ published: false, is_raw: true, updated_at: now }).in("id", ids.slice(1));
      if (e2) throw new Error(e2.message);
      return { text: `Merged ${rows.length} posts into "${title}" (${merged.split(/\s+/).length} words, ${category}). The other ${rows.length - 1} are in Raw.`, links: [{ label: "Open the merged note", href: `/blog/${slug}` }], undo };
    }
    let patch: Record<string, unknown>; let verb: string;
    if (action.tool === "delete_post") { patch = { deleted_at: now, published: false }; verb = "Deleted"; }
    else if (action.tool === "move_posts") { if (!String(a.category || "").trim()) throw new Error("Tell me which category to move them to."); patch = { category: String(a.category).trim() }; verb = `Moved to ${a.category}`; }
    else if (action.tool === "set_published") { patch = { published: Boolean(a.published) }; verb = a.published ? "Published" : "Unpublished"; }
    else { patch = hasRaw ? { published: false, is_raw: true } : { published: false }; verb = hasRaw ? "Moved to Raw" : "Unpublished"; }
    const { error: e3 } = await (supabase as any).from(table).update(table === "articles" ? { ...patch, updated_at: now } : patch).in("id", ids);
    if (e3) throw new Error(e3.message);
    return { text: `${verb}: ${rows.map((r: any) => `"${r.title}"`).slice(0, 6).join(", ")}${rows.length > 6 ? ` and ${rows.length - 6} more` : ""}.`, undo };
  }
  if (action.tool === "restore_post") {
    const table = String(a.table || "articles");
    for (const it of (a.items || []) as any[]) {
      const { id, ...rest } = it;
      const { error: ue } = await (supabase as any).from(table).update({ ...rest, ...(table === "articles" ? { updated_at: new Date().toISOString() } : {}) }).eq("id", id);
      if (ue) throw new Error(ue.message);
    }
    return { text: `Put ${(a.items || []).length} item(s) back the way they were.` };
  }
  if (action.tool === "clean_notifications") {
    const { data, error } = await (supabase as any).rpc("admin_clean_my_notifications", { p_days: Math.max(0, Number(a.days) || 14) });
    if (error) throw new Error(/schema cache|admin_clean/.test(error.message) ? "Run RUN-THESE.sql first." : error.message);
    return { text: `Notification bell cleared: ${data?.marked_read ?? 0} marked read, ${data?.removed ?? 0} old ones removed.` };
  }
  if (action.tool === "send_notification") {
    const { data, error } = await supabase.functions.invoke("send-notification", { body: { title: String(a.title).trim(), message: String(a.message).trim(), action_url: String(a.link || "").trim() || null, audience: a.audience, study_year: a.audience === "study_year" ? Number(a.year) : null } });
    if (error || data?.error) throw new Error(String(data?.error || error?.message || "The notification could not be sent."));
    return { text: `Sent to ${data?.recipients ?? "?"} users${data?.email_configured ? `; ${data.delivered} emails delivered` : " (in the site only: email sending is not configured)"}.`, links: [{ label: "Notifications", href: "/admin#notifications" }] };
  }
  if (action.tool === "remember") {
    const { data: u } = await supabase.auth.getUser();
    const { error } = await (supabase as any).from("agent_memory").insert({ owner: u.user?.id, note: String(a.note).trim().slice(0, 400) });
    if (error) throw new Error(/agent_memory|schema cache/.test(error.message) ? "Run RUN-THESE.sql first, then I can remember things." : error.message);
    return { text: `I will remember: "${a.note}".` };
  }
  if (action.tool === "forget") {
    const hit = w.memory.filter((m) => m.note.toLowerCase().includes(String(a.match).toLowerCase()));
    for (const m of hit) await (supabase as any).from("agent_memory").delete().eq("id", m.id);
    return { text: hit.length ? `Forgot ${hit.length} note(s).` : "I had nothing like that to forget." };
  }
  if (action.tool === "remove_item") { await removeItem(a.table, String(a.id)); return { text: `Took "${a.title || "the page"}" off the site.`, links: [{ label: "Admin home", href: "/admin" }] }; }
  if (action.tool === "delete_contest") {
    const { error } = await (supabase as any).rpc("admin_delete_contest", { p_slug: String(a.slug) });
    if (error) throw new Error(/admin_delete_contest|schema cache/.test(error.message) ? "Delete needs one database file: run contest-admin-tools.sql in the Lovable SQL editor, then ask me again. Until then you can delete it in Advanced setup." : error.message);
    return { text: `Deleted "${a.slug}".`, links: [{ label: "Contest list", href: "/admin/contests" }] };
  }
  if (action.tool === "set_stage") {
    const c = w.contests.find((x) => x.slug === a.slug); if (!c) throw new Error("Contest not found.");
    await updateContestStage(c.id, a.stage as ContestStage);
    return { text: `"${c.title}" is now ${a.stage}.`, links: [{ label: "Open the contest", href: `/contests/${c.slug}` }] };
  }
  if (action.tool !== "create_contest") throw new Error("I do not know how to do that.");
  const all = a.universities === "all";
  const ids = all ? [] : (a.universities as string[]).map((s) => w.universities.find((u) => u.slug === s)?.id).filter(Boolean) as string[];
  const noQuestions = a.exam === "__none__";
  const exam = noQuestions ? null : pickExam(w.papers, String(a.exam || "")); if (!exam && !noQuestions) throw new Error("No matching exam.");
  const minutes = Math.max(5, Math.min(240, Number(a.minutes) || 30));
  const startsAt = toDate(String(a.start)).toISOString(), endsAt = new Date(toDate(String(a.start)).getTime() + minutes * 60_000).toISOString();
  const years = (Array.isArray(a.years) && a.years.length ? a.years : [1, 2, 3]).map(Number).filter((y: number) => y >= 1 && y <= 6);
  let at = "creating the contest", created: { id: string; slug: string } | null = null;
  try {
    created = await createContest({ title: String(a.title).trim(), subtitle: "", subjects: [], years, format: "One round", registrationOpensAt: new Date().toISOString(), registrationClosesAt: startsAt, startsAt, shareImageUrl: null, published: false });
    at = "setting who can enter"; await setContestUniversityScope(created.id, ids, a.autoAdmit !== false);
    at = "adding the round"; const round = await createContestRound(created.id, "Round 1", minutes * 60);
    if (exam) { at = "adding the questions"; await importExamPaperToContestRound(round.id, exam.id); }
    at = "setting the time"; await configureContestRound({ roundId: round.id, status: "scheduled", startsAt, endsAt, durationSeconds: minutes * 60, tabSwitchLimit: 3, focusLossLimit: 3, autoEliminate: true });
    at = "publishing"; await updateContestDetails(created.id, { title: String(a.title).trim(), subtitle: "", subjects: [], years, format: "One round", registrationOpensAt: new Date().toISOString(), registrationClosesAt: startsAt, startsAt, shareImageUrl: null, published: true });
    at = "opening registration"; await updateContestStage(created.id, "registration");
  } catch (e: any) {
    if (!created) throw e;
    // it got part of the way: keep what exists (hidden from students until it is finished) and say exactly where to carry on
    return {
      partial: true,
      text: `I created "${a.title}" but stopped while ${at}: ${e?.message || "an error"}. It is saved as a draft that students cannot see yet. Carry on from here:`,
      links: [{ label: "Finish it in contest setup", href: `/admin/contests/setup?contest=${created.id}` }, { label: "Preview the page", href: `/contests/${created.slug}` }],
      undo: { tool: "delete_contest", args: { slug: created.slug } },
    };
  }
  const url = `${SITE}/contests/${created.slug}`;
  return {
    text: `Created "${a.title}" and opened registration. Students can register now.`,
    links: [{ label: "Open the contest page", href: `/contests/${created.slug}` }, { label: "Contest settings", href: `/admin/contests/setup?contest=${created.id}` }, { label: "Share on WhatsApp", href: wa(`${a.title} on Ompath Study. Represent your university: ${url}`), external: true }],
    undo: { tool: "delete_contest", args: { slug: created.slug } },
  };
}

// ---- search-engine (SEO) checks on the published posts: read-only scan, and a fixer that keeps the old text so it can be undone
export const PLACEHOLDER = /awaiting edit|source paper|private source/i;
export interface PostRow { id: string; slug: string | null; title: string | null; meta_title: string | null; meta_description: string | null; content?: string | null }

export async function loadPosts(withContent = false): Promise<PostRow[]> {
  const out: PostRow[] = [];
  for (let from = 0; from < 3000; from += 500) {
    const { data, error } = await (supabase as any).from("articles").select(`id,slug,title,meta_title,meta_description${withContent ? ",content" : ""}`).eq("published", true).is("deleted_at", null).order("created_at").range(from, from + 499);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 500) break;
  }
  return out;
}

export async function runSeoScan(): Promise<ActionResult> {
  const posts = (await loadPosts()).filter((p) => !PLACEHOLDER.test(`${p.title} ${p.meta_description}`));
  const len = (s: string | null) => (s || "").trim().length;
  const short = posts.filter((p) => len(p.meta_description) < 70), long = posts.filter((p) => len(p.meta_description) > 165);
  const titleLong = posts.filter((p) => len(p.meta_title || p.title) > 65);
  const dupTitle = (() => { const m = new Map<string, PostRow[]>(); for (const p of posts) { const k = (p.title || "").trim().toLowerCase(); if (k) m.set(k, [...(m.get(k) || []), p]); } return [...m.values()].filter((v) => v.length > 1); })();
  const eg = (rows: PostRow[]) => rows.slice(0, 3).map((p) => `"${(p.title || "").slice(0, 50)}"`).join(", ");
  const lines = [
    `Checked ${posts.length} published posts (private source-paper placeholders skipped).`,
    `Descriptions too short (under 70 characters): ${short.length}${short.length ? `, for example ${eg(short)}` : ""}.`,
    `Descriptions too long (over 165, Google cuts them): ${long.length}${long.length ? `, for example ${eg(long)}` : ""}.`,
    `Titles over 65 characters: ${titleLong.length}${titleLong.length ? `, for example ${eg(titleLong)}` : ""}.`,
    `Posts sharing the same title as another: ${dupTitle.reduce((n, v) => n + v.length, 0)} in ${dupTitle.length} groups${dupTitle.length ? `, for example "${(dupTitle[0][0].title || "").slice(0, 50)}"` : ""}.`,
  ];
  const fixable = short.length + long.length;
  lines.push(fixable ? `I can rewrite the ${fixable} weak descriptions for you, keeping the old text so you can undo. Say "fix the SEO descriptions".` : "Descriptions all look healthy.");
  return { text: lines.join("\n"), links: [{ label: "Polished blogs", href: "/admin/polish" }, { label: "Repeated pages", href: "/admin/duplicates" }] };
}

async function runSeoFix(limit: number): Promise<ActionResult> {
  const n = Math.max(1, Math.min(15, limit));
  const posts = (await loadPosts(true)).filter((p) => !PLACEHOLDER.test(`${p.title} ${p.meta_description}`));
  const len = (s: string | null) => (s || "").trim().length;
  const weak = posts.filter((p) => len(p.meta_description) < 70 || len(p.meta_description) > 165).sort((x, y) => len(x.meta_description) - len(y.meta_description)).slice(0, n);
  if (!weak.length) return { text: "Nothing to fix: every description is between 70 and 165 characters." };
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token; if (!token) throw new Error("Log in as an administrator first.");
  const r = await fetch("/api/ai?task=seo", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ items: weak.map((p) => ({ id: p.id, title: p.title, snippet: (p.content || "").replace(/[#*_>`|-]+/g, " ").replace(/\s+/g, " ").slice(0, 600) })) }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error || "The writer could not answer.");
  const done: { id: string; old: string }[] = [];
  for (const res of (j.results || []) as { id: string; description: string }[]) {
    const post = weak.find((p) => p.id === res.id); if (!post) continue;
    const { error } = await (supabase as any).from("articles").update({ meta_description: res.description, updated_at: new Date().toISOString() }).eq("id", post.id);
    if (!error) done.push({ id: post.id, old: post.meta_description || "" });
  }
  if (!done.length) throw new Error("The writer returned nothing usable. Nothing was changed.");
  const { error: logErr } = await (supabase as any).rpc("admin_agent_log", { p_capability: "seo_fix", p_summary: `Rewrote ${done.length} search descriptions.`, p_detail: { ids: done.map((d) => d.id) }, p_undo: { type: "article_field", field: "meta_description", items: done } });
  const noLog = logErr ? " (I could not record it in the log, so Undo is not available: run autopilot-2.sql.)" : "";
  return { text: `Rewrote ${done.length} of ${weak.length} weak descriptions.${noLog} Ask me to scan again to see what is left.`, links: [{ label: "See the log and undo", href: "/admin/autopilot" }] };
}

/** Read-only questions: answered straight away, nothing is changed. */
export async function runReadOnly(action: AgentAction, w: AgentWorld, source = ""): Promise<ActionResult | null> {
  const a = action.args || {};
  if (action.tool === "seo_errors") return seoErrors(source || String(a.text || ""));
  if (action.tool === "find_everywhere") return findEverywhere(String(a.query || ""));
  if (action.tool === "payments_overview") return paymentsOverview();
  if (action.tool === "seo_scan") return runSeoScan();
  if (action.tool === "find_content") {
    const q = String(a.query || "").trim().replace(/[%,()]/g, " ").slice(0, 80);
    if (q.length < 2) throw new Error("Tell me what to look for.");
    const { data, error } = await (supabase as any).from("articles").select("id,title,slug,published,category").is("deleted_at", null).ilike("title", `%${q}%`).order("created_at", { ascending: false }).limit(8);
    if (error) throw new Error(error.message);
    if (!data?.length) return { text: `No post has "${q}" in its title.` };
    return { text: `Found ${data.length}:\n${data.map((r: any) => `• ${r.title}${r.published ? "" : " (draft)"}${r.category ? ` — ${r.category}` : ""}`).join("\n")}`, links: data.slice(0, 4).map((r: any) => ({ label: String(r.title).slice(0, 28), href: `/blog/${r.slug || r.id}` })) };
  }
  if (action.tool === "notification_report") {
    const { data, error } = await (supabase as any).from("user_notifications").select("email_status,email_error,created_at").order("created_at", { ascending: false }).limit(300);
    if (error) throw new Error(error.message);
    const by: Record<string, number> = {}; for (const r of data || []) by[r.email_status] = (by[r.email_status] || 0) + 1;
    const errs = [...new Set((data || []).filter((r: any) => r.email_error).map((r: any) => String(r.email_error).slice(0, 80)))].slice(0, 3);
    return { text: `Last ${data?.length ?? 0} notifications: ${Object.entries(by).map(([k, v]) => `${v} ${k}`).join(", ") || "none"}.${errs.length ? `\nEmail errors seen: ${errs.join(" | ")}` : ""}${by.failed ? "\nFailures usually mean the email service key is missing or a mailbox rejected it; in-site notifications still arrived." : ""}`, links: [{ label: "Notifications", href: "/admin#notifications" }] };
  }
  if (action.tool === "pending_summary") {
    const db = supabase as any;
    const [fixes, drafts, disputes, jobs] = await Promise.all([
      db.from("paper_fixes").select("status"),
      db.from("ai_drafts").select("id", { count: "exact", head: true }).eq("status", "pending"),
      db.from("mcq_review_log").select("disputed").neq("disputed", "[]").limit(300),
      db.rpc("admin_background_jobs"),
    ]);
    const by: Record<string, number> = {}; for (const r of fixes.data || []) by[r.status] = (by[r.status] || 0) + 1;
    const disputed = (disputes.data || []).reduce((n: number, r: any) => n + (r.disputed?.length || 0), 0);
    const jobLines = (jobs.data || []).map((j: any) => `${j.job}: ${j.active ? `runs ${j.schedule}` : "paused"}${j.waiting ? `, ${j.waiting} waiting` : ""}`);
    return { text: [
      `Written-paper changes waiting for approval: ${by.pending || 0} (approved ${by.approved || 0}, already fine ${by.clean || 0}).`,
      `AI note drafts waiting: ${drafts.count ?? 0}.`,
      `Answers where the AI examiner disagrees with the key: ${disputed}.`,
      jobLines.length ? `Background jobs: ${jobLines.join(" | ")}.` : "",
    ].filter(Boolean).join("\n"), links: [{ label: "Written papers", href: "/admin/paper-fixes" }, { label: "AI notes", href: "/admin/drafts" }] };
  }
  if (action.tool === "site_stats") {
    const { data, error } = await (supabase as any).rpc("admin_site_stats", { p_days: Math.max(1, Math.min(90, Number(a.days) || 7)) });
    if (error) throw new Error(error.message);
    const t = data?.totals || data || {};
    return { text: `Visitors, last ${data?.days ?? a.days ?? 7} days: ${JSON.stringify(t).slice(0, 400)}`, links: [{ label: "Full visitor report", href: "/admin/analytics" }] };
  }
  if (action.tool === "contest_report") {
    const c = w.contests.find((x) => x.slug === a.slug); if (!c) throw new Error("I could not find that contest.");
    const rows = await loadAdminContestRegistrations(c.id);
    const by = new Map<string, number>(); for (const r of rows) { const k = r.contest_universities?.abbreviation || r.contest_universities?.name || "?"; by.set(k, (by.get(k) || 0) + 1); }
    const verified = rows.filter((r) => r.status === "verified").length;
    return { text: `"${c.title}": ${rows.length} registered (${verified} confirmed). ${[...by].map(([k, v]) => `${k} ${v}`).join(", ") || "Nobody yet."}`, links: [{ label: "Open the contest", href: `/contests/${c.slug}` }, { label: "Contest settings", href: `/admin/contests/setup?contest=${c.id}` }] };
  }
  return null;
}

export async function askAgent(message: string, history: { role: "user" | "assistant"; content: string }[], context: AgentContext): Promise<{ reply: string; ask: { question: string; options: string[] } | null; actions: AgentAction[] }> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) throw new Error("Log in as an administrator first.");
  let r: Response;
  try { r = await fetch("/api/ai?task=agent", { method: "POST", signal: AbortSignal.timeout(60_000), headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ message, history, context }) }); }
  catch { throw new Error("The assistant took too long to answer. Please send it again."); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error || "The assistant could not answer.");
  return { reply: String(j.reply || ""), ask: j.ask && Array.isArray(j.ask.options) ? { question: String(j.ask.question || ""), options: j.ask.options.map(String) } : null, actions: Array.isArray(j.actions) ? j.actions : [] };
}
