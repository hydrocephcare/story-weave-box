import { describe, expect, it } from "vitest";
import { isScanReport } from "@/types/scan";
import { makeReport } from "./helpers";

describe("isScanReport", () => {
  it("accepts a complete report", () => {
    expect(isScanReport(makeReport())).toBe(true);
  });

  it("accepts a report with no findings", () => {
    expect(isScanReport(makeReport({ findings: [] }))).toBe(true);
  });

  it.each([null, undefined, "report", 42, []])("rejects non-object value %p", (value) => {
    expect(isScanReport(value)).toBe(false);
  });

  it("rejects an empty id", () => {
    expect(isScanReport(makeReport({ id: "  " }))).toBe(false);
  });

  it("rejects negative or fractional page counts", () => {
    expect(isScanReport(makeReport({ pagesChecked: -1 }))).toBe(false);
    expect(isScanReport(makeReport({ pagesChecked: 1.5 }))).toBe(false);
  });

  it("rejects an unknown severity", () => {
    const report = makeReport();
    (report.findings[0] as unknown as { severity: string }).severity = "critical";
    expect(isScanReport(report)).toBe(false);
  });

  it("rejects a finding missing its fix prompt", () => {
    const report = makeReport();
    delete (report.findings[0] as Partial<typeof report.findings[0]>).fixPrompt;
    expect(isScanReport(report)).toBe(false);
  });

  it("rejects non-string limitations", () => {
    expect(isScanReport({ ...makeReport(), limitations: [1] })).toBe(false);
  });
});
