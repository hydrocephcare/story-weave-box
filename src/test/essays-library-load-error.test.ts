import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("essay library outage state", () => {
  it("does not present failed essay queries as an empty published library", () => {
    const page = fs.readFileSync("src/pages/Essays.tsx", "utf8");
    expect(page).toContain("if (error) throw error");
    expect(page).toContain("setLoadError(true)");
    expect(page).toContain("The essay library could not be loaded");
    expect(page).toContain("Published written questions have not been deleted");
    expect(page).toContain("onClick={retryLoad}");
    expect(page).toContain("No essays yet for this selection");
  });
});
