import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Cloudflare Pages runtime", () => {
  it("has Pages Function entrypoints for the production API routes", () => {
    const required = [
      "functions/api/ai.js",
      "functions/api/ai-polish.js",
      "functions/api/neon-functions.js",
      "functions/api/paystack-webhook.js",
      "api/_lib/onekitty.js",
      "api/_lib/blogPolishAuth.js",
      "api/_lib/blogPolishQueue.js",
      "scripts/blogs/polish-runner.mjs",
      "functions/api/note-card.js",
      "functions/api/source-pdf.js",
      "functions/api/sitemap-index.js",
      "functions/api/sitemap.js",
      "functions/_middleware.ts",
      "functions/stories-sitemap.xml.ts",
    ];
    for (const path of required) expect(fs.existsSync(path), path).toBe(true);
  });

  it("uses Cloudflare Pages without a Vercel deployment configuration", () => {
    expect(fs.existsSync("vercel.json")).toBe(false);
    expect(fs.existsSync("functions/_lib/vercel-adapter.js")).toBe(false);
    expect(fs.existsSync("functions/_lib/cloudflare-pages-handler.js")).toBe(true);
    const source = fs.readFileSync("functions/_lib/cloudflare-pages-handler.js", "utf8");
    expect(source).toContain("runCloudflarePagesHandler");
    expect(source).toContain("request.arrayBuffer()");
    expect(source).toContain("does not invoke or depend on Vercel");
  });

  it("dispatches the AI endpoints from the root middleware so a route manifest cannot 404 them", () => {
    const middleware = fs.readFileSync("functions/_middleware.ts", "utf8");
    // The topic pages poll POST /api/ai?task=topic; it must stay reachable even if
    // the Pages route manifest or a nested matcher omits functions/api/ai.js.
    expect(middleware).toContain('path === "/api/ai"');
    expect(middleware).toContain('path === "/api/topic-write"');
  });
});
