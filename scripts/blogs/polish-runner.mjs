import { stage } from "../workflows/outcome.mjs";
const audience="ompathstudy-blog-polish";
const base="https://www.ompathstudy.com";
const requestUrl=process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
const requestToken=process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
if(!requestUrl||!requestToken) throw new Error("GitHub Actions OIDC token access is not enabled.");
const url=new URL(requestUrl);
url.searchParams.set("audience",audience);
const count=Math.max(1,Math.min(100,Number(process.env.COUNT)||40));
const year=Math.max(0,Math.min(6,Number(process.env.YEAR)||0));
const deadline=Date.now()+Math.max(1,Math.min(50,Number(process.env.MINUTES)||50))*60_000;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));

// GitHub OIDC tokens are short-lived. The queue request may finish quickly, but
// a 40-article run can outlive that token. Obtain a fresh, correctly-scoped
// identity token for every backend request rather than reusing an expired one.
async function getWorkflowToken() {
  const tokenResponse=await fetch(url,{headers:{Authorization:"Bearer "+requestToken}});
  const tokenBody=await tokenResponse.json().catch(()=>({}));
  if(!tokenResponse.ok||!tokenBody.value) throw new Error("Could not obtain a fresh publishing workflow identity token.");
  return tokenBody.value;
}
// one step takes up to about a minute; Cloudflare itself allows 100 seconds
async function post(path,body,timeout=95_000) {
  const token=await getWorkflowToken();
  const headers={"Content-Type":"application/json",Authorization:"Bearer "+token};
  const response=await fetch(base+path,{method:"POST",headers,body:JSON.stringify(body),signal:AbortSignal.timeout(timeout)});
  const data=await response.json().catch(()=>({}));
  return {response,data};
}
const queued=await post("/api/neon-functions?name=blog-polish-queue",{count,year});
if(!queued.response.ok||queued.data.success!==true) throw new Error(queued.data.error||"Could not load the published-article queue ("+queued.response.status+").");
const articles=Array.isArray(queued.data.articles)?queued.data.articles:[];
console.log(articles.length+" published articles queued for incremental polishing.");
const result=stage("Polish published notes");
// Each attempt can spend AI quota, so give up early instead of hammering a provider that cannot answer.
const MAX_ERRORS=3, MAX_WAITS=4;
let outOfQuota=false,seen=0;
for(const article of articles) {
  if(Date.now()>deadline||outOfQuota) break;
  seen++;
  const name=article.title.slice(0,70);
  let settled=false,errors=0,waits=0,last="AI_BUSY: no time left in this run";
  // the server does one short step per request and keeps what is done, so a long note takes several requests
  for(let attempt=0;attempt<45&&Date.now()<deadline;attempt++) {
    try {
      const {response,data}=await post("/api/ai-polish",{id:article.id});
      if(response.status===401||response.status===403) {
        // every request carries a new token, so a refusal is worth another try before it counts as a fault
        last="HTTP "+response.status+" - "+(data.reason||data.status||"identity refused");
        if(++errors>=MAX_ERRORS) break;
        await pause(5000); continue;
      }
      if(data.reason==="quota_exhausted") {
        outOfQuota=true;last="quota_exhausted";console.log("AI quota is used up; stopping this run. Finished steps are kept.");break;
      }
      if(response.status===429||response.status===503) {
        last="AI_BUSY: "+(data.reason||"providers stayed busy");
        if(data.status==="failed") break; // this note failed several times; it comes back in a day
        if(++waits>MAX_WAITS) { outOfQuota=true;console.log("providers stayed busy; stopping this run.");break; }
        console.log("waiting for provider capacity: "+name);
        await pause(15000); continue;
      }
      if(response.status===404||data.status==="invalid") { last="held: no longer published";break; }
      if(!response.ok) throw new Error("HTTP "+response.status+(data.reason||data.error?" - "+(data.reason||data.error):""));
      if(data.status==="done") {
        if(data.verified===true) { settled=true;result.done();console.log("verified: "+name); }
        else last="held for review";
        break;
      }
      if(data.status==="failed") { last=data.reason||"failed";break; }
      if(data.status==="partial") { last="AI_BUSY: unfinished, continues next run";await pause(data.hiccup?15000:1200);continue; }
      last="busy: another review of this note is running";
      if(++waits>MAX_WAITS) break;
      await pause(8000);
    } catch(error) {
      last=String(error?.message||error);
      console.log("retrying "+name+": "+last.slice(0,220));
      if(++errors>=MAX_ERRORS) break;
      await pause(10000);
    }
  }
  if(!settled) console.log(result.miss(last)+": "+name+" ("+last.slice(0,160)+")");
}
console.log(JSON.stringify({queued:articles.length,...result.counts,remaining:Math.max(0,articles.length-seen)}));
result.finish();
