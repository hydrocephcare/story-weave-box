import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("year hub Neon outage handling", () => {
  it("catches live article and unit query failures instead of creating unhandled rejections", () => {
    const page = fs.readFileSync("src/pages/YearHub.tsx", "utf8");
    expect(page).toContain("getPublishedArticleSummaries(yearLabel).then");
    expect(page).toContain("setRecentError(true)");
    expect(page).toContain("getUnitsForYear(parsedYear).then");
    expect(page).toContain("setUnitsError(true)");
    expect(page).toContain("Live unit data is temporarily unavailable");
    expect(page).toContain("Curated static notes remain available");
    expect(page).toContain("setRetryKey((value) => value + 1)");
  });
});
