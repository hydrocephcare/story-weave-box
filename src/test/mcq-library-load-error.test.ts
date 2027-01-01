import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("MCQ library catalogue failure state", () => {
  it("does not present a failed catalogue request as an empty year", () => {
    const page = fs.readFileSync("src/pages/McqHub.tsx", "utf8");
    expect(page).toContain("setLoadError(true)");
    expect(page).toContain("The MCQ catalogue could not be loaded");
    expect(page).toContain("Your question banks have not been removed");
    expect(page).toContain("rows === null ? \"…\" : loadError ? \"—\" : yearCount(y)");
    expect(page).toContain("onClick={retryCatalog}");
    expect(page).toContain("No MCQs{year ? ` for Year ${year}` : \"\"} yet");
  });
});
