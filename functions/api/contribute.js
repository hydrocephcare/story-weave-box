import { cleanMcqs } from "../../api/_lib/paperQuality.js";
import { neon } from "@neondatabase/serverless";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { tidyPaper } from "../../api/_lib/paperTidy.js";
import { guessUnit, assessContribution, sketchOf, similarity, textHash, slugify } from "../../api/_lib/paperIngest.js";
import { courseBySlug, guessCourse, isCourse } from "../../src/lib/courses.js";
import { estimateFigures } from "../../api/_lib/paperFigures.js";

// Contributed past papers. The browser reads the text out of the PDF or Word file and sends only that text, so the
// original file never reaches the server and nothing has to be deleted afterwards.

const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra },
});

let ready = null;
function database() {
  const url = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
  if (!url) throw new Error("Database is not configured.");
  return neon(url);
}

async function ensureTable(sql) {
  ready ||= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS public.contributed_papers (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      slug text UNIQUE NOT NULL,
      title text NOT NULL,
      unit text NOT NULL DEFAULT 'General',
      year smallint,
      university text,
      assessment text NOT NULL DEFAULT 'Past paper',
      exam_year text NOT NULL DEFAULT '',
      kind text NOT NULL DEFAULT 'written',
      question_count integer NOT NULL DEFAULT 0,
      content text NOT NULL,
      text_hash text UNIQUE NOT NULL,
      sketch jsonb NOT NULL DEFAULT '[]'::jsonb,
      status text NOT NULL DEFAULT 'published',
      submitter_hash text,
      created_at timestamptz NOT NULL DEFAULT now()
    )`;
    await sql`ALTER TABLE public.contributed_papers ADD COLUMN IF NOT EXISTS course text NOT NULL DEFAULT 'medicine', ADD COLUMN IF NOT EXISTS tidy_tries integer NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS page_token text, ADD COLUMN IF NOT EXISTS tidy_started_at timestamptz, ADD COLUMN IF NOT EXISTS unlock_used boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS page_count integer NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS tidy jsonb, ADD COLUMN IF NOT EXISTS mcq_set_id uuid, ADD COLUMN IF NOT EXISTS mcq_path text, ADD COLUMN IF NOT EXISTS restore_token text, ADD COLUMN IF NOT EXISTS user_id uuid`;
    await sql`CREATE TABLE IF NOT EXISTS public.contributed_pages (slug text NOT NULL, n integer NOT NULL, image_b64 text NOT NULL, PRIMARY KEY (slug, n))`;
    await sql`ALTER TABLE public.contributed_pages ADD COLUMN IF NOT EXISTS url text`;
    await sql`CREATE TABLE IF NOT EXISTS public.contributed_unlocks (ip_hash text NOT NULL, code text NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`;
    await sql`CREATE INDEX IF NOT EXISTS contributed_papers_listing ON public.contributed_papers (status, year, unit)`;
  })().catch((error) => { ready = null; throw error; });
  return ready;
}

async function digest(value) {
  const bytes = new TextEncoder().encode(String(value || "unknown"));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash)).slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function onRequest({ request }) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204 });
  const url = new URL(request.url);
  let sql;
  try { sql = database(); await ensureTable(sql); } catch (error) { console.error("[contribute] setup failed:", String(error?.message || error).slice(0, 300)); return json({ error: "The library is unavailable right now. Please try again shortly.", reason: /not configured/i.test(String(error?.message)) ? "database-not-configured" : String(error?.message || "setup-failed").replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted]").slice(0, 160) }, 503); }

  if (request.method === "GET" && url.searchParams.get("page")) {
    try {
      const rows = await sql`SELECT image_b64,url FROM public.contributed_pages WHERE slug = ${url.searchParams.get("page")} AND n = ${Number(url.searchParams.get("n")) || 1} LIMIT 1`;
      if (!rows[0]) return new Response("Not found", { status: 404 });
      if (rows[0].url) return new Response(null, { status: 302, headers: { Location: rows[0].url, "Cache-Control": "public, max-age=86400" } });
      const bytes = Uint8Array.from(atob(rows[0].image_b64), (c) => c.charCodeAt(0));
      return new Response(bytes, { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" } });
    } catch { return new Response("Unavailable", { status: 503 }); }
  }

  if (request.method === "GET" && url.searchParams.get("forSet")) {
    try {
      const id = String(url.searchParams.get("forSet"));
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ figures: [] }, 200);
      const rows = await sql`SELECT slug,page_count,content,tidy FROM public.contributed_papers WHERE mcq_set_id = ${id} AND status = 'published' LIMIT 1`;
      const r = rows[0];
      const cache = { "Cache-Control": "public, max-age=300, s-maxage=3600" };
      if (!r) return json({ figures: [] }, 200, cache);
      const essayPath = typeof r.tidy?.essayPath === "string" && r.tidy.essayPath.startsWith("/essays/") ? r.tidy.essayPath : null;
      const written = Array.isArray(r.tidy?.written) ? r.tidy.written.length : 0;
      const have = new Set((await sql`SELECT n FROM public.contributed_pages WHERE slug = ${r.slug}`).map((x) => Number(x.n)));
      // a figure is only offered where its page picture was kept
      const figures = r.page_count ? estimateFigures(r.content, r.tidy?.mcqs, r.page_count).filter((f) => have.has(f.page)) : [];
      return json({ slug: r.slug, pages: r.page_count || 0, have: [...have].sort((a, b) => a - b), essayPath, written, figures }, 200, cache);
    } catch { return json({ figures: [] }, 200); }
  }

  if (request.method === "GET") {
    try {
      const slug = url.searchParams.get("slug");
      if (slug) {
        const rows = await sql`SELECT slug,title,course,unit,year,university,assessment,exam_year,kind,question_count,created_at,content,tidy,mcq_path,page_count FROM public.contributed_papers WHERE slug = ${slug} AND status = 'published' LIMIT 1`;
        if (!rows[0]) return json({ error: "Paper not found." }, 404);
        const pages = (await sql`SELECT n,url FROM public.contributed_pages WHERE slug = ${slug} ORDER BY n`).map((x) => ({ n: Number(x.n), src: x.url || `/api/contribute?page=${encodeURIComponent(slug)}&n=${x.n}` }));
        return json({ paper: { ...rows[0], pages } }, 200, { "Cache-Control": "public, max-age=30" });
      }
      const year = Number(url.searchParams.get("year")) || null;
      const course = String(url.searchParams.get("course") || "");
      const rows = isCourse(course)
        ? await sql`SELECT slug,title,course,unit,year,university,assessment,exam_year,kind,question_count,created_at,mcq_path FROM public.contributed_papers WHERE status = 'published' AND course = ${course} ORDER BY created_at DESC LIMIT 400`
        : year
        ? await sql`SELECT slug,title,course,unit,year,university,assessment,exam_year,kind,question_count,created_at,mcq_path FROM public.contributed_papers WHERE status = 'published' AND course = 'medicine' AND year = ${year} ORDER BY created_at DESC LIMIT 400`
        : await sql`SELECT slug,title,course,unit,year,university,assessment,exam_year,kind,question_count,created_at,mcq_path FROM public.contributed_papers WHERE status = 'published' AND course = 'medicine' ORDER BY created_at DESC LIMIT 400`;
      return json({ papers: rows }, 200, { "Cache-Control": "public, max-age=30, s-maxage=120, stale-while-revalidate=600" });
    } catch { return json({ error: "Could not load papers." }, 503); }
  }

  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 600_000) return json({ error: "That paper is too large. Please upload one paper at a time." }, 413);
    body = JSON.parse(raw);
  } catch { return json({ error: "Please send the paper text as JSON." }, 400); }

  if (body?.action === "tidy") return tidyAction(sql, body, request);
  if (body?.action === "finish") return finishAction(sql, request);
  if (body?.action === "page") return pageAction(sql, body, request);
  if (body?.action === "refile") return refileAction(sql, body);
  if (body?.action === "unlock") return unlockAction(sql, body, request);
  if (body?.action === "retidy") return tidyAction(sql, body, request, true);

  const user = await signedIn(request);
  if (!user && body?.dryRun !== true) return json({ status: "sign-in", error: SIGN_IN }, 401);
  const decision = assessContribution({ text: body?.text, fileName: String(body?.fileName || "").slice(0, 160) });
  if (!decision.ok) return json({ status: "declined", error: decision.reason }, 422);
  const chosen = String(body?.university || "").trim().slice(0, 80);
  if (chosen) decision.university = chosen;
  const course = isCourse(body?.course) ? body.course : guessCourse(decision.content, String(body?.fileName || ""));

  const who = await digest(request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "");
  try {
    const recent = await sql`SELECT count(*)::int AS n FROM public.contributed_papers WHERE submitter_hash = ${who} AND created_at > now() - interval '1 hour'`;
    if ((recent[0]?.n || 0) >= 60) return json({ status: "slow-down", error: "You have added a lot of papers in the last hour. Please try again later." }, 429);

    const hash = textHash(decision.content);
    const sketch = sketchOf(decision.content);
    const same = await sql`SELECT slug,title FROM public.contributed_papers WHERE text_hash = ${hash} LIMIT 1`;
    if (same[0]) return json({ status: "duplicate", error: "This paper is already on the site.", existing: { slug: same[0].slug, title: same[0].title }, restoreToken: await restoreToken(sql, same[0].slug) }, 409);
    const others = await sql`SELECT slug,title,sketch FROM public.contributed_papers ORDER BY created_at DESC LIMIT 3000`;
    const near = others.find((row) => similarity(sketch, Array.isArray(row.sketch) ? row.sketch : []) >= 0.55);
    if (near) return json({ status: "duplicate", error: "A paper with almost the same questions is already on the site.", existing: { slug: near.slug, title: near.title }, restoreToken: similarity(sketch, near.sketch) >= 0.85 ? await restoreToken(sql, near.slug) : undefined }, 409);

    const slug = `${slugify(decision.title)}-${hash.slice(0, 6)}`;
    if (body?.dryRun === true) {
      // checks every query without saving anything: EXPLAIN plans the insert but never runs it
      await sql`EXPLAIN INSERT INTO public.contributed_papers (slug,title,unit,year,university,assessment,exam_year,kind,question_count,content,text_hash,sketch,status,submitter_hash)
        VALUES (${slug},${decision.title},${decision.unit},${decision.year},${decision.university},${decision.assessment},${decision.examYear},${decision.kind},${decision.questions},${decision.content},${hash},${JSON.stringify(sketch)}::jsonb,'published',${who})`;
      return json({ status: "dry-run-ok", slug, filedAs: { unit: decision.unit, year: decision.year, assessment: decision.assessment, examYear: decision.examYear, university: decision.university, kind: decision.kind, questions: decision.questions } });
    }
    const pageToken = crypto.randomUUID();
    await sql`INSERT INTO public.contributed_papers (slug,title,unit,year,university,assessment,exam_year,kind,question_count,content,text_hash,sketch,status,submitter_hash,page_token,user_id,course)
      VALUES (${slug},${decision.title},${decision.unit},${decision.year},${decision.university},${decision.assessment},${decision.examYear},${decision.kind},${decision.questions},${decision.content},${hash},${JSON.stringify(sketch)}::jsonb,'published',${who},${pageToken},${user},${course})`;
    return json({
      status: "published", slug, pageToken, title: decision.title, filedAs: { course, unit: decision.unit, year: decision.year, assessment: decision.assessment, examYear: decision.examYear, university: decision.university, kind: decision.kind, questions: decision.questions },
    }, 201);
  } catch (error) {
    if (/duplicate key|unique/i.test(String(error?.message))) return json({ status: "duplicate", error: "This paper is already on the site." }, 409);
    return json({ error: "Could not save the paper. Please try again." }, 503);
  }
}

/** Finishes one waiting paper, oldest first. The news desk calls this all day, so a paper gets its questions even when nobody has it open. */
async function finishAction(sql, request) {
  const waiting = await sql`SELECT slug FROM public.contributed_papers WHERE status = 'published' AND tidy IS NULL AND mcq_path IS NULL AND (tidy_started_at IS NULL OR tidy_started_at < now() - interval '3 minutes') ORDER BY created_at ASC LIMIT 50`;
  if (!waiting.length) return json({ status: "done", left: 0 });
  const answer = await tidyAction(sql, { slug: waiting[0].slug }, request);
  return json({ status: answer.ok ? "finished" : "busy", left: waiting.length - (answer.status === 200 ? 1 : 0) });
}

const TIDY_VERSION = 3;
const UNIT_FALLBACK = /^(general|unclassified)?$/i;
const cleanText = (value) => String(value || "").replace(/https?:\/\/\S+/gi, "").replace(/\s+/g, " ").trim();

/** Rebuilds a stored paper as a clean, published MCQ set (plus tidied written questions). Safe to call twice. */
async function tidyAction(sql, body, request, again = false) {
  const slug = String(body?.slug || "").slice(0, 120);
  const rows = await sql`SELECT * FROM public.contributed_papers WHERE slug = ${slug} AND status = 'published' LIMIT 1`;
  const paper = rows[0];
  if (!paper) return json({ error: "Paper not found." }, 404);
  // one run at a time per paper: a second visitor just waits for the first to finish
  const claimed = await sql`UPDATE public.contributed_papers SET tidy_started_at = now() WHERE slug = ${slug} AND (tidy_started_at IS NULL OR tidy_started_at < now() - interval '3 minutes') RETURNING slug`;
  const alreadyDone = !!paper.mcq_path || !!paper.tidy;
  if (!claimed.length && !alreadyDone) return json({ status: "working" }, 202);
  const rebuild = again && paper.tidy && (paper.tidy.v || 1) < TIDY_VERSION;
  if (paper.mcq_path && !rebuild) return json({ status: "tidied", path: paper.mcq_path, tidy: paper.tidy });
  // Details the first read could not work out may be filled in once, never overwritten.
  const unit = UNIT_FALLBACK.test(paper.unit || "") && body?.unit ? String(body.unit).slice(0, 80) : paper.unit;
  const university = !paper.university && body?.university ? String(body.university).slice(0, 80) : paper.university;
  const year = (/\bmku\b|mount kenya/i.test(university || "") && MKU_UNIT_YEAR[unit]) || paper.year || Number(body?.year) || null;
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "contribute";
  const tidy = await tidyPaper({ content: paper.content, unit, exam: paper.title, university }, ip);
  tidy.mcqs = cleanMcqs(tidy.mcqs);
  if (tidy.mcqs.length < 3 && tidy.written.length < 3) {
    // a first try can fail because the AI was busy; after a second try the paper is shown as plain text instead of staying on "Preparing"
    const tries = Number(paper.tidy_tries || 0) + 1;
    if (tries >= 2) { await sql`UPDATE public.contributed_papers SET tidy = ${JSON.stringify({ v: TIDY_VERSION, mcqs: [], written: [], repaired: 0, essayPath: null, empty: true })}::jsonb WHERE slug = ${slug}`; return json({ status: "empty", tidy: { mcqs: [], written: [] } }); }
    await sql`UPDATE public.contributed_papers SET tidy_started_at = NULL, tidy_tries = ${tries} WHERE slug = ${slug}`;
    return json({ status: "busy", error: "We are still working on this paper. Please come back in a few minutes." }, 503);
  }
  const shortUni = (university || "").match(/\(([^)]+)\)/)?.[1] || university || "";
  const label = [shortUni, unit && !UNIT_FALLBACK.test(unit) ? unit : "", paper.assessment || "Past paper", paper.exam_year || ""].filter(Boolean).join(" ");
  // the years of the library are those of medicine, so a paper of another course is filed under its own name
  const course = courseBySlug(paper.course) ?? courseBySlug("medicine");
  const category = course.slug !== "medicine" ? `${course.name}: ${unit}` : year ? `Year ${year}: ${unit}` : unit;
  const setSlug = `${slugify(label)}-${slug.slice(-6)}`;
  const essaySlug = `${slugify(label)}-written-${slug.slice(-6)}`;
  const questions = tidy.mcqs.map((q) => ({ question: cleanText(q.q), options: q.options.map(cleanText), correct_answer: q.correct, explanation: cleanText(q.explanation) }));
  const writtenItems = tidy.written.map((q) => ({ question: cleanText(q.q), answer: String(q.explanation || "").replace(/\s+/g, " ").trim(), marks: q.marks || null }));
  const shortQ = writtenItems.filter((q) => !q.marks || q.marks < 10), longQ = writtenItems.filter((q) => q.marks && q.marks >= 10);
  const out = { v: TIDY_VERSION, mcqs: tidy.mcqs, written: tidy.written, essayPath: writtenItems.length ? `/essays/${essaySlug}` : null, repaired: [...tidy.mcqs, ...tidy.written].filter((q) => q.repaired).length };
  let path = paper.mcq_path || null, setId = paper.mcq_set_id || null;
  if (tidy.mcqs.length >= 3) {
    if (!setId) {
      const same = await sql`SELECT id FROM public.mcq_sets WHERE slug = ${setSlug} AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1`;
      if (same[0]) { setId = same[0].id; path = `/mcqs/${setSlug}`; }
    }
    if (setId) {
      await sql`UPDATE public.mcq_sets SET questions = ${JSON.stringify(questions)}::jsonb, title = ${`${label} · ${tidy.mcqs.length} MCQs`}, category = ${category}, updated_at = now() WHERE id = ${setId}`;
    } else {
      const created = await sql`INSERT INTO public.mcq_sets (title,slug,category,questions,published,source_type,university,exam_year,exam_type,publication_destinations,content_type,meta_description,original_notes,updated_at)
        VALUES (${`${label} · ${tidy.mcqs.length} MCQs`},${setSlug},${category},${JSON.stringify(questions)}::jsonb,true,'contributed_paper',${university || null},${paper.exam_year || null},${paper.assessment || "Past paper"},'["mcq_library","past_papers"]'::jsonb,'MCQ Bank',${`${tidy.mcqs.length} questions from a ${shortUni || "university"} ${unit} ${paper.assessment || "paper"}, tidied for practice with answers and explanations.`},'',now())
        ON CONFLICT DO NOTHING RETURNING id`.catch(() => []);
      setId = created[0]?.id || null;
      path = setId ? `/mcqs/${setSlug}` : null;
    }
  }
  if (writtenItems.length) {
    const updated = await sql`UPDATE public.essays SET short_answer_questions = ${JSON.stringify(shortQ)}::jsonb, long_answer_questions = ${JSON.stringify(longQ)}::jsonb, updated_at = now() WHERE slug = ${essaySlug} RETURNING id`.catch(() => []);
    if (!updated.length) await sql`INSERT INTO public.essays (title,slug,category,short_answer_questions,long_answer_questions,published,updated_at) VALUES (${`${label} · written questions`},${essaySlug},${category},${JSON.stringify(shortQ)}::jsonb,${JSON.stringify(longQ)}::jsonb,true,now()) ON CONFLICT DO NOTHING`.catch(() => []);
  }
  await sql`UPDATE public.contributed_papers SET tidy = ${JSON.stringify(out)}::jsonb, mcq_set_id = ${setId}, mcq_path = ${path}, unit = ${unit}, university = ${university}, year = ${year}, kind = ${tidy.mcqs.length ? "mcq" : paper.kind}, question_count = ${tidy.mcqs.length + tidy.written.length} WHERE slug = ${slug}`;
  return json({ status: rebuild ? "retidied" : "tidied", path, tidy: out });
}

// Readers see the paper as it was uploaded, so its page pictures are kept for good, in the picture store and not in the database.
const PAGE_STORE = "https://ompath-paper-pages.hydrocephcare.workers.dev";
const JWKS_URL = "https://ep-dry-haze-benks3ew.neonauth.c-9.us-east-2.aws.neon.tech/neondb/auth/.well-known/jwks.json";
let jwks = null;

/** The signed-in account that sent the request, or null. Adding papers needs one; reading them does not. */
async function signedIn(request) {
  const token = String(request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  try {
    jwks ||= createRemoteJWKSet(new URL(process.env.NEON_AUTH_JWKS_URL || JWKS_URL));
    const { payload } = await jwtVerify(token, jwks);
    return /^[0-9a-f-]{36}$/i.test(String(payload.sub)) ? String(payload.sub) : null;
  } catch { return null; }
}
const SIGN_IN = "Please sign in to add papers.";

/** Stores one small watermarked page picture. Only the browser that added the paper holds the token. */
async function pageAction(sql, body, request) {
  if (!(await signedIn(request))) return json({ error: SIGN_IN }, 401);
  const slug = String(body?.slug || "").slice(0, 120);
  const n = Math.floor(Number(body?.n));
  const image = String(body?.image || "").replace(/^data:image\/(?:webp|jpeg);base64,/, "");
  const total = Math.min(200, Math.max(n || 1, Math.floor(Number(body?.total)) || n || 1));
  // WebP starts with RIFF ("UklGR") and JPEG with "/9j/": anything else is not a picture of a page
  if (!(n >= 1 && n <= 60) || image.length < 200 || image.length > 260_000 || !/^(?:UklGR|\/9j\/)[A-Za-z0-9+/]+={0,2}$/.test(image)) return json({ error: "Bad page." }, 400);
  const rows = await sql`SELECT page_token, restore_token FROM public.contributed_papers WHERE slug = ${slug} LIMIT 1`;
  const token = String(body?.token || "");
  const owner = !!token && rows[0]?.page_token === token;
  if (!owner && !(token && rows[0]?.restore_token === token)) return json({ error: "Not allowed." }, 403);
  const stored = await fetch(PAGE_STORE, { method: "POST", headers: { Authorization: request.headers.get("authorization") || "", "Content-Type": "application/octet-stream" }, body: Uint8Array.from(atob(image), (c) => c.charCodeAt(0)) }).catch(() => null);
  const url = stored?.ok ? (await stored.json().catch(() => ({}))).url : "";
  if (!url) { console.error("[contribute] page picture not stored:", stored?.status || "no answer"); return json({ error: "The picture could not be saved. Please try again." }, 503); }
  if (owner) await sql`INSERT INTO public.contributed_pages (slug,n,image_b64,url) VALUES (${slug},${n},'',${url}) ON CONFLICT (slug,n) DO UPDATE SET image_b64 = '', url = EXCLUDED.url`;
  // someone who adds the same paper again may fill in missing pages, never replace the ones that are there
  else await sql`INSERT INTO public.contributed_pages (slug,n,image_b64,url) VALUES (${slug},${n},'',${url}) ON CONFLICT (slug,n) DO NOTHING`;
  await sql`UPDATE public.contributed_papers SET page_count = GREATEST(page_count, ${total}) WHERE slug = ${slug}`;
  return json({ ok: true });
}

/** The same paper added again: when its pages were not kept, a one-purpose token lets this browser fill them in. */
async function restoreToken(sql, slug) {
  const rows = await sql`SELECT p.page_count, p.restore_token, (SELECT count(*)::int FROM public.contributed_pages g WHERE g.slug = p.slug) AS have FROM public.contributed_papers p WHERE p.slug = ${slug} AND p.status = 'published' LIMIT 1`;
  const r = rows[0];
  if (!r || (r.have > 0 && r.have >= Math.min(60, r.page_count || 0))) return undefined;
  if (r.restore_token) return r.restore_token;
  const token = crypto.randomUUID();
  await sql`UPDATE public.contributed_papers SET restore_token = ${token} WHERE slug = ${slug}`;
  return token;
}

// At MKU these units are always taught in Year 4, so a wrong guess from the paper header is corrected from the unit.
const MKU_UNIT_YEAR = { "Paediatrics and Child Health": 4, "General Surgery": 4, "Obstetrics and Gynaecology": 4 };
async function refileAction(sql, body) {
  const slug = String(body?.slug || "").slice(0, 120);
  const rows = await sql`SELECT course,unit,year,university,mcq_set_id,content,title,assessment,exam_year FROM public.contributed_papers WHERE slug = ${slug} LIMIT 1`;
  const paper = rows[0];
  if (!paper) return json({ error: "Paper not found." }, 404);
  // read the unit again with the current rules, then place MKU units in their teaching year
  if (paper.mcq_set_id) await sql`UPDATE public.mcq_sets SET deleted_at = now(), published = false WHERE slug = (SELECT slug FROM public.mcq_sets WHERE id = ${paper.mcq_set_id}) AND id <> ${paper.mcq_set_id} AND source_type = 'contributed_paper' AND deleted_at IS NULL`.catch(() => undefined);
  const guessed = guessUnit(paper.content, paper.title);
  const unit = guessed !== "General" && guessed !== paper.unit ? guessed : paper.unit;
  const year = (/\bmku\b|mount kenya/i.test(paper.university || "") && MKU_UNIT_YEAR[unit]) || paper.year;
  if (unit === paper.unit && year === paper.year) return json({ status: "unchanged", unit, year });
  await sql`UPDATE public.contributed_papers SET unit = ${unit}, year = ${year} WHERE slug = ${slug}`;
  if (paper.mcq_set_id) {
    const shortUni = (paper.university || "").match(/\(([^)]+)\)/)?.[1] || paper.university || "";
    const label = [shortUni, unit, paper.assessment || "Past paper", paper.exam_year || ""].filter(Boolean).join(" ");
    await sql`UPDATE public.mcq_sets SET category = ${paper.course && paper.course !== "medicine" ? `${courseBySlug(paper.course)?.name ?? "Other courses"}: ${unit}` : year ? "Year " + year + ": " + unit : unit}, title = regexp_replace(title, '^.* · ', ${label + " · "}), updated_at = now() WHERE id = ${paper.mcq_set_id}`;
  }
  return json({ status: "refiled", unit, year });
}

const UNLOCK_NEEDED = 3, UNLOCK_DAYS = 14, MIN_QUESTIONS = 8;
const codeChars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Counts the papers this browser added that really count (read, tidied, enough questions, not used before) and, with three, issues a free pass. */
async function unlockAction(sql, body, request) {
  const items = Array.isArray(body?.items) ? body.items.slice(0, 40) : [];
  const good = [];
  let processing = 0;
  for (const it of items) {
    const slug = String(it?.slug || "").slice(0, 120);
    const rows = await sql`SELECT slug,page_token,tidy,unlock_used,question_count,created_at FROM public.contributed_papers WHERE slug = ${slug} LIMIT 1`;
    const r = rows[0];
    if (!r || !r.page_token || r.page_token !== it?.token || r.unlock_used || new Date(r.created_at).getTime() < Date.now() - 30 * 86400000) continue;
    if (!r.tidy) { processing += 1; continue; }
    if ((r.tidy.mcqs?.length || 0) + (r.tidy.written?.length || 0) >= MIN_QUESTIONS) good.push(r.slug);
  }
  if (!body?.claim) return json({ counted: Math.min(good.length, UNLOCK_NEEDED), have: good.length, needed: UNLOCK_NEEDED, processing });
  if (good.length < UNLOCK_NEEDED) return json({ error: `Three accepted papers are needed. ${good.length} so far.`, have: good.length, needed: UNLOCK_NEEDED }, 403);
  const who = await digest(request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "");
  const prior = await sql`SELECT count(*)::int AS n FROM public.contributed_unlocks WHERE ip_hash = ${who} AND created_at > now() - interval '14 days'`;
  if ((prior[0]?.n || 0) >= 1) return json({ error: "A free pass was already issued from this connection in the last two weeks." }, 429);
  const code = "OM-" + Array.from(crypto.getRandomValues(new Uint8Array(8))).map((b) => codeChars[b % codeChars.length]).join("");
  const expires = new Date(Date.now() + UNLOCK_DAYS * 86400000).toISOString();
  await sql`INSERT INTO public.access_grants (code,plan,scope,expires_at,amount,allow_download,redeem_count,currency) VALUES (${code},'upload','all',${expires},0,false,0,'KES')`;
  for (const slug of good.slice(0, UNLOCK_NEEDED)) await sql`UPDATE public.contributed_papers SET unlock_used = true WHERE slug = ${slug}`;
  await sql`INSERT INTO public.contributed_unlocks (ip_hash,code) VALUES (${who},${code})`;
  return json({ status: "unlocked", code, expires_at: expires, days: UNLOCK_DAYS });
}
