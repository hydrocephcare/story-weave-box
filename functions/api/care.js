// Ask a doctor. Readers are known by the note of functions/_lib/pass.js; doctors answer only after an administrator checked their registration. What people
// write about their health is read by themselves, by checked doctors and, only if they chose so, by everybody, and never with their name.
import { isNeonAdmin } from "../../api/_lib/neonAdmin.js";
import { nextDb } from "../_lib/nextData.js";
import { fromUs, whoIs } from "../_lib/pass.js";
import { askUrl, inWords, notesFor, readDoctor, readMore, readQuestion, readReply, safeAnswer } from "../../src/health/care.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const bad = (error, status = 400) => json({ error }, status);
const GATE = "https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const Q = "q.id, q.title, q.body, q.about, q.country, q.level, q.ai, q.open_to_all, q.status, q.created_at, (SELECT count(*)::int FROM public.care_answers a WHERE a.question_id = q.id) AS answers";
const doctorOf = async (db, me) => (me ? (await db.query("SELECT name, cadre, regulator, reg_no, country, workplace, about, status FROM public.care_doctors WHERE user_id = $1", [me]))[0] ?? null : null);
const answersOf = (db, id) => db.query("SELECT a.id, a.likely, a.body, a.next_step, a.soon, a.helped, a.created_at, d.name, d.cadre, d.regulator, d.country, d.workplace FROM public.care_answers a JOIN public.care_doctors d ON d.user_id = a.doctor_id WHERE a.question_id = $1 AND d.status = 'verified' ORDER BY a.helped DESC NULLS LAST, a.created_at", [id]);

/** The bell on the site, and an email when the site can send one. */
async function tell(db, env, user, title, message, url) {
  await db.query("INSERT INTO public.user_notifications (user_id, title, message, action_url) VALUES ($1,$2,$3,$4)", [user, title, message, url]).catch((e) => console.warn("[care] notice not saved", String(e).slice(0, 120)));
  const key = env?.RESEND_API_KEY; if (!key) return;
  const [row] = await db.query('SELECT u.email, u."emailVerified" AS ok, (SELECT email_enabled FROM public.notification_preferences p WHERE p.user_id = u.id) AS wants FROM neon_auth."user" u WHERE u.id = $1', [user]).catch(() => []);
  if (!row?.email || !row.ok || row.wants === false) return;
  await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: env.NOTIFICATION_FROM_EMAIL || "Ompath Study <notifications@ompathstudy.com>", to: [row.email], subject: title, text: `${message}\n\n${url}` }), signal: AbortSignal.timeout(10_000) }).catch(() => undefined);
}

