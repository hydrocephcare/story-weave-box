// What the admin assistant can do on every site at once: read and repair search-engine errors, find and edit anything that is published
// (notes, questions, papers, news, events, groups), add an event, and set up payments. Each change keeps the old values for Undo.
import { supabase } from "@/integrations/supabase/client";
import type { ActionResult, AgentAction } from "@/lib/adminAgent";
import { addressOf } from "@/lib/hosts.js";
import { KINDS } from "@/next/rules.js";

const db = () => supabase as any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

interface Shelf { table: string; name: string; many: string; title: string; path: (r: Row) => string; live: Row; hidden: Row; isLive: (r: Row) => boolean; only?: [string, string]; not?: [string, string[]]; columns: string; edit: Record<string, string> }
const soft = { live: { published: true }, hidden: { published: false }, isLive: (r: Row) => Boolean(r.published) };
const NEWS = "Health news", QUESTIONS = "Health questions", SWAHILI = "Maswali ya afya";
const words = { title: "title", description: "meta_description", category: "category", google_title: "meta_title" };
/** Everything the site publishes, where it lives and what may be changed about it. */
export const SHELVES: Record<string, Shelf> = {
  note: { table: "articles", name: "note", many: "Notes", title: "title", path: (r) => `/blog/${r.slug || r.id}`, ...soft, columns: "id,title,slug,published,category,meta_title,meta_description,og_image_url", edit: { ...words, text: "content", picture: "og_image_url" } },
  mcq: { table: "mcq_sets", name: "question set", many: "Question sets", title: "title", path: (r) => `/mcqs/${r.slug || r.id}`, ...soft, columns: "id,title,slug,published,category,meta_title,meta_description,og_image_url", edit: { ...words, picture: "og_image_url" } },
  flashcards: { table: "flashcard_sets", name: "flashcard set", many: "Flashcards", title: "title", path: (r) => `/flashcards/${r.slug || r.id}`, ...soft, columns: "id,title,slug,published,category,meta_title,meta_description,og_image_url", edit: { ...words, picture: "og_image_url" } },
  essay: { table: "essays", name: "essay page", many: "Essays", title: "title", path: (r) => `/essays/${r.slug || r.id}`, ...soft, columns: "id,title,slug,published,category,meta_title,meta_description,og_image_url", edit: { ...words, picture: "og_image_url" } },
  paper: { table: "full_papers", name: "past paper", many: "Past papers", title: "title", path: (r) => `/papers/${r.slug}`, ...soft, columns: "id,title,slug,published,category,meta_title,meta_description", edit: words },
  news: { table: "stories", name: "health report", many: "Health news", title: "title", path: (r) => `/news/${r.slug || r.id}`, ...soft, only: ["category", NEWS], columns: "id,title,slug,published,category,meta_title,meta_description,cover_image_url", edit: { title: "title", description: "meta_description", google_title: "meta_title", text: "content", picture: "cover_image_url" } },
  question: { table: "stories", name: "health answer", many: "Health questions", title: "title", path: (r) => `/questions/${r.slug || r.id}`, ...soft, only: ["category", QUESTIONS], columns: "id,title,slug,published,category,meta_title,meta_description,cover_image_url", edit: { title: "title", description: "meta_description", google_title: "meta_title", text: "content", picture: "cover_image_url" } },
  story: { table: "stories", name: "story", many: "Student stories", title: "title", path: (r) => `/stories/${r.slug || r.id}`, ...soft, not: ["category", [NEWS, QUESTIONS, SWAHILI]], columns: "id,title,slug,published,category,meta_title,meta_description,cover_image_url", edit: { ...words, text: "content", picture: "cover_image_url" } },
  event: { table: "opportunities", name: "event or opportunity", many: "OmpathPulse", title: "title", path: (r) => `/opportunities/${r.slug}`, live: { status: "published" }, hidden: { status: "rejected" }, isLive: (r) => r.status === "published", columns: "id,title,slug,status,kind,organiser,summary,place,country,opens_on,closes_on,starts_on,ends_on,apply_url,cost", edit: { title: "title", description: "summary", kind: "kind", organiser: "organiser", place: "place", country: "country", opens_on: "opens_on", closes_on: "closes_on", starts_on: "starts_on", ends_on: "ends_on", link: "apply_url", cost: "cost" } },
  group: { table: "health_groups", name: "group", many: "Health groups", title: "name", path: () => "/health-groups", live: { status: "published" }, hidden: { status: "rejected" }, isLive: (r) => r.status === "published", columns: "id,name,slug,status,about,url,country,who", edit: { title: "name", description: "about", link: "url", country: "country", who: "who" } },
};
const clean = (q: unknown) => String(q || "").trim().replace(/[%,()*]/g, " ").replace(/\s+/g, " ").slice(0, 90);
async function look(shelf: Shelf, query: string, limit: number): Promise<Row[]> {
  let q = db().from(shelf.table).select(shelf.columns).limit(limit);
  // every word must be in the title, in any order
  for (const w of query.split(" ").filter((x) => x.length > 1).slice(0, 7)) q = q.ilike(shelf.title, `%${w}%`);
  if (/articles|mcq_sets|flashcard_sets|essays|stories|full_papers/.test(shelf.table)) q = q.is("deleted_at", null);
  if (shelf.only) q = q.eq(shelf.only[0], shelf.only[1]);
  if (shelf.not) q = q.not(shelf.not[0], "in", `(${shelf.not[1].map((v) => `"${v}"`).join(",")})`);
  const { data, error } = await q;
  if (error) throw new Error(`${shelf.many}: ${error.message}`);
  return data || [];
}

