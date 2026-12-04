import { describe, expect, it } from "vitest";
import fs from "node:fs";

const admin = fs.readFileSync("src/pages/Admin.tsx", "utf8");

describe("admin generation never forwards stored provider credentials", () => {
  it("does not include Gemini key values in generation request bodies", () => {
    const generationLines = admin.split("\n").filter((line) =>
      /body:\s*\{/.test(line) && /type:\s*['"](?:article|flashcards|mcqs|categorize|direct-article|direct-mcqs|direct-flashcards)['"]/.test(line)
    );
    expect(generationLines.length).toBeGreaterThan(0);
    expect(generationLines.some((line) => /\bgeminiKeys?\b/.test(line))).toBe(false);
  });

  it("does not pass provider credentials into the raw-content formatter", () => {
    expect(admin).toContain("<RawContentTab />");
    expect(admin).toContain("function RawContentTab()");
    expect(admin).not.toContain("<RawContentTab geminiKey=");
  });

  it("retains existing stored settings but labels them as legacy", () => {
    expect(admin).toContain('getSetting("gemini_api_keys")');
    expect(admin).toContain('saveSetting("gemini_api_keys"');
    expect(admin).toContain("Legacy compatibility settings are retained here");
    expect(admin).not.toContain("const [geminiKey, setGeminiKey]");
    expect(admin).not.toContain("const [geminiKeysAll");
  });
});
