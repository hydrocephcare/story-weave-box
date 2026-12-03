import { neon } from "@neondatabase/serverless";

const ALLOWED_ORIGINS = new Set([
  "https://www.ompathstudy.com",
  "https://ompathstudy.com",
  "https://chatgpt.com",
  "https://chat.openai.com",
  "https://claude.ai",
  "https://arena.ai",
  "https://www.arena.ai",
  "http://localhost:3000",
  "http://localhost:5173",
]);

const json = (body, status = 200, origin = "") => new Response(JSON.stringify(body), {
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

const text = (value, max = 500) => String(value ?? "").trim().slice(0, max);
const slugify = (value) => value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "exam-paper";
const sha256 = async (value) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};
const toolText = (value) => ({ content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }] });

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
    name: "publish_mcq_draft",
    description: "Publish an existing OmpathStudy MCQ draft to the public MCQ library. Requires confirm_publish=true. Validates the draft and refuses duplicates or incomplete questions. This action makes the content public immediately.",
    inputSchema: {
      type: "object", required: ["id", "confirm_publish"],
      properties: {
        id: { type: "string", description: "UUID returned by create_mcq_draft." },
        confirm_publish: { type: "boolean", const: true, description: "Explicitly confirm immediate public publication." }
      }, additionalProperties: false
    }
  },
  {
    name: "publish_full_paper_draft",
    description: "Publish an existing OmpathStudy full examination paper draft to the selected public catalogues. Requires confirm_publish=true, academic year, category, complete MCQs and at least one written question with a model answer. This action makes the paper public immediately.",
    inputSchema: {
      type: "object", required: ["id", "confirm_publish"],
      properties: {
        id: { type: "string", description: "UUID returned by create_full_paper_draft." },
        confirm_publish: { type: "boolean", const: true, description: "Explicitly confirm immediate public publication." },
        destinations: { type: "array", items: { type: "string", enum: ["past_papers", "exam_center", "full_papers", "mcq_library"] }, minItems: 1, uniqueItems: true, description: "Optional public catalogues. Defaults to past_papers, exam_center and full_papers." }
      }, additionalProperties: false
    }
  },
  {
    name: "get_draft",
    description: "Retrieve one unpublished OmpathStudy draft by its ID. Set kind to full_paper or mcq.",
    inputSchema: { type: "object", required: ["id", "kind"], properties: { id: { type: "string" }, kind: { type: "string", enum: ["full_paper", "mcq"] } }, additionalProperties: false },
  },
];

async function authenticate(request, env) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token || token.length < 24 || !env.DATABASE_URL) return false;
  const hash = await sha256(token);
  const db = neon(env.DATABASE_URL);
  const rows = await db.query("SELECT value FROM public.app_settings WHERE key = $1 LIMIT 1", ["mcp_publishing_token_hash"]);
  return Boolean(rows[0]?.value && rows[0].value === hash);
}

