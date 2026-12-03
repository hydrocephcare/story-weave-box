const audience = "ompathstudy-workflow-reporter";
const base = "https://www.ompathstudy.com";
const requestUrl = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
const requestToken = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;

if (!requestUrl || !requestToken) throw new Error("GitHub Actions OIDC token access is not enabled.");

async function report(event) {
  const url = new URL(requestUrl);
  url.searchParams.set("audience", audience);
  const tokenResponse = await fetch(url, {
    headers: { Authorization: "Bearer " + requestToken },
    signal: AbortSignal.timeout(10000),
  });
  const tokenBody = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || !tokenBody.value) throw new Error("Could not obtain the workflow reporting identity token.");

  let summary = {};
  try { summary = JSON.parse(process.env.SUMMARY_JSON || "{}"); } catch { /* empty summary is safe */ }
  const outcomes = Object.values(summary).filter((value) => typeof value === "string");
  const successSteps = outcomes.filter((value) => value === "success").length;
  const failedSteps = outcomes.filter((value) => value === "failure").length;
  const status = event === "started" ? "in_progress"
    : process.env.JOB_STATUS === "cancelled" ? "cancelled"
      : process.env.JOB_STATUS === "failure" || failedSteps > 0 ? "failure" : "success";
  const workflowRef = String(process.env.GITHUB_WORKFLOW_REF || "");
  const workflowFile = workflowRef.split("@")[0].split("/").pop() || "unknown.yml";
  const runId = Number(process.env.GITHUB_RUN_ID);
  const body = {
    event,
    run_id: runId,
    run_attempt: Number(process.env.GITHUB_RUN_ATTEMPT) || 1,
    run_number: Number(process.env.GITHUB_RUN_NUMBER) || 0,
    workflow_name: process.env.GITHUB_WORKFLOW || workflowFile,
    workflow_file: workflowFile,
    event_name: process.env.GITHUB_EVENT_NAME || "unknown",
    status,
    success_steps: successSteps,
    failed_steps: failedSteps,
    summary,
    run_url: process.env.GITHUB_SERVER_URL + "/" + process.env.GITHUB_REPOSITORY + "/actions/runs/" + runId,
  };
  const response = await fetch(base + "/api/neon-functions?name=workflow-report", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + tokenBody.value },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.success !== true) throw new Error(result.error || "Workflow report returned HTTP " + response.status);
  console.log("Admin workflow activity saved:", runId, status, successSteps, "successful stages,", failedSteps, "failed stages.");
}

const event = process.argv[2] === "started" ? "started" : "completed";
report(event).catch((error) => {
  console.error("[workflow-report]", String(error?.message || error).slice(0, 220));
  process.exitCode = 0;
});