/** Read-only: where a subject appears, on all the sites. */
export async function findEverywhere(query: string): Promise<ActionResult> {
  const q = clean(query);
  if (q.length < 2) throw new Error("Tell me what to look for.");
  const found = await Promise.all(Object.entries(SHELVES).map(async ([, s]) => ({ s, rows: await look(s, q, 6).catch(() => [] as Row[]) })));
  const hit = found.filter((f) => f.rows.length);
  if (!hit.length) return { text: `Nothing on any of the sites has "${q}" in its title.` };
  return {
    text: hit.map(({ s, rows }) => `${s.many}:\n${rows.map((r) => `• ${r[s.title]}${s.isLive(r) ? "" : " (not shown)"}`).join("\n")}`).join("\n\n"),
    links: hit.flatMap(({ s, rows }) => rows.filter(s.isLive).slice(0, 1).map((r) => ({ label: `${s.many}: ${String(r[s.title]).slice(0, 26)}`, href: addressOf(s.path(r)), external: true }))).slice(0, 6),
  };
}

const DATE = /^20\d\d-\d\d-\d\d$/;
/** The change as the table wants it, or the reason it cannot be made. */
export function changesFor(shelf: Shelf, changes: Row = {}): { patch: Row; problem: string } {
  const patch: Row = {};
  for (const [k, v] of Object.entries(changes)) {
    if (v === undefined || v === null || v === "") { if (/_on$/.test(k) && shelf.edit[k]) patch[shelf.edit[k]] = null; continue; }
    const column = shelf.edit[k];
    if (!column) return { patch, problem: `"${k}" cannot be changed on a ${shelf.name}` };
    const value = String(v).trim();
    if (/_on$/.test(k) && !DATE.test(value)) return { patch, problem: `"${value}" is not a date I can read` };
    if ((k === "link" || k === "picture") && !/^https:\/\/\S+$/.test(value)) return { patch, problem: `the ${k} must begin with https://` };
    if (k === "kind" && !KINDS.some((x: { id: string }) => x.id === value)) return { patch, problem: `"${value}" is not a kind of event we list` };
    if (k === "title" && value.length < 4) return { patch, problem: "the title is too short" };
    patch[column] = k === "description" ? value.slice(0, shelf.table === "health_groups" ? 600 : 220) : k === "country" ? value.slice(0, 2).toUpperCase() : value;
  }
  return { patch, problem: "" };
}
const logUndo = (summary: string, items: Row[]) => db().rpc("admin_agent_log", { p_capability: "assistant", p_summary: summary.slice(0, 590), p_detail: {}, p_undo: { type: "rows", items } });

