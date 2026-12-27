// stories.ompathstudy.com moved to the main site for good on 27 Dec 2026. Every page forwards to the same address on www.
// stories.ompathstudy.com belongs to the Cloudflare Pages project "stories-platform", so this file is published there as _worker.js (27 Dec 2026).
// Before that this Worker did the opposite, on the routes /stories*, /finalists* and /share-your-story* of the main site (version 88fc634b-fbbf-4a5d-9dc8-d2edee852da9).
export default {
  fetch(request) {
    const url = new URL(request.url);
    if ((request.method !== "GET" && request.method !== "HEAD") || url.pathname.startsWith("/api/")) return fetch(request);
    const path = url.pathname === "/" ? "/stories" : url.pathname;
    return new Response(null, { status: 301, headers: { location: `https://www.ompathstudy.com${path}${url.search}`, "cache-control": "public, max-age=3600" } });
  },
};
