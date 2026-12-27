import { createLocalJWKSet, decodeJwt, jwtVerify } from "jose";

const AUDIENCE="ompathstudy-blog-polish";
const WORKFLOW_REFS=new Set([
  "hydrocephcare/story-weave-box/.github/workflows/blogs-polish.yml@refs/heads/main",
  "hydrocephcare/story-weave-box/.github/workflows/blogs-restructure.yml@refs/heads/main",
]);
const ISSUER="https://token.actions.githubusercontent.com";

// Only the downloaded keys are kept between requests, never the download itself: on Cloudflare one request may not wait for a
// connection that another request opened, which can make a shared key set fail at random and leave the job with "login_required".
let kept={at:0,keys:null};
async function githubKeys(fresh=false) {
  if(!fresh&&kept.keys&&Date.now()-kept.at<3_600_000) return kept.keys;
  const response=await fetch(ISSUER+"/.well-known/jwks",{signal:AbortSignal.timeout(8000)});
  if(!response.ok) throw new Error("GitHub signing keys are not available ("+response.status+").");
  const keys=await response.json();
  kept={at:Date.now(),keys};
  return keys;
}

/** True when the token says it comes from GitHub Actions, whether or not it could be checked. */
export function looksLikeWorkflowToken(value) {
  try { return decodeJwt(String(value||"").replace(/^Bearer\s+/i,"").trim()).iss===ISSUER; } catch { return false; }
}

export async function isTrustedBlogWorkflow(value) {
  const token=String(value||"").replace(/^Bearer\s+/i,"").trim();
  if(!token||!looksLikeWorkflowToken(token)) return false;
  try {
    const check=async(fresh)=>jwtVerify(token,createLocalJWKSet(await githubKeys(fresh)),{issuer:ISSUER,audience:AUDIENCE,clockTolerance:30});
    const {payload}=await check(false).catch(()=>check(true)); // once more with newly downloaded keys
    return payload.repository==="hydrocephcare/story-weave-box"
      && WORKFLOW_REFS.has(String(payload.workflow_ref||""))
      && payload.ref==="refs/heads/main"
      && ["schedule","workflow_dispatch","push","workflow_run"].includes(String(payload.event_name||""));
  } catch { return false; }
}