export async function editItem(a: Row): Promise<ActionResult> {
  const shelf = SHELVES[String(a.kind)];
  if (!shelf) throw new Error("Tell me what kind of page it is.");
  const q = clean(a.query), { patch, problem } = changesFor(shelf, a.changes);
  if (problem) throw new Error(`I did not change it: ${problem}.`);
  if (a.status === "live") Object.assign(patch, shelf.live); else if (a.status === "hidden") Object.assign(patch, shelf.hidden);
  if (!Object.keys(patch).length) throw new Error("Tell me what to change.");
  const rows = await look(shelf, q, a.all ? 60 : 8), exact = rows.filter((r) => String(r[shelf.title]).toLowerCase() === q.toLowerCase());
  const chosen = exact.length === 1 ? exact : rows;
  if (!chosen.length) throw new Error(`No ${shelf.name} has "${q}" in its title.`);
  if (chosen.length > 1 && !a.all) throw new Error(`More than one ${shelf.name} fits "${q}": ${chosen.slice(0, 5).map((r) => `"${r[shelf.title]}"`).join(", ")}. Say which one, or say "all of them".`);
  if (chosen.length > 1 && Object.keys(patch).some((k) => [shelf.title, "content", "slug"].includes(k))) throw new Error("The same title or text cannot be given to several pages.");
  // columns that are long are not in the list, so the old value is read before it is replaced
  const keys = Object.keys(patch), { data: before, error: e1 } = await db().from(shelf.table).select(["id", ...keys].join(",")).in("id", chosen.map((r) => r.id));
  if (e1) throw new Error(e1.message);
  if (patch.content !== undefined && String(patch.content).length < String(before?.[0]?.content || "").length * 0.6) throw new Error("The new text is much shorter than the page, so I did not save it.");
  await logUndo(`Changed ${chosen.length} ${shelf.name}${chosen.length > 1 ? "s" : ""}: ${chosen.slice(0, 4).map((r) => r[shelf.title]).join(", ")}`, (before || []).map(({ id, ...old }: Row) => ({ table: shelf.table, id, old })));
  const stamp = ["stories", "health_groups"].includes(shelf.table) ? {} : { updated_at: new Date().toISOString() };
  const { data: after, error } = await db().from(shelf.table).update({ ...patch, ...stamp }).in("id", chosen.map((r) => r.id)).select("id");
  if (error) throw new Error(error.message);
  if (!after?.length) throw new Error("The database did not accept the change. Sign in again as an administrator, then try once more.");
  const what = a.status === "live" ? "Published" : a.status === "hidden" ? "Took off the site" : "Changed";
  return { text: `${what}: ${chosen.slice(0, 6).map((r) => `"${patch[shelf.title] || r[shelf.title]}"`).join(", ")}${chosen.length > 6 ? ` and ${chosen.length - 6} more` : ""}. Pages show it within five minutes.`, links: [{ label: "Open it", href: addressOf(shelf.path(chosen[0])), external: true }, { label: "See the log and undo", href: "/admin/autopilot" }], undo: { tool: "restore_post", args: { table: shelf.table, items: before, label: chosen[0][shelf.title] } } as AgentAction };
}

export async function addEvent(a: Row): Promise<ActionResult> {
  const shelf = SHELVES.event, { patch, problem } = changesFor(shelf, { title: a.title, description: a.description, kind: a.kind, organiser: a.organiser, place: a.place, country: a.country, opens_on: a.opens_on || undefined, closes_on: a.closes_on || undefined, starts_on: a.starts_on || undefined, ends_on: a.ends_on || undefined, link: a.link, cost: a.cost });
  if (problem) throw new Error(`I did not add it: ${problem}.`);
  if (!patch.title || !patch.apply_url || !(patch.closes_on || patch.starts_on)) throw new Error("An event needs a name, a full https:// link and at least one date (when it closes or when it starts).");
  let key = ""; try { const u = new URL(patch.apply_url); key = `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}${/[?&](id|p|application_form)=/.test(u.search) ? u.search : ""}`.toLowerCase(); } catch { throw new Error("The link is not complete."); }
  const slug = `${String(patch.title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)}-${crypto.randomUUID().slice(0, 4)}`;
  const { data, error } = await db().from("opportunities").insert({ kind: "conference", ...patch, country: patch.country || "", online: /online|virtual|zoom/i.test(String(a.place || "")), free: /free/i.test(String(a.cost || "")), slug, source_url: patch.apply_url, source_name: patch.organiser || "", link_key: key, status: "published", note: "Added by the administrator" }).select("id,slug").maybeSingle();
  if (error) throw new Error(/duplicate|unique/i.test(error.message) ? "An event with this link is already listed. Ask me to change that one." : error.message);
  return { text: `Added to OmpathPulse: "${patch.title}". It shows within five minutes.`, links: [{ label: "Open it", href: addressOf(`/opportunities/${data?.slug || slug}`), external: true }], undo: { tool: "edit_item", args: { kind: "event", query: patch.title, status: "hidden" } } as AgentAction };
}