export async function onRequestGet({ request, env }) {
  const p = new URL(request.url).searchParams, me = await whoIs(request, env), db = nextDb(env);
  try {
    if (p.get("admin")) {
      if (!(await isNeonAdmin(request.headers.get("authorization") || ""))) return bad("Administrators only.", 403);
      const [doctors, reported] = await Promise.all([db.query("SELECT * FROM public.care_doctors ORDER BY (status = 'pending') DESC, created_at DESC LIMIT 200"), db.query(`SELECT ${Q}, q.reports FROM public.care_questions q WHERE q.reports > 0 AND q.status <> 'hidden' ORDER BY q.reports DESC LIMIT 50`)]);
      return json({ doctors, reported });
    }
    const id = p.get("q");
    if (id) {
      if (!UUID.test(id)) return bad("This question does not exist.", 404);
      const [[q], doctor] = await Promise.all([db.query(`SELECT ${Q}, q.user_id FROM public.care_questions q WHERE q.id = $1`, [id]), doctorOf(db, me)]);
      const mine = Boolean(me) && q?.user_id === me;
      if (!q || q.status === "hidden" || !(mine || q.open_to_all || doctor?.status === "verified")) return bad(me ? "This question does not exist, or it is private." : "Sign in to open this question.", me ? 404 : 401);
      const { user_id: _owner, ...shown } = q; void _owner;
      return json({ question: { ...shown, mine }, answers: await answersOf(db, id), doctor: doctor?.status ?? "" });
    }
    const [open, mine, doctor, [counts]] = await Promise.all([
      db.query(`SELECT ${Q} FROM public.care_questions q WHERE q.open_to_all AND q.status IN ('open','answered') ORDER BY q.created_at DESC LIMIT 30`),
      me ? db.query(`SELECT ${Q} FROM public.care_questions q WHERE q.user_id = $1 AND q.status <> 'hidden' ORDER BY q.created_at DESC LIMIT 50`, [me]) : [],
      doctorOf(db, me), db.query("SELECT count(*)::int AS doctors FROM public.care_doctors WHERE status = 'verified'"),
    ]);
    const waiting = doctor?.status === "verified" ? await db.query(`SELECT ${Q} FROM public.care_questions q WHERE q.status IN ('open','answered') AND q.user_id <> $1 AND NOT EXISTS (SELECT 1 FROM public.care_answers a WHERE a.question_id = q.id AND a.doctor_id = $1) ORDER BY (q.country = $2) DESC, (q.status = 'open') DESC, q.level DESC, q.created_at LIMIT 60`, [me, doctor.country]) : [];
    return json({ in: Boolean(me), open, mine, doctor, waiting, doctors: counts.doctors });
  } catch (e) { console.error("[care]", String(e).slice(0, 200)); return bad("This page is resting. Please try again in a minute.", 503); }
}

