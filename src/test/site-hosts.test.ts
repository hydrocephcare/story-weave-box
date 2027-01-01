import { describe, expect, it } from "vitest";
import { onRequest } from "../../functions/_middleware";
import { SITES, addressOf, elsewhere, onlyHere, rehome, siteOf, siteOfHost } from "@/lib/hosts.js";
import { fullAddress } from "@/components/SiteLinks";
import { HEALTH_PATHS } from "@/health/serverText.js";
import sections from "@/data/sections.json";

const ask = (url: string, headers: Record<string, string> = {}, body = "app", type = "text/html") => onRequest({ request: new Request(url, { headers }), next: async () => new Response(body, { headers: { "content-type": type } }), env: {}, waitUntil: () => undefined } as never) as Promise<Response>;
const HEALTH = "https://health.ompathstudy.com", COURSES = "https://courses.ompathstudy.com", MAIN = "https://www.ompathstudy.com";

describe("one app at three addresses", () => {
  it("gives every page one home", () => {
    for (const p of HEALTH_PATHS) expect(siteOf(p), p).toBe("health");
    for (const p of ["/news", "/news/x", "/questions/y", "/maswali"]) expect(siteOf(p), p).toBe("health");
    for (const s of sections) expect(siteOf(`/${s.slug}/papers/z`), s.slug).toBe(s.slug === "dental" ? "study" : "courses");
    for (const p of ["/", "/topic/asthma", "/mcqs", "/stories", "/healthy", "/item", "/medicines.json", "/friend-zone"]) expect(siteOf(p), p).toBe("study");
    expect(siteOfHost("HEALTH.ompathstudy.com")).toBe("health"); expect(siteOfHost("abc.ompathstudy-main.pages.dev")).toBeNull();
    expect(addressOf("/health")).toBe(`${HEALTH}/`); expect(addressOf("/topic/asthma")).toBe(`${MAIN}/topic/asthma`);
  });
  it("never sends a reader in a circle", () => {
    const paths = ["/", "/health", "/courses", "/it", "/it/papers", "/news", "/news/a?b=1", "/mcqs", "/first-aid", "/login", "/nothing-here", "/pulse", "/opportunities/kenya"];
    for (const start of ["study", "health", "courses", "pulse"] as const) for (const p of paths) {
      const to = elsewhere(start, p.split("?")[0], p.includes("?") ? "?b=1" : ""); if (!to) continue;
      const u = new URL(to), site = siteOfHost(u.host)!; expect(elsewhere(site, u.pathname, u.search), `${start} ${p}`).toBeNull();
    }
    expect(elsewhere(null, "/health")).toBeNull();
  });
  it("puts the right address on links, sitemaps and pages", () => {
    const page = rehome(`<html><body><a href="/topic/a">a</a> <a href="/questions/b">b</a> <a href="/">home</a> <a class="x" href="https://www.ompathstudy.com/it">it</a></body></html>`, "health");
    expect(page).toContain(`href="${MAIN}/topic/a"`); expect(page).toContain('href="/questions/b"'); expect(page).toContain(`href="${MAIN}/"`); expect(page).toContain(`href="${COURSES}/it"`);
    const map = `<urlset><url><loc>${MAIN}/news/a</loc></url><url><loc>${MAIN}/stories/b</loc></url></urlset>`;
    expect(onlyHere(map, "health")).toBe(`<urlset><url><loc>${HEALTH}/news/a</loc></url></urlset>`); expect(onlyHere(map, "study")).toBe(`<urlset><url><loc>${MAIN}/stories/b</loc></url></urlset>`);
  });
  it("moves old addresses for good, on the server and in the page", async () => {
    for (const [from, to] of [[`${MAIN}/first-aid`, `${HEALTH}/first-aid`], [`${MAIN}/health`, `${HEALTH}/`], [`${MAIN}/business/papers?year=2024`, `${COURSES}/business/papers?year=2024`], [`${HEALTH}/mcqs`, `${MAIN}/mcqs`], [`${HEALTH}/health`, `${HEALTH}/`], [`${MAIN}/questions-sitemap.xml`, `${HEALTH}/questions-sitemap.xml`]]) {
      const r = await ask(from); expect(r.status, from).toBe(301); expect(r.headers.get("location"), from).toBe(to);
    }
    expect(fullAddress("study", new URL(`${MAIN}/first-aid#burn`))).toBe(`${HEALTH}/first-aid#burn`); expect(fullAddress("health", new URL(`${HEALTH}/first-aid`))).toBeNull(); expect(fullAddress(null, new URL(`${MAIN}/first-aid`))).toBeNull();
  });
  it("leaves the Android app, previews and data requests alone", async () => {
    expect((await ask(`${MAIN}/first-aid`, { "user-agent": "Mozilla OmpathApp/2.0" })).status).toBe(200);
    expect((await ask("https://x.ompathstudy-main.pages.dev/first-aid")).status).toBe(200);
    expect((await ask(`${HEALTH}/api/anything`)).status).not.toBe(301);
  });
  it("knows the site from the header of the Worker and gives each one its own robots and sitemap", async () => {
    const at = { "x-ompath-site": "health" }, base = "https://ompathstudy-main.pages.dev";
    expect((await ask(`${base}/mcqs`, at)).headers.get("location")).toBe(`${MAIN}/mcqs`); expect((await ask(`${base}/`, at)).status).toBe(200);
    const robots = await (await ask(`${base}/robots.txt`, at, `User-agent: *\nAllow: /\nSitemap: ${MAIN}/sitemap.xml\n`, "text/plain")).text();
    expect(robots.match(/Sitemap:/g)).toHaveLength(1); expect(robots).toContain(`${HEALTH}/sitemap.xml`);
    expect(await (await ask(`${base}/sitemap.xml`, { "x-ompath-site": "courses" })).text()).toContain(`${COURSES}/it-sitemap.xml`);
    expect((await ask(`${base}/mcqs`, { "x-ompath-site": "toString" })).status).toBe(200);
    expect(Object.keys(SITES)).toEqual(["health", "courses", "pulse"]);
  });
});
