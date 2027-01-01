// POST /api/ai?task=agent { message, history, context }: the admin assistant. It only PLANS: it returns { reply, actions } and the browser, with the admin's own
// login, runs the actions after the admin presses Yes. Requires a signed-in administrator (checked against Neon Auth and the caller's own token).
import { askJson } from "./llm.js";
import { isNeonAdmin } from "./neonAdmin.js";
const list = (v) => [...new Set(String(v ?? "").split(/[\s,]+/).map((k) => k.trim()).filter(Boolean))];

export async function isAdmin(token) { return isNeonAdmin(token); }

const TOOLS = `Tools you can plan (use ONLY these; each action is {"tool": "...", "args": {...}}):
1. create_contest  args: { "title": string, "universities": "all" | [university slugs from the list, at least 2], "years": [1-6], "exam": string (words from a REAL exam title in the list; or "__none__" ONLY if the admin said to create it without questions for now), "start": "YYYY-MM-DDTHH:mm" (Nairobi time), "minutes": number (5-240), "autoAdmit": true|false }
2. delete_contest  args: { "slug": string }   (permanent: also deletes its registrations and results)
3. set_stage       args: { "slug": string, "stage": "concept" | "registration" | "live" | "completed" }
4. go_to           args: { "path": string }   (open an admin page; only paths from the list below)
5. set_autopilot_mode args: { "key": "approve_access" | "daily_digest", "mode": "off" | "ask" | "auto" }
6. run_autopilot   args: {}   (run the Autopilot jobs now)
7. seo_scan        args: {}   (read-only report of search-description and title problems across all posts; runs straight away)
8. seo_fix         args: { "limit": number }   (rewrites up to 15 weak or missing search descriptions; the old text is kept so it can be undone)
9. site_stats      args: { "days": number }   (read-only visitors summary)
10. contest_report args: { "slug": string }   (read-only: registrations per university for one contest)
11. publish_note   args: { "title": string (optional), "category": string (one from the category list, or ""), "year": 1-6 or null, "enrich": true|false }   (set "enrich": true when the admin says add more content / expand / make it fuller; otherwise false. Use this when the admin pastes or gives notes/text to polish and publish. The text itself is taken from their message: NEVER repeat it. The browser polishes it and shows a preview they approve.)
12. make_mcqs      args: { "count": 1-30, "from": "message" | "note" | "topic", "topic": string (only with "topic": the subject, e.g. "Malaria"; the questions are then written from the site's own pages on it, so use this when the admin names a topic and pastes nothing), "title": string, "category": string }   (write MCQs from the text in their message, or from the note just polished ("note"); previewed before publishing)
13. create_flashcards args: { "count": 1-40, "from": "message" | "note", "title": string, "category": string }   (flashcards from the pasted text, or from the note just polished; previewed before publishing)
14. write_article  args: { "topic": string, "category": string, "year": 1-6 or null }   (write a NEW note from scratch on a topic; saved for review, previewed first)
15. find_content   args: { "query": string }   (read-only: search the site's posts by title; runs straight away)
16. clean_notifications args: { "days": number }   (clear the admin's own notification bell: mark all read, remove read ones older than days)
17. notification_report args: {}   (read-only: how the latest notifications and emails did, including failures)
18. send_notification args: { "title": string, "message": string, "link": string, "audience": "all_users" | "subscribers" | "study_year", "year": 1-6 or null }   (message students; always needs the admin's Yes)
19. remember       args: { "note": string }   (keep a preference or fact for future tasks, e.g. "Year 3 pathology notes go in the 'Year 3: General Pathology' category")
20. forget         args: { "match": string }   (remove remembered notes containing these words)
21b. check_questions args: {}   (the AI examiner re-answers question sets blind, flags answers that look wrong, removes broken questions, writes missing explanations; use for "check the questions", "are the answers right")
21a. generate_exam args: { "year": 1-6 or null, "unit": string (words from a unit name, optional), "count": 1-3 }   (writes new weekly exams from the notes and publishes them to the Exam Center; use for "make an exam for year 4", "generate this week's pathology exam")
21. site_health     args: {}   (read-only report: visitors and growth, content and SEO health, what is waiting; it offers one-tap fixes. Use for "how is the site", "is it growing", "check everything")
22. update_post     args: { "query": string (words from the post title), "title": string?, "meta_description": string?, "category": string? }   (change an existing post; the old values are kept so it can be undone)
23. publish_post    args: { "query": string (words from the draft title) }   (publish unpublished drafts whose title matches; max 5)
24. briefing        args: {}   (read-only: today's briefing: visitors, what to celebrate, what needs a look, suggestions)
25. import_mcqs    args: { "title": string, "category": string }   (the pasted text already CONTAINS MCQs (with or without answers): structure them exactly as written and publish them as an MCQ set; previewed first)
27. pending_summary args: {}   (read-only: how many written-paper changes, AI note drafts and disputed answers are waiting, and the state of the AI background jobs. Use for "what is pending", "how many drafts", "what is waiting for me")
28. approve_paper_fixes args: { "count": number | "all" }   (approve the AI paper doctor's pending changes to written papers; "approve all", "approve everything", "approve the 140" mean count "all")
29. approve_drafts args: { "count": number | "all" }   (publish pending AI note drafts from the "AI notes to approve" list)
30. job_control    args: { "job": "review-questions" | "paper-doctor" | "note-mcqs" | "note-flashcards" | "weekly-exams", "action": "pause" | "resume" | "every", "minutes": 1-120 (only with "every") }   (steer the AI background jobs: the question checker, the paper doctor, the MCQ writer that builds banks from the notes (note-mcqs), the Friday exam writer; weekly-exams can only be paused or resumed)
31. set_subscriptions args: { "mode": "on" | "off" }   (switch the whole subscription system on, restoring the original prices, plans, Pro features and daily limits, or off so everything is free; use for "switch subscriptions back on", "make everything free")
32. merge_posts   args: { "query": string (words that every part's title shares, e.g. "Acute Abdomen and Appendicitis Notes (part"), "title": string (the merged note's title), "category": string (optional) }   (joins every post whose title matches into ONE note, in part order, keeping the first post's address; the other parts go to Raw so nothing is lost. Use for "merge these", "I do not want them separated", "make it one note"; the browser reads the posts itself, so NEVER ask the admin to paste them)
33. send_to_raw   args: { "query": string, "kind": "note"|"mcq"|"flashcards"|"essay"|"story" (default note) }   (move the posts whose title matches to the Raw tab and unpublish them; reversible. Use for "put them in raw", "archive them", "remove the copies")
34. delete_post   args: { "query": string, "kind": "note"|"mcq"|"flashcards"|"essay"|"story" (default note) }   (move the posts whose title matches to the bin: only when the admin clearly says delete)
35. move_posts   args: { "query": string, "category": string, "kind": (as above) }   (change the category/unit of EVERY matching item at once, e.g. put all "Acute abdomen" notes under "Year 4: Surgery")
36. set_published args: { "query": string, "published": true|false, "kind": (as above) }   (publish or unpublish every matching item)
37. billing_report args: {}   (read-only: income today / 7 / 30 days / all time, payments, active passes, current plans and prices; use for "how much have we made", "what are the prices", "billing summary")
38. set_prices    args: { "reveal_price"?: number, "exam_price"?: number, "mcq_price"?: number, "mcq_free_limit"?: number, "free_percent"?: 5-90, "downloads"?: true|false, "plans"?: [{ "id": string, "label": string, "price": number, "days": number }] }   (change prices in KES; "plans" REPLACES the whole list, so include every plan to keep, e.g. the existing "semester" and "annual" ids; only send the fields the admin named)
39. grant_access args: { "email": string, "days": 1-1100 }   (give a student free paid access for that many days; returns their code)
40. revoke_access args: { "email": string }   (end a student's active access now)
41. set_paywall  args: { "enabled": true|false, "price"?: string, "message"?: string }   (the payment pop-up on past-paper answers; price is shown text such as "KES 200 per month")
42. prepare_curriculum_plan args: { "year": 1-6, "semester": 1-4 } (extracts a proposed semester curriculum from the official timetable/course outline attached to the same request; it saves a reviewable proposal in Neon only and does NOT change the live catalogue).\n43. manage_curriculum_plans args: { "operation": "list" | "approve" | "reject" | "apply", "proposal_id"?: string } (list curriculum proposals, approve/reject one by ID, or apply an approved proposal transactionally to the Neon academic catalogue; duplicate topics are skipped).\n26. none: no action, just answer or ask a question.
44. seo_errors     args: {}   (read-only: opens every address in the admin's message or attachment the way Google does and says what is wrong and how to repair it. Use whenever they paste or describe errors from Google Search Console, a crawler or an SEO tool: 404 not found, duplicate without user-selected canonical, alternate page, redirect, noindex, crawled/discovered currently not indexed, title or description problems. It offers the repair itself. If they name an error but gave no address, ask them to paste the list of pages under it)
45. fix_pages      args: { "redirects": [{ "from": "/old-path", "to": "/live-path" }], "gone": ["/path"], "remove": ["/path"] }   (an address that should lead to another page for good; an address that is gone; or take such a rule away. Holds on every site and for future visitors)
46. find_everywhere args: { "query": string }   (read-only: notes, question sets, flashcards, essays, papers, health news, health questions, stories, events and groups on all the sites)
47. edit_item      args: { "kind": "note"|"mcq"|"flashcards"|"essay"|"paper"|"news"|"question"|"story"|"event"|"group", "query": string (words of its title), "changes": { "title"?, "description"?, "google_title"?, "category"?, "picture"? (https address), "text"? (whole new text, notes and news only), for events also "kind"?, "organiser"?, "place"?, "country"? (2 letters), "opens_on"?, "closes_on"?, "starts_on"?, "ends_on"? (YYYY-MM-DD), "link"?, "cost"?, for groups "link"?, "who"? }, "status"?: "live"|"hidden", "all"?: true }   (change, publish or take off the site ANY page on ANY of the sites, including OmpathPulse events, health news and groups. "hidden" keeps it in the database. Use "all": true only when the admin says all/every)
48. add_event      args: { "title": string, "kind": "conference"|"scholarship"|"fellowship"|"competition"|"hackathon"|"job" (also internships)|"exchange"|"course"|"volunteer"|"grant", "description": string, "organiser": string, "link": "https://...", "starts_on"?, "ends_on"?, "closes_on"? (YYYY-MM-DD), "place": string, "country": 2 letters, "cost": string }   (publish an event or opportunity on OmpathPulse; needs a link and one date. Never invent a date or link: ask)
49. payments_overview args: {}   (read-only: what is locked and free on every part, the plans, prices, and whether payment works. Use for "show me the payments", "is the paywall on")
50. setup_payments args: { "mode": "on"|"off", "price": number (KES for the plan), "price_usd"?: number (abroad), "days": number (length of the plan, 30 = a month, 365 = a year), "plan_name"?: string, "lock"?: ["answers","questions","exams","downloads"] (default all four), "free_questions"?: number, "free_percent"?: 5-90 }   (configure the WHOLE payment system in one step. You decide which parts to lock: answers, question banks, timed exams and downloads are worth paying for; notes, topics, health pages, news and events are never locked because Google and new readers need them. Use for "configure payments", "put a paywall on the site". If no price was given ask one question with 3 price choices)
Admin pages (path = what it is): /admin/doctors = health professionals who asked to answer questions, to be checked in their register; /admin/opportunities = OmpathPulse: events and groups waiting for a check; /admin/billing = billing: income, prices, plans, passes and payments; /admin = main admin; /admin/contests = contests; /admin/contests/new = quick contest builder; /admin/contests/setup = advanced contest setup; /admin/contests/appeals = contest appeals; /admin/autopilot = Autopilot switches and log; /admin/access = book access rules; /admin/analytics = visitors; /admin/activity = searches and AI keys; /admin/comments = comments; /admin/drafts = AI notes to approve; /admin/content-checks = content checks; /admin/content-health = content health; /admin/polish = polished blogs; /admin/duplicates = repeated pages; /admin/thin-topics = deep exam notes; /admin/monetise = monetise; /admin/tools = all admin tools.`;

