import { describe, expect, it } from "vitest";
import { canPull, fullScreen, isOlder, tabOf } from "@/lib/phoneApp";
import { backToApp } from "../../functions/_lib/appReturn";

describe("the Android app", () => {
  it("knows an older version", () => {
    expect(isOlder("2.0.0", "2.0.1")).toBe(true);
    expect(isOlder("2.0.10", "2.0.9")).toBe(false);
    expect(isOlder("1.0.17.4", "2.0.0")).toBe(true);
    expect(isOlder("2.0.0", "2.0.0")).toBe(false);
  });
  it("puts pages under the right tab", () => {
    expect(["/", "/blog/x", "/topic/gout", "/mcqs/a", "/practice", "/contributed/a", "/papers", "/me", "/login"].map(tabOf)).toEqual(["home", "notes", "notes", "practice", "practice", "papers", "papers", "me", "me"]);
  });
  it("hides the tabs in an exam and never reloads a page of questions", () => {
    expect(fullScreen("/exams/a/start")).toBe(true);
    expect(fullScreen("/exams/a")).toBe(false);
    expect(canPull("/")).toBe(true);
    expect(canPull("/mcqs/a")).toBe(false);
  });
  it("hands only the one-time key back to the app", async () => {
    const html = await backToApp(new URL('https://www.ompathstudy.com/auth/callback?app_return=1&neon_auth_session_verifier=ab%22%3Cx&next=//evil.example')).text();
    expect(html).toContain("ompathstudy://auth/callback?neon_auth_session_verifier=ab%22%3Cx");
    expect(html).not.toContain("evil");
  });
});

describe("saving the app for use without internet", () => {
  it("keeps the site's own files and public lists, never sign-in or other sites", async () => {
    const { worthSaving } = await import("@/app/keepOffline");
    const o = "https://www.ompathstudy.com";
    for (const p of ["/assets/Blog-1.js", "/api/data-cache/articles?x=1", "/api/site-data?rpc=category_counts", "/photos/a.webp"]) expect(worthSaving(o + p, o), p).toBe(true);
    for (const u of [o + "/api/paystack", o + "/api/neon-functions", o + "/login", "https://x.neonauth.aws.neon.tech/neondb/auth/get-session", "https://evil.example/assets/a.js", "nonsense"]) expect(worthSaving(u, o), u).toBe(false);
  });
  it("saves the page behind every tab", async () => {
    const fs = await import("node:fs");
    const app = fs.readFileSync("src/App.tsx", "utf8"), keep = fs.readFileSync("src/app/keepOffline.ts", "utf8");
    for (const tab of ["/blog", "/papers", "/mcqs", "/practice", "/me"]) {
      const element = app.split("\n").find((l) => l.includes(`path="${tab}"`))!;
      const page = [...element.matchAll(/<([A-Z]\w+)/g)].map((m) => m[1]).find((n) => !["Route", "RailLayout", "Navigate"].includes(n))!;
      expect(keep, tab).toMatch(new RegExp(`/${page}"`));
    }
  });
  it("uses the same store name as the service worker", async () => {
    const fs = await import("node:fs");
    const name = /CACHE_NAME = "([^"]+)"/.exec(fs.readFileSync("public/sw.js", "utf8"))![1];
    expect(fs.readFileSync("src/app/keepOffline.ts", "utf8")).toContain(`"${name}"`);
  });
});
