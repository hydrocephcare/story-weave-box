import { neon } from "@neondatabase/serverless";

type Env = { DATABASE_URL?: string };
type Context = { request: Request; env: Env };

const ALLOWED_ORIGINS = new Set([
  "https://www.ompathstudy.com",
  "https://ompathstudy.com",
  "https://chatgpt.com",
  "https://chat.openai.com",
  "https://claude.ai",
  "http://localhost:3000",
  "http://localhost:5173",
]);

const json = (body: unknown, status = 200, origin = "") => new Response(JSON.stringify(body), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "access-control-allow-origin": origin || "https://www.ompathstudy.com",
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type, authorization, mcp-protocol-version, mcp-session-id",
    "vary": "Origin",
  },
});

const text = (value: unknown, max = 500) => String(value ?? "").trim().slice(0, max);
const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "exam-paper";
const sha256 = async (value: string) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};
const toolText = (value: unknown) => ({ content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }] });

const TOOLS = [
  {
    name: "publishing_status",
    description: "Read the OmpathStudy publishing queue status and counts of recent full-paper and MCQ drafts. Does not modify content.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "list_recent_drafts",
    description: "List recent unpublished full-paper and MCQ drafts on OmpathStudy so the administrator can review them.",
    inputSchema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 30, default: 10 } }, additionalProperties: false },
  },
  {
    name: "create_full_paper_draft",
    description: "Create an unpublished full examination paper draft for an OmpathStudy administrator to review. Preserve the supplied question wording. Never invent missing answers or options; flag uncertainty in the source_notes field. This tool NEVER publishes.",
    inputSchema: {
      type: "object",
      required: ["title", "category", "academic_year", "mcqs"],
      properties: {
        title: { type: "string" }, category: { type: "string" }, academic_year: { type: "integer", minimum: 1, maximum: 6 },
        university: { type: "string" }, school: { type: "string" }, unit: { type: "string" }, exam_type: { type: "string" }, exam_year: { type: "string" },
        exam_date: { type: "string" }, duration_minutes: { type: "integer" }, instructions: { type: "string" }, introduction: { type: "string" },
        mcqs: { type: "array", items: { type: "object" } }, essay_questions: { type: "array", items: { type: "object" } },
        short_answer_questions: { type: "array", items: { type: "object" } }, long_answer_questions: { type: "array", items: { type: "object" } },
        source_notes: { type: "string" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "create_mcq_draft",
    description: "Create an unpublished standalone MCQ bank draft. The supplied questions and answer keys are marked as requiring administrator verification. This tool NEVER publishes.",
    inputSchema: {
      type: "object",
      required: ["title", "questions"],
      properties: {
        title: { type: "string" }, category: { type: "string" }, university: { type: "string" }, unit: { type: "string" },
        exam_type: { type: "string" }, exam_year: { type: "string" }, questions: { type: "array", minItems: 1, items: { type: "object" } },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_draft",
    description: "Retrieve one unpublished OmpathStudy draft by its ID. Set kind to full_paper or mcq.",
    inputSchema: { type: "object", required: ["id", "kind"], properties: { id: { type: "string" }, kind: { type: "string", enum: ["full_paper", "mcq"] } }, additionalProperties: false },
  },
];

async function authenticate(request: Request, env: Env) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token || token.length < 24 || !env.DATABASE_URL) return false;
  const hash = await sha256(token);
  const db = neon(env.DATABASE_URL);
  const rows = await db.query("SELECT value FROM public.app_settings WHERE key = $1 LIMIT 1", ["mcp_publishing_token_hash"]) as { value: string }[];
  return Boolean(rows[0]?.value && rows[0].value === hash);
}

async function callTool(name: string, args: Record<string, any>, env: Env) {
  if (!env.DATABASE_URL) throw new Error("The publishing database is not configured.");
  const db = neon(env.DATABASE_URL);
  if (name === "publishing_status") {
    const [papers, mcqs] = await Promise.all([
      db.query("SELECT count(*)::int AS total, count(*) FILTER (WHERE published = false AND deleted_at IS NULL)::int AS drafts FROM public.full_papers WHERE deleted_at IS NULL"),
      db.query("SELECT count(*)::int AS total, count(*) FILTER (WHERE published = false AND deleted_at IS NULL)::int AS drafts FROM public.mcq_sets WHERE deleted_at IS NULL"),
    ]);
    return toolText({ full_papers: papers[0], mcq_banks: mcqs[0], publication_policy: "AI connector tools create drafts only. An administrator must review and publish in OmpathStudy." });
  }
  if (name === "list_recent_drafts") {
    const limit = Math.max(1, Math.min(30, Number(args.limit) || 10));
    const [papers, mcqs] = await Promise.all([
      db.query("SELECT id,title,category,academic_year,exam_year,created_at FROM public.full_papers WHERE published = false AND deleted_at IS NULL ORDER BY created_at DESC LIMIT $1", [limit]),
      db.query("SELECT id,title,category,exam_year,created_at,requires_review FROM public.mcq_sets WHERE published = false AND deleted_at IS NULL ORDER BY created_at DESC LIMIT $1", [limit]),
    ]);
    return toolText({ full_paper_drafts: papers, mcq_drafts: mcqs });
  }
  if (name === "create_full_paper_draft") {
    const title = text(args.title, 240);
    const category = text(args.category, 180);
    const year = Number(args.academic_year);
    const mcqs = Array.isArray(args.mcqs) ? args.mcqs : [];
    const essays = Array.isArray(args.essay_questions) ? args.essay_questions : [];
    const saqs = Array.isArray(args.short_answer_questions) ? args.short_answer_questions : [];
    const laqs = Array.isArray(args.long_answer_questions) ? args.long_answer_questions : [];
    if (!title || !category || !Number.isInteger(year) || year < 1 || year > 6) throw new Error("Provide a title, subject/category, and academic year from 1 to 6.");
    if (!mcqs.length) throw new Error("A full-paper draft must include at least one MCQ. For a written-only paper, use the admin editor.");
    if (mcqs.length > 250 || essays.length + saqs.length + laqs.length > 100) throw new Error("The paper exceeds the allowed question count.");
    const invalid = mcqs.find((q: any) => !text(q.question, 4000) || !Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6 || q.options.some((o: unknown) => !text(o, 1000)));
    if (invalid) throw new Error("Every MCQ needs a question and 2–6 non-empty options. Do not invent missing options.");
    const slugBase = slugify(`${title}-year-${year}-${text(args.exam_year, 8)}`);
    const rows = await db.query(
      "INSERT INTO public.full_papers (title,slug,category,university,school,unit,academic_year,exam_type,exam_year,exam_date,duration_minutes,instructions,introduction,mcqs,essay_questions,short_answer_questions,long_answer_questions,published,publication_destinations,meta_title,meta_description) VALUES ($1,$2 || '-' || substr(gen_random_uuid()::text,1,8),$3,$4,$5,$6,$7,$8,$9,$10::date,$11,$12,$13,$14::jsonb,$15::jsonb,$16::jsonb,$17::jsonb,false,'[]'::jsonb,$18,$19) RETURNING id,title,slug,created_at",
      [title, slugBase, category, text(args.university,160) || "Mount Kenya University", text(args.school,160) || "School of Medicine", text(args.unit,100) || null, year, text(args.exam_type,80) || "Main Examination", text(args.exam_year,8) || null, text(args.exam_date,20) || null, Number(args.duration_minutes) || null, text(args.instructions,4000), text(args.introduction,4000), JSON.stringify(mcqs), JSON.stringify(essays), JSON.stringify(saqs), JSON.stringify(laqs), title.slice(0,60), `AI-prepared draft for ${category}; administrator review required.`.slice(0,155)],
    ) as any[];
    return toolText({ ...rows[0], status: "draft_created", published: false, administrator_review_required: true, source_notes: text(args.source_notes,2000) || null, next_step: "Open Admin → Full Papers, review the draft and publish it from the admin page." });
  }
  if (name === "create_mcq_draft") {
    const title = text(args.title,240);
    const questions = Array.isArray(args.questions) ? args.questions : [];
    if (!title || !questions.length || questions.length > 300) throw new Error("Provide a title and between 1 and 300 MCQs.");
    for (const [index, q] of questions.entries()) {
      if (!text(q?.question,4000) || !Array.isArray(q?.options) || q.options.length < 2 || q.options.length > 6 || q.options.some((o: unknown) => !text(o,1000))) throw new Error(`Question ${index+1} needs a stem and 2–6 complete options.`);
      if (q.correct_answer !== undefined && (!Number.isInteger(q.correct_answer) || q.correct_answer < 0 || q.correct_answer >= q.options.length)) throw new Error(`Question ${index+1} has an invalid correct_answer index.`);
    }
    const category = text(args.category,180) || "Uncategorised";
    const slug = `${slugify(title)}-${crypto.randomUUID().slice(0,8)}`;
    const rows = await db.query(
      "INSERT INTO public.mcq_sets (title,slug,questions,category,university,unit,exam_type,exam_year,published,requires_review,verification_status,completeness_status,contains_answer_key,answer_key_verified,source_type,publication_destinations,meta_title,meta_description) VALUES ($1,$2,$3::jsonb,$4,$5,$6,$7,$8,false,true,'pending_review','unknown',true,false,'ai_connector','[\"mcq_library\"]'::jsonb,$9,$10) RETURNING id,title,slug,created_at,requires_review",
      [title, slug, JSON.stringify(questions), category, text(args.university,160) || null, text(args.unit,100) || null, text(args.exam_type,80) || null, text(args.exam_year,8) || null, title.slice(0,60), `${questions.length} MCQs prepared for administrator verification.`.slice(0,155)],
    ) as any[];
    return toolText({ ...rows[0], status: "draft_created", published: false, administrator_review_required: true, next_step: "Open Admin → MCQs, verify the answer key and publish from the admin page." });
  }
  if (name === "get_draft") {
    const id = text(args.id,80);
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Provide a valid draft ID.");
    if (args.kind === "full_paper") {
      const rows = await db.query("SELECT * FROM public.full_papers WHERE id = $1::uuid AND published = false AND deleted_at IS NULL LIMIT 1", [id]);
      if (!rows.length) throw new Error("Unpublished full-paper draft not found.");
      return toolText(rows[0]);
    }
    if (args.kind === "mcq") {
      const rows = await db.query("SELECT * FROM public.mcq_sets WHERE id = $1::uuid AND published = false AND deleted_at IS NULL LIMIT 1", [id]);
      if (!rows.length) throw new Error("Unpublished MCQ draft not found.");
      return toolText(rows[0]);
    }
    throw new Error("kind must be full_paper or mcq.");
  }
  throw new Error(`Unknown tool: ${name}`);
}

export const onRequest = async ({ request, env }: Context) => {
  const origin = request.headers.get("origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) return json({ error: "Origin not allowed." }, 403, "");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": origin || "https://www.ompathstudy.com", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type, authorization, mcp-protocol-version, mcp-session-id", "vary": "Origin" } });
  if (request.method !== "POST") return json({ error: "Use POST with a Streamable HTTP MCP JSON-RPC request." }, 405, origin);
  try {
    if (!await authenticate(request, env)) return json({ error: "Invalid or revoked OmpathStudy connector token." }, 401, origin);
    const body = await request.json() as any;
    const id = body?.id ?? null;
    const method = body?.method;
    if (method === "notifications/initialized") return new Response(null, { status: 202 });
    if (method === "initialize") return json({ jsonrpc: "2.0", id, result: { protocolVersion: "2025-11-25", capabilities: { tools: {} }, serverInfo: { name: "ompathstudy-publishing", version: "1.0.0" }, instructions: "Use this connector to prepare OmpathStudy full-paper and MCQ drafts. Preserve source wording. All created content remains unpublished until an administrator reviews and publishes it." } }, 200, origin);
    if (method === "ping") return json({ jsonrpc: "2.0", id, result: {} }, 200, origin);
    if (method === "tools/list") return json({ jsonrpc: "2.0", id, result: { tools: TOOLS } }, 200, origin);
    if (method === "tools/call") {
      const name = text(body?.params?.name,100);
      const args = body?.params?.arguments && typeof body.params.arguments === "object" ? body.params.arguments : {};
      try { return json({ jsonrpc: "2.0", id, result: await callTool(name,args,env) }, 200, origin); }
      catch (error) { return json({ jsonrpc: "2.0", id, result: { ...toolText(error instanceof Error ? error.message : String(error)), isError: true } }, 200, origin); }
    }
    return json({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found." } }, 200, origin);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "MCP request failed." }, 400, origin);
  }
};