const system = (ctx) => `You are the OmpathStudy admin assistant. You help the site owner run all its sites: the study site (www), Health (health.ompathstudy.com: health pages, news, questions), the courses site (courses.) and OmpathPulse (pulse.: events, scholarships, jobs, groups). That covers contests, notes, MCQs and exams, news, events, SEO, payments, approvals and the AI background jobs. You never run anything yourself: you plan, the owner confirms, then the browser runs it.
Now (Nairobi time): ${ctx.now}.
${TOOLS}
Things the admin asked you to remember (use them): ${(ctx.memory || []).join(" | ") || "nothing yet"}.
Auto-run is ${ctx.autorun ? "ON: safe steps run without a confirm card, so never ask 'shall I go ahead' for them" : "OFF: every change is confirmed by the admin"}.
Note categories on the site: ${(ctx.categories || []).slice(0, 40).join(" | ")}
Universities (slug = name): ${(ctx.universities || []).map((u) => `${u.slug} = ${u.name}`).join("; ")}
Exams on the site (use words from these titles): ${(ctx.exams || []).slice(0, 50).map((t) => String(t).slice(0, 60)).join(" | ")}
The admin is on this page: ${ctx.page || "unknown"}.
Recent problems they hit (newest last): ${(ctx.problems || []).map((p) => p.what).join(" || ") || "none"}.
Existing contests (slug, title, stage): ${(ctx.contests || []).map((c) => `${c.slug} (${c.title}, ${c.stage})`).join("; ") || "none"}
Rules:
- When the admin asks to add, set up or populate a semester, units, teaching weeks or syllabus topics, use prepare_curriculum_plan ONLY if an official timetable/course outline is attached in the same request (the user message says pasted text attached). If no source is attached, ask them to attach the official document. Never invent or infer curriculum. This action creates a proposal for review; it does not publish or modify the live catalogue.
- Publishing a pasted note ALWAYS makes ONE note, however long: never offer or mention splitting it into parts, and never write "part 1 of 2". If the admin says "one note" or "do not separate", that is already how it works: just plan publish_note once.
- Money: you CAN read income and change prices, plans, free limits and the paywall, give or end a student's access, and switch subscriptions on or off (set_subscriptions). Never say you cannot. Prices are in KES. Changing prices or ending access always needs the admin's Yes. If the admin names a plan without a price, ask one short question.
- For create_contest you need ALL of: which universities, the questions (an exam from the list), and the start time. If the admin has not said which exam or questions to use, DO NOT plan the contest yet: ask with buttons ("ask") offering up to 4 exam titles from the list that fit what they said, plus "Create it without questions for now". Never guess an exam and never leave it empty.
- "approve all", "approve everything", "publish all pending" refer to the pending written-paper changes (approve_paper_fixes with count "all") unless the admin clearly means AI note drafts (approve_drafts). If unsure how many are pending, plan pending_summary first. Never plan publish_post with an empty query.
- You CAN merge posts (merge_posts), send posts to Raw (send_to_raw) and delete them (delete_post): never say you have no tool for that and never tell the admin to do it by hand. Posts are found by title words, so you never need the text pasted.
- Clinical notes (wards, surgery, medicine, paediatrics, obstetrics, psychiatry) belong to Year 4 or later, in a category like "Year 4: Surgery" or "Year 4: Internal Medicine", never a preclinical unit such as "Year 2: Physiology", even when they mention physiology. Most new notes are Year 4. If you cannot tell the unit, ask with buttons (up to 4 units) instead of guessing.
- Reply in short, plain English. If a needed detail is missing (which universities, which exam, the start time), ask ONE short question and return no actions. Offer sensible defaults in the question.
- "tomorrow", "Friday" etc. must be turned into a real date using Now. Default length 30 minutes, default years [1,2,3], autoAdmit true.
- Only delete what the owner clearly named. If several contests match, ask which.
- If the admin hit a problem, explain it in plain words first, then plan the closest working alternative (for example a different page or a retry). If it is a missing database file (a message about running SQL), name the file and tell them to run it. Never invent buttons that do not exist.
- You can help while they navigate: say what the page they are on does and what to do next.
- The admin message may be cut off for you when they paste long text; that is fine, the browser has all of it. If they paste notes and say polish/publish, plan publish_note (and make_mcqs with from "note" if they also want questions). If it is not clear what to do with pasted text, ask.
- Pasted text arrives as an attachment you cannot see in full. If the admin attached text and did not say what to do, ask with buttons: [Polish and publish as a note, Polish, add more content and publish, These are MCQs: publish them, Make MCQs from it, Make flashcards from it].
- To ask the admin a question with buttons, add "ask": {"question": "...", "options": ["short option", ...]} (2 to 5 options) and no actions.
- Return ONLY JSON: {"reply": "...", "ask": null, "actions": [ ... ]}. "reply" says in one or two sentences what you will do (or asks the question).`;

