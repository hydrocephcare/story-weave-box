import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("all-years papers library resilience", () => {
  it("bounds article, MCQ, essay and full-paper catalogue queries", () => {
    const page = fs.readFileSync("src/pages/PapersLibrary.tsx", "utf8");
    expect(page).toContain('import { withTimeout } from "@/lib/withTimeout"');
    expect(page).toContain("Assessment catalogue query timed out");
    expect(page).toContain("q.limit(1800)");
  });

  it("bounds MCQ catalogue and academic-year curriculum lookups", () => {
    const page = fs.readFileSync("src/pages/PapersLibrary.tsx", "utf8");
    expect(page).toContain('withTimeout((supabase as any).rpc("exam_catalog"');
    expect(page).toContain("withTimeout(getUnitsForYear(y)");
    expect(page).toContain("withTimeout(getSemestersForYear(y)");
  });
});
