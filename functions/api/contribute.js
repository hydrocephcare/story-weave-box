import { neon } from "@neondatabase/serverless";
import { assessContribution, sketchOf, similarity, textHash, slugify } from "../../api/_lib/paperIngest.js";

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

  if (request.method === "GET") {
    try {
      const slug = url.searchParams.get("slug");
      if (slug) {
        const rows = await sql`SELECT slug,title,unit,year,university,assessment,exam_year,kind,question_count,created_at,content FROM public.contributed_papers WHERE slug = ${slug} AND status = 'published' LIMIT 1`;
        if (!rows[0]) return json({ error: "Paper not found." }, 404);
        return json({ paper: rows[0] }, 200, { "Cache-Control": "public, max-age=60, s-maxage=300" });
      }
      const year = Number(url.searchParams.get("year")) || null;
      const rows = year
        ? await sql`SELECT slug,title,unit,year,university,assessment,exam_year,kind,question_count,created_at FROM public.contributed_papers WHERE status = 'published' AND year = ${year} ORDER BY created_at DESC LIMIT 400`
        : await sql`SELECT slug,title,unit,year,university,assessment,exam_year,kind,question_count,created_at FROM public.contributed_papers WHERE status = 'published' ORDER BY created_at DESC LIMIT 400`;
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

  const decision = assessContribution({ text: body?.text, fileName: String(body?.fileName || "").slice(0, 160) });
  if (!decision.ok) return json({ status: "declined", error: decision.reason }, 422);

  const who = await digest(request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "");
  try {
    const recent = await sql`SELECT count(*)::int AS n FROM public.contributed_papers WHERE submitter_hash = ${who} AND created_at > now() - interval '1 hour'`;
    if ((recent[0]?.n || 0) >= 12) return json({ status: "slow-down", error: "You have added a lot of papers in the last hour. Please try again later." }, 429);

    const hash = textHash(decision.content);
    const sketch = sketchOf(decision.content);
    const same = await sql`SELECT slug,title FROM public.contributed_papers WHERE text_hash = ${hash} LIMIT 1`;
    if (same[0]) return json({ status: "duplicate", error: "This paper is already on the site.", existing: { slug: same[0].slug, title: same[0].title } }, 409);
    const others = await sql`SELECT slug,title,sketch FROM public.contributed_papers ORDER BY created_at DESC LIMIT 3000`;
    const near = others.find((row) => similarity(sketch, Array.isArray(row.sketch) ? row.sketch : []) >= 0.55);
    if (near) return json({ status: "duplicate", error: "A paper with almost the same questions is already on the site.", existing: { slug: near.slug, title: near.title } }, 409);

    const slug = `${slugify(decision.title)}-${hash.slice(0, 6)}`;
    if (body?.dryRun === true) {
      // checks every query without saving anything: EXPLAIN plans the insert but never runs it
      await sql`EXPLAIN INSERT INTO public.contributed_papers (slug,title,unit,year,university,assessment,exam_year,kind,question_count,content,text_hash,sketch,status,submitter_hash)
        VALUES (${slug},${decision.title},${decision.unit},${decision.year},${decision.university},${decision.assessment},${decision.examYear},${decision.kind},${decision.questions},${decision.content},${hash},${JSON.stringify(sketch)}::jsonb,'published',${who})`;
      return json({ status: "dry-run-ok", slug, filedAs: { unit: decision.unit, year: decision.year, assessment: decision.assessment, examYear: decision.examYear, university: decision.university, kind: decision.kind, questions: decision.questions } });
    }
    await sql`INSERT INTO public.contributed_papers (slug,title,unit,year,university,assessment,exam_year,kind,question_count,content,text_hash,sketch,status,submitter_hash)
      VALUES (${slug},${decision.title},${decision.unit},${decision.year},${decision.university},${decision.assessment},${decision.examYear},${decision.kind},${decision.questions},${decision.content},${hash},${JSON.stringify(sketch)}::jsonb,'published',${who})`;
    return json({
      status: "published", slug, title: decision.title, filedAs: { unit: decision.unit, year: decision.year, assessment: decision.assessment, examYear: decision.examYear, university: decision.university, kind: decision.kind, questions: decision.questions },
    }, 201);
  } catch (error) {
    if (/duplicate key|unique/i.test(String(error?.message))) return json({ status: "duplicate", error: "This paper is already on the site." }, 409);
    return json({ error: "Could not save the paper. Please try again." }, 503);
  }
}