// ── search engine errors ────────────────────────────────────────────────
async function seoCall(body: Row): Promise<Row> {
  const { data, error } = await supabase.functions.invoke("seo-errors", { body });
  if (error) throw new Error(error.message);
  return (data || {}) as Row;
}
export async function seoErrors(text: string): Promise<ActionResult> {
  const r = await seoCall({ action: "diagnose", text: text.slice(0, 60000) });
  if (!r.pages?.length) return { text: String(r.text || "I found no address in that text.") };
  const fine = r.pages.filter((p: Row) => p.ok).length;
  const fixes = r.fixes ? [{ tool: "fix_pages", args: r.fixes } as AgentAction] : [];
  return {
    text: `I opened ${r.checked} address${r.checked === 1 ? "" : "es"} the way Google does. ${fine} need${fine === 1 ? "s" : ""} nothing.\n\n${r.pages.map((p: Row) => `• ${p.text}`).join("\n")}`,
    fixes,
  };
}
export const fixPages = async (a: Row): Promise<ActionResult> => { const r = await seoCall({ action: "fix", ...a }); return { text: String(r.text), links: [{ label: "See the log and undo", href: "/admin/autopilot" }] }; };
export function fixLine(a: Row): string {
  const bits = [
    a.redirects?.length && `send ${a.redirects.length} old address${a.redirects.length === 1 ? "" : "es"} to the right page (${a.redirects.slice(0, 3).map((x: Row) => `${x.from} → ${x.to}`).join(", ")}${a.redirects.length > 3 ? ", …" : ""})`,
    a.gone?.length && `mark ${a.gone.length} address${a.gone.length === 1 ? "" : "es"} as gone for good (${a.gone.slice(0, 3).join(", ")})`,
    a.remove?.length && `remove the rule for ${a.remove.slice(0, 3).join(", ")}`,
    a.rewrite?.length && `rewrite ${a.rewrite.length} search title${a.rewrite.length === 1 ? "" : "s"} and descriptions`,
    a.announce?.length && `tell the other search engines about ${a.announce.length} page${a.announce.length === 1 ? "" : "s"}`,
  ].filter(Boolean);
  return bits.length ? `${bits.join("; ")}.`.replace(/^./, (c) => c.toUpperCase()) : "";
}