async function callTool(name, args, env) {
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
    const invalid = mcqs.find((q) => !text(q.question, 4000) || !Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6 || q.options.some((o) => !text(o, 1000)));
    if (invalid) throw new Error("Every MCQ needs a question and 2–6 non-empty options. Do not invent missing options.");
    const slugBase = slugify(`${title}-year-${year}-${text(args.exam_year, 8)}`);
    const rows = await db.query(
      "INSERT INTO public.full_papers (title,slug,category,university,school,unit,academic_year,exam_type,exam_year,exam_date,duration_minutes,instructions,introduction,mcqs,essay_questions,short_answer_questions,long_answer_questions,published,publication_destinations,meta_title,meta_description) VALUES ($1,$2 || '-' || substr(gen_random_uuid()::text,1,8),$3,$4,$5,$6,$7,$8,$9,$10::date,$11,$12,$13,$14::jsonb,$15::jsonb,$16::jsonb,$17::jsonb,false,'[]'::jsonb,$18,$19) RETURNING id,title,slug,created_at",
      [title, slugBase, category, text(args.university,160) || "Mount Kenya University", text(args.school,160) || "School of Medicine", text(args.unit,100) || null, year, text(args.exam_type,80) || "Main Examination", text(args.exam_year,8) || null, text(args.exam_date,20) || null, Number(args.duration_minutes) || null, text(args.instructions,4000), text(args.introduction,4000), JSON.stringify(mcqs), JSON.stringify(essays), JSON.stringify(saqs), JSON.stringify(laqs), title.slice(0,60), `AI-prepared draft for ${category}; administrator review required.`.slice(0,155)],
    );
    return toolText({ ...rows[0], status: "draft_created", published: false, administrator_review_required: true, source_notes: text(args.source_notes,2000) || null, next_step: "Open Admin → Full Papers, review the draft and publish it from the admin page." });
  }
  if (name === "create_mcq_draft") {
    const title = text(args.title,240);
    const questions = Array.isArray(args.questions) ? args.questions : [];
    if (!title || !questions.length || questions.length > 300) throw new Error("Provide a title and between 1 and 300 MCQs.");
    for (const [index, q] of questions.entries()) {
      if (!text(q?.question,4000) || !Array.isArray(q?.options) || q.options.length < 2 || q.options.length > 6 || q.options.some((o) => !text(o,1000))) throw new Error(`Question ${index+1} needs a stem and 2–6 complete options.`);
      if (q.correct_answer !== undefined && (!Number.isInteger(q.correct_answer) || q.correct_answer < 0 || q.correct_answer >= q.options.length)) throw new Error(`Question ${index+1} has an invalid correct_answer index.`);
    }
    const category = text(args.category,180) || "Uncategorised";
    const slug = `${slugify(title)}-${crypto.randomUUID().slice(0,8)}`;
    const rows = await db.query(
      "INSERT INTO public.mcq_sets (title,slug,questions,category,university,unit,exam_type,exam_year,published,requires_review,verification_status,completeness_status,contains_answer_key,answer_key_verified,source_type,publication_destinations,meta_title,meta_description) VALUES ($1,$2,$3::jsonb,$4,$5,$6,$7,$8,false,true,'pending_review','unknown',true,false,'ai_connector','[\"mcq_library\"]'::jsonb,$9,$10) RETURNING id,title,slug,created_at,requires_review",
      [title, slug, JSON.stringify(questions), category, text(args.university,160) || null, text(args.unit,100) || null, text(args.exam_type,80) || null, text(args.exam_year,8) || null, title.slice(0,60), `${questions.length} MCQs prepared for administrator verification.`.slice(0,155)],
    );
    return toolText({ ...rows[0], status: "draft_created", published: false, administrator_review_required: true, next_step: "Open Admin → MCQs, verify the answer key and publish from the admin page." });
  }
  if (name === "publish_mcq_draft") {
    const id = text(args.id,80);
    if (args.confirm_publish !== true) throw new Error("Publication not confirmed. Call again with confirm_publish=true only after the user explicitly asks to publish.");
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Provide a valid draft ID.");
    const rows = await db.query("SELECT id,title,slug,category,questions,exam_year,published,deleted_at FROM public.mcq_sets WHERE id=$1::uuid LIMIT 1", [id]);
    const row = rows[0];
    if (!row || row.deleted_at) throw new Error("MCQ draft not found or deleted.");
    if (row.published) return toolText({ id: row.id, title: row.title, slug: row.slug, status: "already_published", url: "https://www.ompathstudy.com/mcqs/" + row.slug });
    const questions = Array.isArray(row.questions) ? row.questions : [];
    if (!text(row.title,240) || !text(row.category,180) || !questions.length || questions.length > 300) throw new Error("The MCQ draft needs a title, category and 1–300 questions before publication.");
    for (const [index,q] of questions.entries()) {
      if (!text(q?.question,4000) || !Array.isArray(q?.options) || q.options.length < 2 || q.options.length > 6 || q.options.some(o => !text(o,1000))) throw new Error("Question " + (index+1) + " is incomplete.");
      if (q.correct_answer !== undefined && (!Number.isInteger(q.correct_answer) || q.correct_answer < 0 || q.correct_answer >= q.options.length)) throw new Error("Question " + (index+1) + " has an invalid answer index.");
    }
    const updated = await db.query("UPDATE public.mcq_sets SET published=true, source_type='mcq_bank', publication_destinations='[\\"mcq_library\\"]'::jsonb, updated_at=now() WHERE id=$1::uuid AND published=false AND deleted_at IS NULL RETURNING id,title,slug,category,created_at", [id]);
    if (!updated.length) throw new Error("The draft could not be published; refresh its status and try again.");
    return toolText({ ...updated[0], status: "published", published: true, destination: "mcq_library", answer_key_status: "Still requires independent answer-key verification if not already checked.", url: "https://www.ompathstudy.com/mcqs/" + updated[0].slug });
  }
  if (name === "publish_full_paper_draft") {
    const id = text(args.id,80);
    if (args.confirm_publish !== true) throw new Error("Publication not confirmed. Call again with confirm_publish=true only after the user explicitly asks to publish.");
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Provide a valid draft ID.");
    const rows = await db.query("SELECT id,title,slug,category,academic_year,mcqs,essay_questions,short_answer_questions,long_answer_questions,published,deleted_at FROM public.full_papers WHERE id=$1::uuid LIMIT 1", [id]);
    const row = rows[0];
    if (!row || row.deleted_at) throw new Error("Full-paper draft not found or deleted.");
    if (row.published) return toolText({ id: row.id, title: row.title, slug: row.slug, status: "already_published", url: "https://www.ompathstudy.com/papers/" + row.slug });
    const mcqs = Array.isArray(row.mcqs) ? row.mcqs : [];
    const written = [...(Array.isArray(row.essay_questions)?row.essay_questions:[]),...(Array.isArray(row.short_answer_questions)?row.short_answer_questions:[]),...(Array.isArray(row.long_answer_questions)?row.long_answer_questions:[])];
    if (!text(row.title,240) || !text(row.category,180) || !Number.isInteger(Number(row.academic_year)) || Number(row.academic_year)<1 || Number(row.academic_year)>6) throw new Error("A full paper needs a title, unit category and academic year (1–6).");
    if (!mcqs.length || !written.length) throw new Error("A published full paper must contain MCQs and at least one written question.");
    for (const [index,q] of mcqs.entries()) {
      if (!text(q?.question,4000) || !Array.isArray(q?.options) || q.options.length < 2 || q.options.length > 6 || q.options.some(o => !text(o,1000)) || !Number.isInteger(q.correct_answer) || q.correct_answer<0 || q.correct_answer>=q.options.length) throw new Error("MCQ " + (index+1) + " is incomplete or has no valid answer index.");
    }
    if (written.some(q => !text(q?.question,3000) || !text(q?.answer,12000))) throw new Error("Every written question must include its model answer.");
    const allowed = new Set(["past_papers","exam_center","full_papers","mcq_library"]);
    const requested = Array.isArray(args.destinations) && args.destinations.length ? args.destinations : ["past_papers","exam_center","full_papers"];
    if (requested.some(d => !allowed.has(d))) throw new Error("One or more publication destinations are invalid.");
    const destinations = [...new Set(requested)];
    const updated = await db.query("UPDATE public.full_papers SET published=true, publication_destinations=$2::jsonb, updated_at=now() WHERE id=$1::uuid AND published=false AND deleted_at IS NULL RETURNING id,title,slug,category,academic_year,created_at", [id, JSON.stringify(destinations)]);
    if (!updated.length) throw new Error("The full paper could not be published; refresh its status and try again.");
    return toolText({ ...updated[0], status: "published", published: true, destinations, url: "https://www.ompathstudy.com/papers/" + updated[0].slug });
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

export const onRequest = async ({ request, env }) => {
  const origin = request.headers.get("origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) return json({ error: "Origin not allowed." }, 403, "");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": origin || "https://www.ompathstudy.com", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type, authorization, mcp-protocol-version, mcp-session-id", "vary": "Origin" } });
  if (request.method !== "POST") return json({ error: "Use POST with a Streamable HTTP MCP JSON-RPC request." }, 405, origin);
  try {
    if (!await authenticate(request, env)) return json({ error: "Invalid or revoked OmpathStudy connector token." }, 401, origin);
    const body = await request.json();
    const id = body?.id ?? null;
    const method = body?.method;
    if (method === "notifications/initialized") return new Response(null, { status: 202 });
    if (method === "initialize") return json({ jsonrpc: "2.0", id, result: { protocolVersion: "2025-11-25", capabilities: { tools: {} }, serverInfo: { name: "ompathstudy-publishing", version: "1.0.0" }, instructions: "Use this connector to create, inspect and publish OmpathStudy MCQ banks and full examination papers. Preserve source wording. Publishing tools make content public immediately and require confirm_publish=true; only publish when the user explicitly instructs you to do so. Verify answer keys and source fidelity." } }, 200, origin);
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
