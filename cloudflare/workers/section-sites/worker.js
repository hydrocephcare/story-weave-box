// health., courses. and pulse.ompathstudy.com. They show the same Pages project as the main site; the header tells it which site is asked for (functions/_middleware.ts).
const ORIGIN = "https://ompathstudy-main.pages.dev";
const SITES = { "health.ompathstudy.com": "health", "courses.ompathstudy.com": "courses", "pulse.ompathstudy.com": "pulse" };
export default {
  async fetch(request) {
    const url = new URL(request.url), site = SITES[url.hostname];
    if (!site) return new Response("Not found", { status: 404 });
    if (url.protocol === "http:") { url.protocol = "https:"; return Response.redirect(url.toString(), 301); }
    const headers = new Headers(request.headers);
    headers.set("x-ompath-site", site);
    headers.set("x-ompath-visitor", request.headers.get("cf-connecting-ip") || "");
    const answer = await fetch(ORIGIN + url.pathname + url.search, { method: request.method, headers, body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body, redirect: "manual" });
    const to = answer.headers.get("location");
    if (!to || !to.startsWith(ORIGIN)) return answer;
    const out = new Response(answer.body, answer);
    out.headers.set("location", `https://${url.hostname}${to.slice(ORIGIN.length) || "/"}`);
    return out;
  },
};
