import { describe, expect, it } from "vitest";
import fs from "node:fs";

const generator = fs.readFileSync("api/_lib/generateExam.js", "utf8");

describe("weekly exam written-paper publication gate", () => {
  it("requires an independent Gemini review before inserting or publishing essays", () => {
    const reviewAt = generator.indexOf("reviewEssayPaper({ unit, essays, env: aiEnv })");
    const insertAt = generator.indexOf("INSERT INTO public.essays");
    const publishAt = generator.indexOf("UPDATE public.essays SET published=true");
    expect(reviewAt).toBeGreaterThan(-1);
    expect(reviewAt).toBeLessThan(insertAt);
    expect(reviewAt).toBeLessThan(publishAt);
    expect(generator).toContain("written paper did not pass independent Gemini clinical review");
  });
});
