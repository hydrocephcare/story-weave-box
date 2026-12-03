import { neon } from "@neondatabase/serverless";
import { createRemoteJWKSet, jwtVerify } from "jose";

const AUDIENCE = "ompathstudy-workflow-reporter";
const REPOSITORY = "hydrocephcare/story-weave-box";
const WORKFLOW_REFS = new Set([
  REPOSITORY + "/.github/workflows/topics-daily.yml@refs/heads/main",
  REPOSITORY + "/.github/workflows/blogs-polish.yml@refs/heads/main",
]);
const jwks = createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"));
const json = (res, status, body) => res.status(status).json(body);

async function trustedWorkflow(req) {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: "https://token.actions.githubusercontent.com",
      audience: AUDIENCE,
    });
    return payload.repository === REPOSITORY
      && payload.ref === "refs/heads/main"
      && WORKFLOW_REFS.has(String(payload.workflow_ref || ""))
      && ["schedule", "workflow_dispatch", "push", "workflow_run"].includes(String(payload.event_name || ""));
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return json(res, 405, { error: "POST only." });
  if (!(await trustedWorkflow(req))) return json(res, 403, { error: "Trusted OmpathStudy workflow identity required." });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const runId = Number(body.run_id);
  const runAttempt = Math.max(1, Number(body.run_attempt) || 1);
  const event = String(body.event || "");
  const status = event === "started" ? "in_progress" : String(body.status || "");
  const workflow = String(body.workflow_name || "").slice(0, 160);
  const workflowFile = String(body.workflow_file || "").slice(0, 160);
  const eventName = String(body.event_name || "").slice(0, 40);
  const runUrl = String(body.run_url || "").startsWith("https://github.com/") ? String(body.run_url).slice(0, 500) : null;
  const summary = body.summary && typeof body.summary === "object" && !Array.isArray(body.summary) ? body.summary : {};
  const successSteps = Math.max(0, Math.min(100, Number(body.success_steps) || 0));
  const failedSteps = Math.max(0, Math.min(100, Number(body.failed_steps) || 0));

  if (!Number.isSafeInteger(runId) || runId <= 0 || !workflow || !workflowFile || !["started", "completed"].includes(event)
      || !["in_progress", "success", "failure", "cancelled"].includes(status)) {
    return json(res, 400, { error: "Invalid workflow run report." });
  }

  const databaseUrl = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
  if (!databaseUrl) return json(res, 503, { error: "Neon DATABASE_URL is not configured." });

  try {
    const sql = neon(databaseUrl);
    const rows = await sql`
      INSERT INTO public.admin_workflow_runs
        (github_run_id, run_attempt, workflow_name, workflow_file, event_name, status,
         run_number, run_url, started_at, completed_at, success_steps, failed_steps, summary, updated_at)
      VALUES
        (${runId}, ${runAttempt}, ${workflow}, ${workflowFile}, ${eventName}, ${status},
         ${Math.max(0, Number(body.run_number) || 0)}, ${runUrl},
         now(), CASE WHEN ${status} = 'in_progress' THEN NULL ELSE now() END,
         ${successSteps}, ${failedSteps}, ${JSON.stringify(summary)}::jsonb, now())
      ON CONFLICT (github_run_id) DO UPDATE SET
        run_attempt = EXCLUDED.run_attempt,
        workflow_name = EXCLUDED.workflow_name,
        workflow_file = EXCLUDED.workflow_file,
        event_name = EXCLUDED.event_name,
        status = EXCLUDED.status,
        run_number = EXCLUDED.run_number,
        run_url = EXCLUDED.run_url,
        started_at = CASE WHEN public.admin_workflow_runs.status = 'in_progress'
          THEN public.admin_workflow_runs.started_at ELSE now() END,
        completed_at = EXCLUDED.completed_at,
        success_steps = EXCLUDED.success_steps,
        failed_steps = EXCLUDED.failed_steps,
        summary = EXCLUDED.summary,
        updated_at = now()
      RETURNING id, status
    `;
    const run = rows[0];
    if (status === "failure") {
      await sql`
        INSERT INTO public.admin_workflow_notifications (run_id, severity, title, message)
        VALUES (${run.id}, 'high', ${workflow + " failed"}, ${"Run #" + runId + " failed. " + failedSteps + " workflow stage(s) failed. Open the run report for details."})
        ON CONFLICT (run_id) DO UPDATE SET
          message = EXCLUDED.message,
          read_at = NULL,
          resolved_at = NULL
      `;
    } else if (status === "success") {
      await sql`UPDATE public.admin_workflow_notifications SET resolved_at = now() WHERE run_id = ${run.id} AND resolved_at IS NULL`;
    }
    return json(res, 200, { success: true, run_id: runId, status: run.status });
  } catch (error) {
    console.error("[workflow-report]", String(error?.message || error).slice(0, 220));
    return json(res, 503, { error: "Could not save workflow activity to Neon." });
  }
}