// ── payments for the whole site ─────────────────────────────────────────
/** Every part that can be locked, and what it is worth locking. Reading pages are never locked: they are what Google and new readers come for. */
export const PAID_PARTS = [
  { id: "answers", name: "Past-paper and essay answers" }, { id: "questions", name: "Question banks after the free ones" }, { id: "exams", name: "Timed exams" }, { id: "downloads", name: "PDF downloads" },
] as const;
export async function paymentsOverview(): Promise<ActionResult> {
  const { billingReport, loadPrices } = await import("@/lib/billing"), { getSetting } = await import("@/lib/appSettings");
  const [report, p, mcq, pay] = await Promise.all([billingReport(), loadPrices(), getSetting("mcq_paywall_enabled"), getSetting("paystack_enabled")]);
  const on = p.subscriptions;
  const line = (name: string, state: string) => `• ${name}: ${state}`;
  return { text: [
    report, "", "Part by part:",
    line("Reading (notes, topics, health, news, events)", "always free, so Google and new readers can open it"),
    line("Past-paper and essay answers", on && p.revealPrice > 0 ? `locked, the first ${p.freePercent}% free` : "free"),
    line("Question banks", on && mcq === "true" && p.mcqPrice > 0 ? `locked after ${p.mcqFreeLimit} free questions` : "free"),
    line("Timed exams", on && p.examPrice > 0 ? `KES ${p.examPrice} each, or a plan` : "free"),
    line("PDF downloads", p.downloads ? (on ? "with a plan" : "free") : "switched off"),
    line("Card and M-Pesa payment", pay === "true" ? "working (Paystack)" : "SWITCHED OFF: nobody can pay until you switch it on"),
  ].join("\n"), links: [{ label: "Billing", href: "/admin/billing" }] };
}
export function paymentsLine(a: Row): { line: string; problem: string } {
  const price = Number(a.price), days = Number(a.days || 30), usd = a.price_usd === undefined ? undefined : Number(a.price_usd), locked = Array.isArray(a.lock) ? a.lock.filter((x: string) => PAID_PARTS.some((p) => p.id === x)) : PAID_PARTS.map((p) => p.id);
  if (a.mode === "off") return { line: "Make everything on every site free: no prices, no locks. Prices you set stay saved for later.", problem: "" };
  const problem = !(price >= 3) ? "the plan price in KES is missing" : !(days >= 1) ? "the number of days is not right" : usd !== undefined && !(usd >= 2) ? "the price abroad must be at least USD 2" : !locked.length ? "nothing is chosen to be locked" : "";
  return { problem, line: `Set up payments for the whole site: one plan of KES ${price || "?"}${usd ? ` (USD ${usd} abroad)` : ""} for ${days} days. It opens: ${PAID_PARTS.filter((p) => locked.includes(p.id)).map((p) => p.name.toLowerCase()).join(", ")}. Notes, topics, health pages, news and events stay free so Google and new readers can open them. ${Number(a.free_percent) ? `${a.free_percent}%` : "A quarter"} of each locked page stays free to see.` };
}
export async function setupPayments(a: Row): Promise<ActionResult> {
  const { savePrices, loadPrices } = await import("@/lib/billing"), { saveSetting } = await import("@/lib/appSettings");
  const { problem } = paymentsLine(a); if (problem) throw new Error(`I did not change anything: ${problem}.`);
  if (a.mode === "off") { await savePrices({ subscriptions: false }); return { text: "Everything is free now, on every site.", links: [{ label: "Billing", href: "/admin/billing" }] }; }
  const lock: string[] = Array.isArray(a.lock) ? a.lock : PAID_PARTS.map((p) => p.id), has = (x: string) => lock.includes(x), now = await loadPrices(), days = Math.round(Number(a.days || 30));
  await savePrices({
    plans: [{ id: days >= 300 ? "annual" : `plan-${days}`, label: String(a.plan_name || (days >= 300 ? "Annual plan" : days >= 80 ? "Semester plan" : days >= 28 ? "Monthly plan" : `${days}-day plan`)), price: Number(a.price), internationalPrice: a.price_usd === undefined ? now.plans[0]?.internationalPrice ?? 5 : Number(a.price_usd), durationValue: days, durationUnit: "days", days, download: true }],
    revealPrice: has("answers") ? Math.max(1, now.revealPrice || 5) : 0,
    examPrice: has("exams") ? Math.max(1, now.examPrice || 10) : 0,
    mcqPrice: has("questions") ? Math.max(1, now.mcqPrice || 10) : 0,
    ...(a.free_questions !== undefined ? { mcqFreeLimit: Number(a.free_questions) } : has("questions") && !now.mcqFreeLimit ? { mcqFreeLimit: 10 } : {}),
    ...(a.free_percent !== undefined ? { freePercent: Number(a.free_percent) } : {}),
    downloads: true, subscriptions: true,
  });
  await saveSetting("mcq_paywall_enabled", has("questions") ? "true" : "false");
  await saveSetting("paystack_enabled", "true");
  const seen = await paymentsOverview();
  return { ...seen, text: `Payments are set up.\n\n${seen.text}\n\nOpen a locked page in a private window to see what a student sees.` };
}

/** What the site itself says about a subject, so questions on "malaria" are written from our own checked pages and not from nothing. */
export async function textAbout(topic: string): Promise<string> {
  const q = clean(topic); if (q.length < 3) return "";
  const slug = q.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const [notes, page] = await Promise.all([look({ ...SHELVES.note, columns: "id,title,slug,published,content" }, q, 4).catch(() => [] as Row[]), db().from("topic_pages").select("name,content").eq("status", "published").or(`slug.eq.${slug},slug.ilike.${slug}*`).limit(1).then((r: Row) => r.data?.[0], () => null)]);
  const plain = (v: unknown): string => (typeof v === "string" ? v : Array.isArray(v) ? v.map(plain).join("\n") : v && typeof v === "object" ? Object.entries(v as Row).filter(([k]) => !/^(?:u|url|full|credit|licence|page|model|aiReview|visuals?|images?|practice|mcqs?)$/.test(k)).map(([, x]) => plain(x)).join("\n") : "");
  return [page ? plain(page.content) : "", ...notes.filter((n) => n.published).map((n) => `${n.title}\n${n.content || ""}`)].join("\n\n").replace(/!\[[^\]]*\]\([^)]*\)/g, "").slice(0, 20000).trim();
}
