import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("papers library unavailable counts", () => {
  it("hides assessment-type counts and disables type filters during a load failure", () => {
    const page = fs.readFileSync("src/pages/PapersLibrary.tsx", "utf8");
    expect(page).toContain("disabled={loading || loadError}");
    expect(page).toContain("{loading || loadError ? \"—\" : count}");
    expect(page).toContain("The assessment library could not be loaded");
  });
});
