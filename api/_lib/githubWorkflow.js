import { createRemoteJWKSet, jwtVerify } from "jose";

const JWKS = createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"));
const ISSUER = "https://token.actions.githubusercontent.com";
const AUDIENCE = "ompathstudy-weekly-exams";
const REPOSITORY = "hydrocephcare/story-weave-box";
const WORKFLOW_REF = REPOSITORY + "/.github/workflows/weekly-exams.yml@refs/heads/main";

export async function verifyExamWorkflowToken(token) {
  const bearer = String(token || "").replace(/^Bearer\s+/i, "").trim();
  if (!bearer) return null;
  try {
    const { payload } = await jwtVerify(bearer, JWKS, { issuer: ISSUER, audience: AUDIENCE });
    if (payload.repository !== REPOSITORY) return null;
    if (payload.ref !== "refs/heads/main") return null;
    if (payload.workflow_ref !== WORKFLOW_REF) return null;
    if (!["schedule", "workflow_dispatch"].includes(String(payload.event_name || ""))) return null;
    return payload;
  } catch {
    return null;
  }
}
