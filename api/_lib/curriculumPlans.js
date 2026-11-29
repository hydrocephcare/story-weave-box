import { neon } from "@neondatabase/serverless";
import { verifyNeonToken, isNeonAdmin } from "./neonAdmin.js";

const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const slugify = (v) => clean(v).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);

async function auth(req) {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!token || !(await isNeonAdmin(token))) return null;
  const user = await verifyNeonToken(token);
  return user ? { token, user } : null;
}
function database() {
  const url = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
  if (!url) throw new Error("Neon database connection is not configured.");
  return neon(url);
}
function response(res, status, body) { return res.status(status).json(body); }

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const session = await auth(req);
  if (!session) return response(res, 403, { error: "Administrators only." });
  const db = database();

  if (req.method === "GET") {
    const rows = await db`SELECT id, academic_year, semester_number, title, plan, status, created_at, reviewed_at, applied_at FROM public.admin_curriculum_plans WHERE status IN ('pending_review','approved') ORDER BY created_at DESC LIMIT 50`;
    return response(res, 200, { proposals: rows });
  }
  if (req.method !== "POST") return response(res, 405, { error: "GET or POST only." });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const id = String(body.proposal_id || "").trim();
  const operation = String(body.operation || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return response(res, 400, { error: "A valid proposal ID is required." });
  if (!["approve", "reject", "apply"].includes(operation)) return response(res, 400, { error: "Choose approve, reject or apply." });

  const found = await db`SELECT id, academic_year, semester_number, plan, status FROM public.admin_curriculum_plans WHERE id = ${id}::uuid LIMIT 1`;
  const proposal = found[0];
  if (!proposal) return response(res, 404, { error: "Curriculum proposal not found." });
  if (operation === "approve" || operation === "reject") {
    if (proposal.status !== "pending_review") return response(res, 409, { error: `Proposal is already ${proposal.status}.` });
    const next = operation === "approve" ? "approved" : "rejected";
    const rows = await db`UPDATE public.admin_curriculum_plans SET status = ${next}, reviewed_by = ${session.user.id}::uuid, reviewed_at = now() WHERE id = ${id}::uuid AND status = 'pending_review' RETURNING id, status, reviewed_at`;
    if (!rows.length) return response(res, 409, { error: "The proposal changed while you were reviewing it. Refresh and try again." });
    return response(res, 200, { proposal: rows[0] });
  }
  if (proposal.status !== "approved") return response(res, 409, { error: "Only an approved proposal can be applied. Approve it first." });

  const plan = proposal.plan || {};
  const units = Array.isArray(plan.units) ? plan.units : [];
  if (!units.length || units.length > 40) return response(res, 422, { error: "The proposal has no valid unit list." });
  const unitRows = units.map((u, i) => ({ name: clean(u.name), slug: slugify(u.name), course_code: clean(u.course_code) || null, description: clean(u.description) || `Imported from an approved curriculum proposal. Evidence: ${clean(u.evidence)}`, display_order: i + 1 })).filter(u => u.name && u.slug);
  if (unitRows.length !== units.length) return response(res, 422, { error: "One or more units have invalid names." });
  const topics = [];
  for (const unit of units) for (const week of (unit.teaching_weeks || [])) for (const topic of (week.topics || [])) {
    const title = clean(topic.title);
    if (!title) continue;
    const weekLabel = week.week == null ? "Teaching week not specified" : `Week ${week.week}`;
    const dateLabel = clean(week.date_range);
    const evidence = clean(topic.evidence);
    topics.push({ unit_slug: slugify(unit.name), title, description: [weekLabel, dateLabel, evidence ? `Source: ${evidence}` : ""].filter(Boolean).join(" · "), display_order: topics.length + 1 });
  }
  if (topics.length > 1000) return response(res, 422, { error: "The proposal contains too many topics to apply safely." });

  try {
    const statements = [
      db`SELECT id FROM public.admin_curriculum_plans WHERE id = ${id}::uuid AND status = 'approved' FOR UPDATE`,
      db`INSERT INTO public.semesters (academic_year_id, semester_number, title, display_order) SELECT id, ${proposal.semester_number}, ${clean(plan.title) || `Semester ${proposal.semester_number}`}, ${proposal.semester_number} FROM public.academic_years WHERE year_number = ${proposal.academic_year} AND EXISTS (SELECT 1 FROM public.admin_curriculum_plans WHERE id = ${id}::uuid AND status = 'approved') ON CONFLICT (academic_year_id, semester_number) DO UPDATE SET title = EXCLUDED.title, display_order = EXCLUDED.display_order`,
      db`INSERT INTO public.units (academic_year_id, semester_id, name, slug, course_code, description, legacy_category, display_order, published) SELECT ay.id, s.id, x.name, x.slug, x.course_code, x.description, 'Year ' || ay.year_number || ': ' || x.name, x.display_order, true FROM jsonb_to_recordset(${JSON.stringify(unitRows)}::jsonb) AS x(name text, slug text, course_code text, description text, display_order integer) JOIN public.academic_years ay ON ay.year_number = ${proposal.academic_year} JOIN public.admin_curriculum_plans p ON p.id = ${id}::uuid AND p.status = 'approved' AND p.academic_year = ay.year_number JOIN public.semesters s ON s.academic_year_id = ay.id AND s.semester_number = ${proposal.semester_number} ON CONFLICT (academic_year_id, slug) DO UPDATE SET semester_id = EXCLUDED.semester_id, name = EXCLUDED.name, course_code = COALESCE(public.units.course_code, EXCLUDED.course_code), description = COALESCE(public.units.description, EXCLUDED.description), legacy_category = COALESCE(public.units.legacy_category, EXCLUDED.legacy_category), display_order = EXCLUDED.display_order`,
      db`INSERT INTO public.syllabus_topics (unit_id, title, slug, description, display_order, importance, published) SELECT u.id, x.title, ${null}::text, x.description, x.display_order, 'core', true FROM jsonb_to_recordset(${JSON.stringify(topics)}::jsonb) AS x(unit_slug text, title text, description text, display_order integer) JOIN public.academic_years ay ON ay.year_number = ${proposal.academic_year} JOIN public.admin_curriculum_plans p ON p.id = ${id}::uuid AND p.status = 'approved' AND p.academic_year = ay.year_number JOIN public.units u ON u.academic_year_id = ay.id AND u.slug = x.unit_slug WHERE NOT EXISTS (SELECT 1 FROM public.syllabus_topics st WHERE st.unit_id = u.id AND lower(trim(st.title)) = lower(trim(x.title)))`,
      db`UPDATE public.admin_curriculum_plans SET status = 'applied', applied_at = now() WHERE id = ${id}::uuid AND status = 'approved'`
    ];
    const transaction = await db.transaction(statements);
    if (!transaction?.[0]?.rows?.length) return response(res, 409, { error: 'This proposal has already been applied or is no longer approved.' });
    return response(res, 200, { applied: true, units: unitRows.length, topics: topics.length, message: "Approved curriculum proposal applied. Existing units were matched by year and slug; duplicate topic titles were skipped." });
  } catch (error) {
    return response(res, 500, { error: error?.message || "The proposal could not be applied. The transaction was rolled back." });
  }
}
