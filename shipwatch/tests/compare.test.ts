import { describe, expect, it } from "vitest";
import { compareReports, findPreviousReport, siteKey } from "@/lib/compare";
import { makeFinding, makeReport } from "./helpers";

describe("siteKey", () => {
  it("ignores www, case and trailing slashes", () => {
    expect(siteKey("https://WWW.Demo.test/")).toBe(siteKey("https://demo.test"));
    expect(siteKey("https://demo.test/pricing/")).toBe("demo.test/pricing");
  });

  it("keeps different paths apart", () => {
    expect(siteKey("https://demo.test/a")).not.toBe(siteKey("https://demo.test/b"));
  });
});

describe("findPreviousReport", () => {
  const current = makeReport({ id: "now", createdAt: "2026-12-13T09:00:00.000Z" });

  it("returns the most recent earlier report for the same site", () => {
    const older = makeReport({ id: "old", createdAt: "2026-12-10T09:00:00.000Z" });
    const newer = makeReport({ id: "mid", url: "https://www.demo.test", createdAt: "2026-12-12T09:00:00.000Z" });
    expect(findPreviousReport(current, [current, older, newer])?.id).toBe("mid");
  });

  it("ignores later reports and other sites", () => {
    const later = makeReport({ id: "later", createdAt: "2026-12-14T09:00:00.000Z" });
    const other = makeReport({ id: "other", url: "https://other.test", createdAt: "2026-12-01T09:00:00.000Z" });
    expect(findPreviousReport(current, [later, other])).toBeNull();
  });
});

describe("compareReports", () => {
  it("matches findings by severity and title, not id", () => {
    const previous = makeReport({
      id: "p",
      findings: [makeFinding("a", "high", "Missing page title"), makeFinding("b", "medium", "Image missing alt text")],
    });
    const current = makeReport({
      id: "c",
      findings: [makeFinding("x", "medium", "Image  missing ALT text"), makeFinding("y", "low", "No meta description")],
    });
    const result = compareReports(current, previous);
    expect(result.resolvedFindings.map((f) => f.title)).toEqual(["Missing page title"]);
    expect(result.newFindings.map((f) => f.title)).toEqual(["No meta description"]);
    expect(result.unchangedCount).toBe(1);
  });

  it("treats a severity change as a new finding", () => {
    const previous = makeReport({ findings: [makeFinding("a", "low", "Slow page")] });
    const current = makeReport({ id: "c", findings: [makeFinding("b", "high", "Slow page")] });
    const result = compareReports(current, previous);
    expect(result.newFindings).toHaveLength(1);
    expect(result.resolvedFindings).toHaveLength(1);
  });
});
