import { describe, expect, it } from "vitest";
import fs from "node:fs";

const generator = fs.readFileSync("api/_lib/generateContent.js", "utf8");
const contentReviewer = fs.readFileSync("supabase/functions/_shared/contentCheck.js", "utf8");
const legacyWriter = fs.readFileSync("api/_lib/llm.js", "utf8");
const adminPage = fs.readFileSync("src/pages/Admin.tsx", "utf8");

describe("article publishing AI provider routing", () => {
  it("uses Groq as the primary article writer and supports Gemini fallback", () => {
    expect(generator).toContain("askGroqModel(base");
    expect(generator).not.toContain("askGrokModel");
    expect(generator).toContain("askModel(prompt");
    expect(legacyWriter).toContain("const primary = opt.prefer === \"gemini\" ? viaGemini : viaGroq");
    expect(legacyWriter).toContain("const secondary = primary === viaGroq ? viaGemini : viaGroq");
  });

  it("uses Gemini for independent clinical review with provider fallback available", () => {
    expect(generator).toContain("checkContent({");
    expect(generator).toContain("askGeminiModel(repairPrompt");
    expect(contentReviewer).toContain("askGeminiModel(buildCheckPrompt");
    expect(contentReviewer).toContain("coveragePlan");
    expect(contentReviewer).toContain("Missing coverage:");
  });

  it("passes the administrator-selected category into the actual publishing endpoint", () => {
    expect(adminPage).toContain("type: 'article', category: categoryHint");
    expect(adminPage).toContain("generateArticle(notes, cat)");
    expect(adminPage).toContain("type: 'direct-article'");
  });
});
