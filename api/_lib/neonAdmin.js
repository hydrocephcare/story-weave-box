import { createRemoteJWKSet, jwtVerify } from "jose";

const DEFAULT_JWKS = "https://ep-dry-haze-benks3ew.neonauth.c-9.us-east-2.aws.neon.tech/neondb/auth/.well-known/jwks.json";
export const DEFAULT_DATA_API = "https://ep-dry-haze-benks3ew.apirest.c-9.us-east-2.aws.neon.tech/neondb/rest/v1";

export async function verifyNeonToken(token) {
  const bearer = String(token || "").replace(/^Bearer\s+/i, "").trim();
  if (!bearer) return null;
  try {
    const jwks = createRemoteJWKSet(new URL(process.env.NEON_AUTH_JWKS_URL || DEFAULT_JWKS));
    const verified = await jwtVerify(bearer, jwks);
    const id = String(verified.payload?.sub || "");
    const email = String(verified.payload?.email || "").trim().toLowerCase();
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    return { id, email, payload: verified.payload };
  } catch {
    return null;
  }
}

export async function isNeonAdmin(token) {
  const user = await verifyNeonToken(token);
  if (!user) return false;
  try {
    const base = String(process.env.NEON_DATA_API_URL || process.env.VITE_NEON_DATA_API_URL || DEFAULT_DATA_API).replace(/\/+$/, "");
    const response = await fetch(base + "/rpc/has_role", {
      method: "POST",
      headers: { Authorization: "Bearer " + String(token || "").replace(/^Bearer\s+/i, "").trim(), "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ _user_id: user.id, _role: "admin" }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return false;
    return (await response.json()) === true;
  } catch {
    return false;
  }
}

const EXAM_WORKFLOW_JWKS = createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"));

/** Only the repository's exact scheduled exam workflow may use the non-interactive path. */
export async function isTrustedExamWorkflow(token) {
  const bearer = String(token || "").replace(/^Bearer\s+/i, "").trim();
  if (!bearer) return false;
  try {
    const { payload } = await jwtVerify(bearer, EXAM_WORKFLOW_JWKS, {
      issuer: "https://token.actions.githubusercontent.com",
      audience: "ompathstudy-exam-generation",
    });
    return payload.repository === "hydrocephcare/story-weave-box"
      && payload.ref === "refs/heads/main"
      && payload.workflow_ref === "hydrocephcare/story-weave-box/.github/workflows/weekly-exams.yml@refs/heads/main"
      && ["schedule", "workflow_dispatch"].includes(String(payload.event_name || ""));
  } catch {
    return false;
  }
}
