import { beforeEach, describe, expect, it } from "vitest";
import { getFixedFindings, setFixedFindings } from "@/lib/progress";
import { deleteAllReports, deleteReport, getReport, listReports, saveReport } from "@/lib/storage";
import { installMemoryStorage, makeReport } from "./helpers";

let storage: Storage;

beforeEach(() => {
  storage = installMemoryStorage();
});

describe("report storage", () => {
  it("saves newest first and replaces a report with the same id", () => {
    expect(saveReport(makeReport({ id: "a" }))).toBe(true);
    expect(saveReport(makeReport({ id: "b" }))).toBe(true);
    expect(saveReport(makeReport({ id: "a", pagesChecked: 9 }))).toBe(true);
    expect(listReports().map((r) => r.id)).toEqual(["a", "b"]);
    expect(getReport("a")?.pagesChecked).toBe(9);
  });

  it("keeps at most 20 reports", () => {
    for (let i = 0; i < 25; i += 1) saveReport(makeReport({ id: `r${i}` }));
    const reports = listReports();
    expect(reports).toHaveLength(20);
    expect(reports[0].id).toBe("r24");
  });

  it("refuses invalid reports", () => {
    expect(saveReport({ ...makeReport(), id: "" })).toBe(false);
    expect(listReports()).toEqual([]);
  });

  it("survives corrupted storage", () => {
    storage.setItem("shipwatch.reports", "{not json");
    expect(listReports()).toEqual([]);
    storage.setItem("shipwatch.reports", JSON.stringify([makeReport({ id: "ok" }), { id: "broken" }]));
    expect(listReports().map((r) => r.id)).toEqual(["ok"]);
  });

  it("clears fix progress when a report is deleted", () => {
    saveReport(makeReport({ id: "a" }));
    setFixedFindings("a", ["f1"]);
    expect(getFixedFindings("a")).toEqual(["f1"]);
    expect(deleteReport("a")).toBe(true);
    expect(getFixedFindings("a")).toEqual([]);
  });

  it("clears all reports and all progress", () => {
    saveReport(makeReport({ id: "a" }));
    saveReport(makeReport({ id: "b" }));
    setFixedFindings("a", ["f1"]);
    setFixedFindings("b", ["f1"]);
    expect(deleteAllReports()).toBe(true);
    expect(listReports()).toEqual([]);
    expect(getFixedFindings("a")).toEqual([]);
    expect(getFixedFindings("b")).toEqual([]);
  });
});

describe("fix progress", () => {
  it("de-duplicates and removes the key when empty", () => {
    setFixedFindings("r", ["x", "x", "y"]);
    expect(getFixedFindings("r")).toEqual(["x", "y"]);
    setFixedFindings("r", []);
    expect(storage.getItem("shipwatch.fixed.r")).toBeNull();
  });
});
