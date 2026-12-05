import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("assessment library outage state", () => {
  it("distinguishes failed queries from a successful empty result", () => {
    const page = fs.readFileSync("src/pages/PapersLibrary.tsx", "utf8");
    expect(page).toContain("if (result.error) throw result.error");
    expect(page).toContain("setLoadError(true)");
    expect(page).toContain("The assessment library could not be loaded");
    expect(page).toContain("Published assessments have not been deleted");
    expect(page).toContain("onClick={retryLoad}");
    expect(page).toContain('loading || loadError ? "—" : count');
    expect(page).toContain("disabled={loading || loadError}");
    expect(page).toContain("No matching assessments");
  });
});
