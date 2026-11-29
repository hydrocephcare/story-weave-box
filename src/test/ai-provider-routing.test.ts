import { describe, expect, it } from "vitest";
import fs from "node:fs";

const maintenance = fs.readFileSync("api/_lib/topicMaintenance.js", "utf8");
const exams = fs.readFileSync("api/_lib/generateExam.js", "utf8");
const mcqHardener = fs.readFileSync("supabase/functions/_shared/aiChat.js", "utf8");
const deepGenerator = fs.readFileSync("supabase/functions/_shared/topicAi.js", "utf8");
const aiGateway = fs.readFileSync("supabase/functions/ompath-ai/index.ts", "utf8");
const searchPredictionMigration = fs.readFileSync("neon/migrations/20261129191000_make_search_prediction_free.sql", "utf8");
const pageStudy = fs.readFileSync("api/_lib/pageStudy.js", "utf8");

describe("medical content provider separation", () => {
  it("uses Groq for topic-maintenance drafts and reserves Gemini for independent checks", () => {
    expect(maintenance).toContain("askGroqModel");
    expect(maintenance).not.toContain("askModel(");
    expect(maintenance).toContain("checkContent(");
  });

  it("uses Groq for MCQ hardening and deep-note drafts, with Gemini reserved for review", () => {
    expect(mcqHardener).toContain("askGroqModel");
    expect(mcqHardener).not.toContain("askModel(");
    const deepStart = deepGenerator.indexOf("export async function generateDeepNotes");
    const deepEnd = deepGenerator.indexOf("export async function generateDeepWithFallback", deepStart);
    const deepPipeline = deepGenerator.slice(deepStart, deepEnd);
    const deepGuard = deepGenerator.slice(deepEnd, deepGenerator.indexOf("export function extractJson", deepEnd));
    expect(deepPipeline).toContain("askGroqModel");
    expect(deepPipeline).not.toContain("askModel(");
    expect(deepGuard).toContain('providerKeys(env, "GROQ").length');
    expect(deepGuard).toContain("numbered");
    expect(deepGuard).toContain("env });");
    expect(deepGuard).toContain("Gemini is reserved for independent verification");
  });



  it("uses the central AI gateway as the sole entitlement consumer for page-study generation", () => {
    expect(pageStudy).toContain("supabaseAiEnv(req, { feature })");
    expect(pageStudy).toContain("env.OMPATH_SUPABASE_AI_TOKEN");
    expect(pageStudy).not.toContain("consumeEntitlement");
    expect(pageStudy).not.toContain("./entitlements.js");
    expect(pageStudy).toContain("status === 402");
    expect(pageStudy).toContain("upgrade_required: true");
    expect(pageStudy).toContain("status === 503");
  });

  it("keeps lightweight search prediction free without consuming a generation allowance", () => {
    expect(searchPredictionMigration).toContain("p_feature = 'search_prediction'");
    expect(searchPredictionMigration).toContain("'reason', 'feature_free'");
    expect(searchPredictionMigration).toContain("'unlimited', true");
  });

  it("allows essay generation and recognises numbered provider-key slots in the central gateway", () => {
    expect(aiGateway).toContain('"ai_essay_generation"');
    expect(aiGateway).toContain('providerKeys(env,"GROQ").length');
    expect(aiGateway).toContain('providerKeys(env,"GEMINI").length');
    expect(aiGateway).not.toContain('if(!env.GROQ_API_KEYS&&!env.GROQ_API_KEY&&!env.GEMINI_API_KEYS&&!env.GEMINI_API_KEY&&!env.GROQ_API_KEYS_EXTRA)');
  });

  it("runs page-study flashcard drafting and Gemini review in one metered gateway request", () => {
    expect(pageStudy).toContain("askReviewedModel");
    expect(pageStudy).not.toContain("askGeminiModel");
    expect(aiGateway).toContain('body.task==="reviewed_provider_call"');
    const start = aiGateway.indexOf('if(body.task==="reviewed_provider_call")');
    const end = aiGateway.indexOf('if(body.task==="provider_call")', start);
    const reviewedTask = aiGateway.slice(start, end);
    expect((reviewedTask.match(/entitlement\(token,feature\)/g) || []).length).toBe(1);
    expect(reviewedTask).toContain("askGroqModel(prompt,options)");
    expect(reviewedTask).toContain("askGeminiModel(reviewPrompt");
    expect(reviewedTask).toContain('providerKeys(env,"GROQ")');
    expect(reviewedTask).toContain('providerKeys(env,"GEMINI")');
    expect(reviewedTask.indexOf("providerKeys") < reviewedTask.indexOf("entitlement(token,feature)")).toBe(true);
  });

  it("checks provider availability before consuming user AI allowances", () => {
    const start = aiGateway.indexOf('if(body.task==="provider_call")');
    const end = aiGateway.indexOf('if(body.task==="provider_status")', start);
    const providerTask = aiGateway.slice(start, end);
    expect(providerTask).toContain("provider_not_configured");
    expect(providerTask.indexOf("provider_not_configured") < providerTask.indexOf("entitlement(userToken,feature)")).toBe(true);
  });

  it("uses Groq for weekly exam drafts and retains Gemini as the independent examiner", () => {
    expect(exams).toContain("askGroqModel");
    expect(exams).not.toContain("askModel(");
    expect(exams).toContain("askGeminiModel");
    expect(exams).toContain("reviewEssayPaper");
  });
});
