import { describe, expect, it } from "vitest";
import fs from "node:fs";

const generator = fs.readFileSync("api/_lib/generateContent.js", "utf8");
const aiProviders = fs.readFileSync("supabase/functions/_shared/topicAi.js", "utf8");
const contentReviewer = fs.readFileSync("supabase/functions/_shared/contentCheck.js", "utf8");
const legacyWriter = fs.readFileSync("api/_lib/llm.js", "utf8");
const adminPage = fs.readFileSync("src/pages/Admin.tsx", "utf8");

describe("article publishing AI provider separation", () => {
  it("uses xAI Grok for the initial article draft, never Groq", () => {
    expect(generator).toContain("askGrokModel(base");
    expect(generator).not.toContain("askGroqModel");
    const start = aiProviders.indexOf("export async function askGrokModel");
    const end = aiProviders.indexOf("export async function askGeminiModel", start);
    const grokImplementation = aiProviders.slice(start, end);
    expect(grokImplementation).toContain("env.XAI_API_KEYS");
    expect(grokImplementation).not.toContain("GROQ_API_KEYS");
    expect(grokImplementation).not.toContain("GROK_API_KEYS");
    expect(legacyWriter).toContain('remoteProviderCall("grok"');
    expect(legacyWriter).toContain('remoteProviderCall("gemini"');
  });

  it("uses Gemini to review, repair and format the article", () => {
    expect(generator).toContain("checkContent({");
    expect(generator).toContain("askGeminiModel(repairPrompt");
    expect(generator).toContain("askGeminiModel(base");
    expect(generator).toContain('generateReviewedArticle(messages,customTitle,env,blueprint,"gemini")');
    expect(contentReviewer).toContain("buildCheckPrompt({ title, kind, text: piece, coveragePlan });");
    expect(contentReviewer).toContain("askGeminiModel(prompt");
    expect(contentReviewer).toContain("coveragePlan");
    expect(contentReviewer).toContain("Missing coverage:");
    expect(generator).toContain("coveragePlan:formatArticleBlueprint(blueprint)");
  });

  it("passes the administrator-selected category into the actual publishing endpoint", () => {
    expect(adminPage).toContain("type: 'article', category: categoryHint");
    expect(adminPage).toContain("generateArticle(notes, cat)");
    expect(adminPage).toContain("type: 'direct-article'");
  });
});