async function think(env, q, ip) {
  const r = await fetch(GATE, { method: "POST", headers: { "Content-Type": "application/json", apikey: env?.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_HdlAHkp2wXjRCYqWLnPckw_dOUcjEVP", "x-ompath-guest-ip": ip }, body: JSON.stringify({ task: "public_case", text: inWords(q), facts: notesFor(q.body, q.about, q.country) }), signal: AbortSignal.timeout(50_000) });
  const a = await r.json().catch(() => ({}));
  return r.ok ? safeAnswer(a.made, q.level) : null;
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!fromUs(request)) return bad("Not allowed.", 403);
  let b; try { b = await request.json(); } catch { return bad("Not readable."); }
  const db = nextDb(env), later = (w) => (waitUntil ? waitUntil(w) : w);
  try {
    if (b.do === "check" || b.do === "hide") {
      if (!(await isNeonAdmin(request.headers.get("authorization") || "")) || !UUID.test(b.id ?? "")) return bad("Administrators only.", 403);
      if (b.do === "hide") { await db.query("UPDATE public.care_questions SET status = $2, reports = 0, updated_at = now() WHERE id = $1", [b.id, b.keep ? "open" : "hidden"]); return json({ ok: true }); }
      if (!["verified", "rejected"].includes(b.status)) return bad("Choose verified or rejected.");
      const [d] = await db.query("UPDATE public.care_doctors SET status = $2, checked_at = now() WHERE user_id = $1 RETURNING name", [b.id, b.status]);
      if (d && b.status === "verified") later(tell(db, env, b.id, "You can now answer questions", "Your registration was checked. People are waiting for an answer.", askUrl("").replace(/\?.*/, "?doctor=1")));
      return json({ ok: Boolean(d) });
    }
    const me = await whoIs(request, env); if (!me) return bad("Sign in first.", 401);
    const ip = (request.headers.get("x-ompath-site") && request.headers.get("x-ompath-visitor")) || request.headers.get("cf-connecting-ip") || me;
    if (b.do === "ask") {
      const q = readQuestion(b); if (q.error) return bad(q.error);
      const [{ n }] = await db.query("SELECT count(*)::int AS n FROM public.care_questions WHERE user_id = $1 AND created_at > now() - interval '1 day'", [me]);
      if (n >= 5) return bad("You asked five questions today. Add to one of them, or come back tomorrow.", 429);
      const [made] = await db.query("INSERT INTO public.care_questions (user_id, title, body, about, country, level, open_to_all) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id", [me, q.title, q.body, JSON.stringify(q.about), q.country, q.level, q.all]);
      return json({ id: made.id, level: q.level });
    }
    if (b.do === "join") {
      const d = readDoctor(b); if (d.error) return bad(d.error);
      await db.query("INSERT INTO public.care_doctors (user_id, name, cadre, regulator, reg_no, country, workplace, about) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (user_id) DO UPDATE SET name = $2, cadre = $3, regulator = $4, reg_no = $5, country = $6, workplace = $7, about = $8, status = 'pending', checked_at = NULL", [me, d.name, d.cadre, d.regulator, d.reg_no, d.country, d.workplace, d.about]);
      return json({ ok: true });
    }
    if (!UUID.test(b.id ?? "")) return bad("This question does not exist.", 404);
    if (b.do === "think") {
      const [q] = await db.query("SELECT body, about, country, level, ai FROM public.care_questions WHERE id = $1 AND user_id = $2", [b.id, me]);
      if (!q) return bad("This question does not exist.", 404); if (q.ai) return json({ ai: q.ai });
      const ai = await think(env, q, ip).catch(() => null); if (!ai) return bad("The quick answer is busy. Doctors still see your question.", 503);
      await db.query("UPDATE public.care_questions SET ai = $2, level = greatest(level, $3) WHERE id = $1", [b.id, JSON.stringify(ai), ai.soon]);
      return json({ ai });
    }
    if (b.do === "answer") {
      const doctor = await doctorOf(db, me); if (doctor?.status !== "verified") return bad("Only checked health professionals can answer.", 403);
      const a = readReply(b); if (a.error) return bad(a.error);
      const [q] = await db.query("SELECT user_id, title FROM public.care_questions WHERE id = $1 AND status IN ('open','answered')", [b.id]); if (!q) return bad("This question is closed.", 404);
      await db.query("INSERT INTO public.care_answers (question_id, doctor_id, likely, body, next_step, soon) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (question_id, doctor_id) DO UPDATE SET likely = $3, body = $4, next_step = $5, soon = $6", [b.id, me, a.likely, a.body, a.next, a.soon]);
      await db.query("UPDATE public.care_questions SET status = 'answered', updated_at = now() WHERE id = $1", [b.id]);
      later(tell(db, env, q.user_id, "Your health question has an answer", `${doctor.name}, ${doctor.cadre.toLowerCase()}, answered you.`, askUrl(b.id)));
      return json({ ok: true });
    }
    if (b.do === "helped") { if (!UUID.test(b.answer ?? "")) return bad("No such answer.", 404); await db.query("UPDATE public.care_answers a SET helped = $3 FROM public.care_questions q WHERE a.id = $1 AND a.question_id = q.id AND q.user_id = $2 AND q.id = $4", [b.answer, me, Boolean(b.yes), b.id]); return json({ ok: true }); }
    if (b.do === "add") {
      const more = readMore(b.text); if (more.error) return bad(more.error);
      const [q] = await db.query("UPDATE public.care_questions SET body = left(body || E'\\n\\nAdded later: ' || $3, 6000), level = greatest(level, $4), status = 'open', updated_at = now() WHERE id = $1 AND user_id = $2 AND status <> 'hidden' RETURNING id", [b.id, me, more.body, more.level]); return q ? json({ ok: true }) : bad("This question does not exist.", 404);
    }
    if (b.do === "remove") { await db.query("DELETE FROM public.care_questions WHERE id = $1 AND user_id = $2", [b.id, me]); return json({ ok: true }); }
    if (b.do === "report") { await db.query("UPDATE public.care_questions SET reports = reports + 1 WHERE id = $1 AND open_to_all", [b.id]); return json({ ok: true }); }
    return bad("Not known.");
  } catch (e) { console.error("[care]", String(e).slice(0, 200)); return bad("It could not be saved. Please try again in a minute.", 503); }
}
