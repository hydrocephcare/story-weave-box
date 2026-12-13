import { describe, expect, it } from "vitest";
import { reportFileName, reportToMarkdown, sortFindings } from "@/lib/reportExport";
import { makeFinding, makeReport } from "./helpers";

describe("sortFindings", () => {
  it("orders by severity without changing the report", () => {
    const report = makeReport({
      findings: [makeFinding("1", "info", "I"), makeFinding("2", "high", "H"), makeFinding("3", "low", "L"), makeFinding("4", "medium", "M")],
    });
    expect(sortFindings(report).map((f) => f.title)).toEqual(["H", "M", "L", "I"]);
    expect(report.findings[0].title).toBe("I");
  });
});

describe("reportToMarkdown", () => {
  it("includes findings, prompts and limitations", () => {
    const markdown = reportToMarkdown(makeReport());
    expect(markdown).toContain("# ShipWatch report: https://demo.test/");
    expect(markdown).toContain("[HIGH] Missing page title");
    expect(markdown).toContain("fix Missing page title");
    expect(markdown).toContain("Basic checks only.");
  });

  it("labels example data", () => {
    expect(reportToMarkdown(makeReport(), { isExample: true })).toContain("EXAMPLE DATA");
  });

  it("explains an empty result", () => {
    expect(reportToMarkdown(makeReport({ findings: [] }))).toContain("does not mean the site is error-free");
  });
});

describe("reportFileName", () => {
  it("uses the host and date", () => {
    expect(reportFileName(makeReport())).toBe("shipwatch-demo.test-2026-12-13.md");
  });

  it("falls back safely for bad values", () => {
    expect(reportFileName(makeReport({ url: "not a url", createdAt: "bad" }))).toBe("shipwatch-site-report.md");
  });
});
