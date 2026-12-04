import { describe, expect, it } from "vitest";
import fs from "node:fs";

const generator = fs.readFileSync("api/_lib/generateContent.js", "utf8");
const contentReviewer = fs.readFileSync("supabase/functions/_shared/contentCheck.js", "utf8");
const adminWriter = fs.readFileSync("api/_lib/llm.js", "utf8");
const adminPage = fs.readFileSync("src/pages/Admin.tsx", "utf8");

describe("article publishing AI provider routing", () => {
  it("uses Groq-only drafting and keeps Cloudflare execution inside Supabase", () => {
    expect(generator).toContain("askGroqDraft(base");
    expect(generator).toContain("askGroqDraft(repairPrompt");
    expect(generator).not.toContain("askGeminiModel");
    expect(adminWriter).toContain("functions/v1/ompath-ai");
    expect(adminWriter).toContain('provider !== "auto" && used !== provider');
    expect(adminWriter).not.toContain("api.groq.com");
    expect(adminWriter).not.toContain("generativelanguage.googleapis.com");
    expect(adminWriter).not.toContain("api.x.ai");
  });

  it("uses Gemini-only independent clinical review", () => {
    expect(generator).toContain("checkContent({");
    expect(contentReviewer).toContain("askGeminiReview(buildCheckPrompt");
    expect(contentReviewer).not.toContain("askGroqModel");
    expect(contentReviewer).toContain("coveragePlan");
    expect(contentReviewer).toContain("Missing coverage:");
  });

  it("passes the administrator-selected category into the actual publishing endpoint", () => {
    expect(adminPage).toContain("type: 'article', category: categoryHint");
    expect(adminPage).toContain("generateArticle(notes, cat)");
    expect(adminPage).toContain("type: 'direct-article'");
  });
});
