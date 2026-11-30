import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("daily topic catalogue builder", () => {
  it("declares the topic limit as executable code, not inside a comment", () => {
    const source = readFileSync(new URL("../../scripts/topics/build-topics.mjs", import.meta.url), "utf8");
    expect(source).toMatch(/^const MAX_TOPICS = Number\(process\.env\.MAX_TOPICS \|\| 100000\);$/m);
    expect(source).not.toContain("\\nconst MAX_TOPICS");
  });
});