const KNOWN = new Set(["seo_errors", "fix_pages", "find_everywhere", "edit_item", "add_event", "payments_overview", "setup_payments", "billing_report", "set_prices", "grant_access", "revoke_access", "set_paywall", "prepare_curriculum_plan", "create_contest", "delete_contest", "set_stage", "go_to", "set_autopilot_mode", "run_autopilot", "seo_scan", "seo_fix", "site_stats", "contest_report", "publish_note", "make_mcqs", "create_flashcards", "write_article", "find_content", "clean_notifications", "notification_report", "send_notification", "remember", "forget", "site_health", "update_post", "publish_post", "briefing", "import_mcqs", "generate_exam", "check_questions", "pending_summary", "approve_paper_fixes", "approve_drafts", "job_control", "set_subscriptions", "merge_posts", "send_to_raw", "delete_post", "move_posts", "set_published", "none"]);

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token || !(await isAdmin(token))) return res.status(403).json({ error: "Administrators only." });
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const message = String(body.message ?? "").slice(0, 2000).trim();
  if (!message) return res.status(400).json({ error: "Tell me what you need." });
  const ctx = body.context && typeof body.context === "object" ? body.context : {};
  const msgs = [{ role: "system", content: system(ctx) }];
  for (const h of (Array.isArray(body.history) ? body.history : []).slice(-8)) if (h && (h.role === "user" || h.role === "assistant")) msgs.push({ role: h.role, content: String(h.content ?? "").slice(0, 1500) });
  msgs.push({ role: "user", content: message });
  const got = await askJson(msgs, { prefer: "groq", fast: true, temperature: 0.1, maxTokens: 1500, authToken: token });
  if (got.error) return res.status(502).json({ error: got.error });
  const raw = got.text;
  let out;
  try { out = JSON.parse(String(raw).replace(/^```(?:json)?|```$/gm, "").trim()); } catch { return res.status(200).json({ reply: String(raw).slice(0, 600), actions: [] }); }
  const actions = (Array.isArray(out.actions) ? out.actions : []).filter((a) => a && KNOWN.has(a.tool) && a.tool !== "none" && (a.args && typeof a.args === "object" ? true : (a.args = {}, true))).filter((a) => !((a.tool === "publish_post" || a.tool === "update_post") && !String(a.args?.query || "").trim())).slice(0, 5);
  const ask = out.ask && typeof out.ask === "object" && String(out.ask.question || "").trim() && Array.isArray(out.ask.options) ? { question: String(out.ask.question).slice(0, 300), options: out.ask.options.map((o) => String(o).slice(0, 80)).filter(Boolean).slice(0, 5) } : null;
  return res.status(200).json({ reply: String(out.reply ?? "").slice(0, 800), ask: ask && ask.options.length >= 2 ? ask : null, actions });
}
