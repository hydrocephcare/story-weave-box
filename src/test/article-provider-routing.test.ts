import { describe, expect, it } from "vitest";
import fs from "node:fs";

const generator = fs.readFileSync("api/_lib/generateContent.js", "utf8");
const aiProviders = fs.readFileSync("supabase/functions/_shared/topicAi.js", "utf8");
const contentReviewer = fs.readFileSync("supabase/functions/_shared/contentCheck.js", "utf8");
const legacyWriter = fs.readFileSync("api/_lib/llm.js", "utf8");
const adminPage = fs.readFileSync("src/pages/Admin.tsx", "utf8");

describe("article publishing AI provider separation", () => {
  it("uses separate Grok/Groq draft providers and Gemini only for independent article review", () => {
    const articleStart = generator.indexOf("async function generateReviewedArticle");
    const articleEnd = generator.indexOf("export default async function handler", articleStart);
    const articlePipeline = generator.slice(articleStart, articleEnd);
    expect(articlePipeline).toContain("askGrokModel(base");
    expect(articlePipeline).toContain("askGroqModel(base");
    expect(generator).toContain('generateReviewedArticle(messages,customTitle,env,blueprint,"groq")');
    expect(articlePipeline).toContain("const clinical=await checkContent");
    expect(articlePipeline).toContain("const revised=await askGeminiModel");
    expect(articlePipeline).not.toContain("askGeminiModel(base");
    expect(generator).toContain("askGroqModel(messages.map");
    const start = aiProviders.indexOf("export async function askGrokModel");
    const end = aiProviders.indexOf("export async function remoteProviderCall", start);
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
    expect(generator).toContain('generateReviewedArticle(messages,customTitle,env,blueprint,"groq")');
    expect(generator).not.toContain('generateReviewedArticle(messages,customTitle,env,blueprint,"gemini")');
    expect(contentReviewer).toContain("askGeminiModel(buildCheckPrompt({ title, kind, text: piece, coveragePlan })");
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
