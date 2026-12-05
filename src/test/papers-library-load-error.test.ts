import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("assessment library data failure state", () => {
  it("does not turn failed resource queries into a false empty-library message", () => {
    const page = fs.readFileSync("src/pages/PapersLibrary.tsx", "utf8");
    expect(page).toContain("if (error) throw error");
    expect(page).toContain("setLoadError(true)");
    expect(page).toContain("The assessment library could not be loaded");
    expect(page).toContain("Published assessments have not been deleted");
    expect(page).toContain("onClick={retryLoad}");
    expect(page).toContain("No matching assessments");
  });
});
