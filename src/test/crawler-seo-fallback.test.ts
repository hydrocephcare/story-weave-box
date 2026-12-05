import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("crawler metadata resilience", () => {
  it("falls back to the application shell when Neon metadata reads fail", () => {
    const middleware = fs.readFileSync("functions/_middleware.ts", "utf8");
    expect(middleware).toContain('ogError.startsWith("NEON_")');
    expect(middleware).toContain('headers.set("x-ompath-seo-fallback", "spa-shell")');
    expect(middleware).toContain("const fallback = await context.next()");
  });

  it("preserves the distinct 2019 OSCE bank and image-stations resource", () => {
    const middleware = fs.readFileSync("functions/_middleware.ts", "utf8");
    const app = fs.readFileSync("src/App.tsx", "utf8");
    const home = fs.readFileSync("src/pages/Index.tsx", "utf8");
    expect(middleware).not.toContain('path === "/clinical/osce-2019"');
    expect(app).toContain('path="/clinical/osce-2019"');
    expect(app).toContain('path="/clinical/osce-stations"');
    expect(home).toContain('to: "/clinical/osce-2019"');
    expect(home).toContain('to: "/clinical/osce-stations"');
  });

  it("limits the fallback to crawler metadata responses, not visitor requests", () => {
    const middleware = fs.readFileSync("functions/_middleware.ts", "utf8");
    expect(middleware).toContain("if (!bot || url.searchParams.has");
    expect(middleware).toContain("const rendered = await mainOgMeta");
  });
});
