import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("crawler metadata resilience", () => {
  it("falls back to the application shell when Neon metadata reads fail", () => {
    const middleware = fs.readFileSync("functions/_middleware.ts", "utf8");
    expect(middleware).toContain('ogError.startsWith("NEON_")');
    expect(middleware).toContain('headers.set("x-ompath-seo-fallback", "spa-shell")');
    expect(middleware).toContain("const fallback = await context.next()");
  });

  it("keeps the OSCE legacy URL on one canonical page", () => {
    const middleware = fs.readFileSync("functions/_middleware.ts", "utf8");
    expect(middleware).toContain('path === "/clinical/osce-2019"');
    expect(middleware).toContain('"/clinical/osce-stations"');
    expect(middleware).toContain("), 301)");
    const home = fs.readFileSync("src/pages/Index.tsx", "utf8");
    expect(home).not.toContain('to: "/clinical/osce-2019"');
    expect(home).toContain('to: "/clinical/osce-stations"');
  });

  it("limits the fallback to crawler metadata responses, not visitor requests", () => {
    const middleware = fs.readFileSync("functions/_middleware.ts", "utf8");
    expect(middleware).toContain("if (!bot || url.searchParams.has");
    expect(middleware).toContain("const rendered = await mainOgMeta");
  });
});
