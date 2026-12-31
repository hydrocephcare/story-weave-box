import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain script without types
import { DAILY, missed } from "../../scripts/workflows/overdue.mjs";

const at = ["05:00", "08:40", "12:50", "17:50"], t = (s: string) => Date.parse(`2026-12-31T${s}:00Z`);
const run = (created_at: string, status = "completed") => ({ created_at, status });

describe("daily jobs that GitHub skipped", () => {
  it("starts a job whose time passed without a run", () => {
    expect(missed(at, [run("2026-12-30T18:01:00Z")], t("10:00"))).toBe(t("08:40"));
    expect(missed(at, [run("2026-12-31T05:20:00Z")], t("10:00"))).toBe(t("08:40"));
  });
  it("leaves a job alone that ran, still runs, is only a little late or is long past", () => {
    expect(missed(at, [run("2026-12-31T09:30:00Z")], t("10:00"))).toBeNull();
    expect(missed(at, [run("2026-12-31T05:20:00Z", "in_progress")], t("10:00"))).toBeNull();
    expect(missed(at, [run("2026-12-31T05:20:00Z")], t("09:00"))).toBeNull();
    expect(missed(at, [], t("02:00"))).toBeNull();
  });
  it("looks back over midnight", () => expect(missed(["20:00"], [], Date.parse("2027-01-01T00:30:00Z"))).toBe(t("20:00")));
  it("knows the same times and inputs as the jobs themselves", () => {
    for (const [file, job] of Object.entries(DAILY) as [string, { at: string[]; inputs: Record<string, string> }][]) {
      const yml = readFileSync(`.github/workflows/${file}`, "utf8");
      for (const time of job.at) { const [h, m] = time.split(":").map(Number); expect(yml).toContain(`cron: "${m} ${h} * * *"`); }
      for (const name of Object.keys(job.inputs)) expect(yml).toMatch(new RegExp(`^      ${name}:`, "m"));
    }
    const desk = readFileSync(".github/workflows/news-desk.yml", "utf8");
    expect(desk).toContain("actions: write"); expect(desk).toContain("scripts/workflows/overdue.mjs");
  });
});
