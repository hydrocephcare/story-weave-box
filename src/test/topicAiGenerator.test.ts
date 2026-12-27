import { describe, expect, it, vi } from "vitest";
import { askGeminiModel, askGroqModel, askModel as askSharedModel, askGroqDraft, askGeminiReview, buildPrompt, generateReviewedTopicPage, providerKeys, sanitizePage, topicAiCore, kindOf } from "../../supabase/functions/_shared/topicAi.js";
import { askModel as askGatewayModel, sanitizePage as sanitizeGatewayPage, kindOf as gatewayKindOf } from "../../supabase/functions/ompath-ai/topicAi.js";
const sectionNames = ["Relevant anatomy, histology and physiology","Definition and classification","Causes and risk factors","Pathogenesis and molecular mechanisms","Pathology: gross and microscopic features","Clinical presentation","Bedside history and examination","Differential diagnosis","Investigations and interpretation","Severity and staging","Management principles","Pharmacology and systemic treatment","Complications and red flags","Follow-up and prevention","Special populations","Where results can mislead"];
const makePage = (title: string, subject: string, count = 16) => {
  const explanation = Array.from({ length: 8 }, (_, i) => title + " clinical detail " + (i + 1) + " explains the mechanism, clinical significance, diagnostic reasoning and management implications in an accurate, evidence-based way.").join(" ");
  return {
    medical: true, title, subject, clinicalScope: title + " in the stated clinical context.",
    summary: title + " is a medical topic that requires understanding of mechanisms, clinical presentation, diagnosis and appropriate management. This overview explains the subject for the public and medical learners.",
    sections: Array.from({ length: count }, (_, i) => ({ h: sectionNames[i] || ("Clinical consideration " + (i + 1)), p: explanation, b: ["Recognise the relevant clinical pattern and explain why it occurs.", "Interpret findings in the context of the whole patient and available resources.", "Connect the underlying physiology to the observed clinical features.", "Explain how the evidence changes the investigation or management plan."] })),
    whenToSeekHelp: ["Seek urgent clinical assessment when severe or rapidly worsening symptoms occur."],
    faq: [{ q: "What is the central point?", a: "Understand the mechanism, clinical features and evidence-based management." }, { q: "How is it assessed?", a: "Use history, examination and appropriately selected investigations." }, { q: "What should be remembered?", a: "Interpret each finding in its clinical context." }],
    exam: Array.from({ length: 10 }, (_, i) => "Examiner question " + (i + 1) + " — explain the reasoning, interpretation and management implications."),
    mcqs: Array.from({ length: 8 }, (_, i) => ({ q: "Clinical single-best-answer question " + (i + 1) + " about " + title, o: ["Option A", "Option B", "Option C", "Option D", "Option E"], a: i % 5, e: "This is the correct answer because it follows the established clinical mechanism and evidence." })),
    saqs: Array.from({ length: 3 }, (_, i) => ({ q: "Short-answer question " + (i + 1) + " about " + title, marks: 5, answer: "A structured model answer explaining the definition, relevant mechanism, clinical features and appropriate management in sufficient detail." })),
    essays: [{ q: "Discuss " + title + " comprehensively.", marks: 20, answer: ("A comprehensive model essay covering definition, epidemiology, causes, mechanisms, clinical presentation, investigations, management, complications and follow-up." + " ").repeat(12).trim() }],
    related: ["Related clinical topic", "Relevant physiology"],
  };
};


describe("remote AI gateway JSON compatibility", () => {
  it("adds the JSON instruction before sending a structured Groq request through the gateway", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ text: '{"ok":true}', model: "groq-test" }), {
      status: 200, headers: { "Content-Type": "application/json" },
    }));
    const result = await askGroqModel("Create a structured medical topic payload", {
      env: {
        OMPATH_SUPABASE_AI_URL: "https://ai-gateway.example.test",
        OMPATH_SUPABASE_AI_TOKEN: "test-token",
      },
      fetchImpl,
    });
    const payload = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(payload.prompt).toContain("Return the response as valid JSON.");
    expect(payload.plain).toBe(false);
    expect(result.text).toBe('{"ok":true}');
  });
});

describe("medical topic classification", () => {
  it("classifies common disease names as disease pages even without a supplied category", () => {
    expect(kindOf("", "Rheumatoid arthritis")).toBe("disease");
    expect(kindOf("", "Osteoporosis")).toBe("disease");
    expect(kindOf("", "Nephropathy")).toBe("disease");
    expect(gatewayKindOf("", "Rheumatoid arthritis")).toBe("disease");
  });
});

describe("AI provider key configuration", () => {
  it("parses comma, whitespace, semicolon and JSON-array key lists without duplicates", () => {
    expect(providerKeys({ GEMINI_API_KEYS: "gem-a, gem-b; gem-c", GEMINI_API_KEY_2: "gem-b", GEMINI_API_KEY_3: "gem-d" }, "GEMINI"))
      .toEqual(["gem-a", "gem-b", "gem-c", "gem-d"]);
    expect(providerKeys({ GROQ_API_KEYS: '["groq-a","groq-b"]' }, "GROQ"))
      .toEqual(["groq-a", "groq-b"]);
    expect(providerKeys({ GROQ_API_KEY1: "groq-compact-1", GROQ_API_KEY2: "groq-compact-2", GEMINI_API_KEY1: "gem-compact-1" }, "GROQ"))
      .toEqual(["groq-compact-1", "groq-compact-2"]);
    expect(providerKeys({ GEMINI_API_KEY1: "gem-compact-1" }, "GEMINI"))
      .toEqual(["gem-compact-1"]);
  });

  it("rotates to the next Groq key when the current key is rate-limited", async () => {
    const seen: string[] = [];
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const key = new Headers(init?.headers).get("Authorization") || "";
      seen.push(key);
      if (seen.length === 1) return new Response("rate limited", { status: 429 });
      return new Response(JSON.stringify({ choices: [{ message: { content: "ready" } }] }), { status: 200 });
    });
    const result = await askGroqModel("Write a short clinical explanation", {
      env: { GROQ_API_KEY1: "groq-rotate-a", GROQ_API_KEY2: "groq-rotate-b", GROQ_MODELS: "test-model" },
      fetchImpl,
      plain: true,
    } as any);
    expect(result.text).toBe("ready");
    expect(seen).toHaveLength(2);
    expect(new Set(seen).size).toBe(2);
  });

  it("tries a second Groq model after a model-specific 429 before abandoning the key", async () => {
    const seen: Array<{ key: string; model: string }> = [];
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      seen.push({ key: new Headers(init?.headers).get("Authorization") || "", model: body.model });
      if (seen.length === 1) return new Response("model rate limited", { status: 429 });
      return new Response(JSON.stringify({ choices: [{ message: { content: "ready" } }] }), { status: 200 });
    });
    const result = await askGroqModel("Write a short clinical explanation", {
      env: { GROQ_API_KEY1: "groq-model-fallback", GROQ_MODELS: "heavy-model,light-model" },
      fetchImpl,
      plain: true,
    } as any);
    expect(result.text).toBe("ready");
    expect(seen.map((x) => x.model)).toEqual(["heavy-model", "light-model"]);
    expect(new Set(seen.map((x) => x.key)).size).toBe(1);

    await askGroqModel("Write another short clinical explanation", {
      env: { GROQ_API_KEY1: "groq-model-fallback", GROQ_MODELS: "heavy-model,light-model" },
      fetchImpl,
      plain: true,
    } as any);
    expect(seen.map((x) => x.model)).toEqual(["heavy-model", "light-model", "light-model"]);
  });

  it("keeps alternate Groq models available after one model returns 429 in the shared router", async () => {
    const seen: string[] = [];
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      seen.push(body.model);
      if (seen.length === 1) return new Response("model rate limited", { status: 429 });
      return new Response(JSON.stringify({ choices: [{ message: { content: "ready" } }] }), { status: 200 });
    });
    const result = await askSharedModel("Write a short clinical explanation", {
      env: { GROQ_API_KEY1: "groq-shared-model", GROQ_MODELS: "heavy-model,light-model" },
      fetchImpl,
      plain: true,
    });
    expect(result.text).toBe("ready");
    expect(seen).toEqual(["heavy-model", "light-model"]);
    await askSharedModel("Write another short clinical explanation", {
      env: { GROQ_API_KEY1: "groq-shared-model", GROQ_MODELS: "heavy-model,light-model" },
      fetchImpl,
      plain: true,
    });
    expect(seen).toEqual(["heavy-model", "light-model", "light-model"]);
  });

  it("rotates to the next Gemini key when the current key is rate-limited", async () => {
    const seen: string[] = [];
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      seen.push(new Headers(init?.headers).get("x-goog-api-key") || "");
      if (seen.length === 1) return new Response("rate limited", { status: 429 });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "reviewed" }] } }] }), { status: 200 });
    });
    const result = await askGeminiModel("Review a clinical summary", {
      env: { GEMINI_API_KEY1: "gem-rotate-a", GEMINI_API_KEY2: "gem-rotate-b", GEMINI_MODELS: "gemini-test" },
      fetchImpl,
      plain: true,
    } as any);
    expect(result.text).toBe("reviewed");
    expect(seen).toHaveLength(2);
    expect(new Set(seen).size).toBe(2);
  });
});

describe("strict provider role routing through the Supabase gateway", () => {
  it("uses only Groq for drafting and only Gemini for review without direct provider calls from Cloudflare", async () => {
    const page = makePage("Asthma", "Medicine", 16);
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        text: JSON.stringify(page), model: "openai/gpt-oss-120b", providerUsed: "groq",
      }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        text: JSON.stringify(page), model: "openai/gpt-oss-120b", providerUsed: "groq",
      }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        text: JSON.stringify(page), model: "openai/gpt-oss-120b", providerUsed: "groq",
      }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        text: JSON.stringify(page), model: "openai/gpt-oss-120b", providerUsed: "groq",
      }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        text: JSON.stringify(page), model: "openai/gpt-oss-120b", providerUsed: "groq",
      }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        text: JSON.stringify(page), model: "openai/gpt-oss-120b", providerUsed: "groq",
      }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        text: JSON.stringify(page), model: "openai/gpt-oss-120b", providerUsed: "groq",
      }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        text: JSON.stringify(page), model: "openai/gpt-oss-120b", providerUsed: "groq",
      }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        text: '{"verdict":"ok","issues":[]}', model: "gemini-3.8-flash", providerUsed: "gemini",
      }), { status: 200, headers: { "Content-Type": "application/json" } }));
    const env = {
      OMPATH_SUPABASE_AI_REQUIRED: "true",
      OMPATH_SUPABASE_AI_URL: "https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai",
      OMPATH_SUPABASE_AI_TOKEN: "workflow-token",
      OMPATH_SUPABASE_AI_AUTH_KIND: "github",
      OMPATH_SUPABASE_AI_PUBLISHABLE_KEY: "publishable-test",
      GROQ_API_KEYS: "must-not-be-used-in-cloudflare",
      GEMINI_API_KEYS: "must-not-be-used-in-cloudflare",
    };

    const result = await generateReviewedTopicPage(
      { name: "Asthma", category: "Medicine" },
      { env, fetchImpl, maxFixRounds: 0 },
    );

    expect(fetchImpl).toHaveBeenCalledTimes(9);
    expect(fetchImpl.mock.calls.every(([url]) => String(url).includes("supabase.co/functions/v1/ompath-ai"))).toBe(true);
    expect(JSON.parse(String(fetchImpl.mock.calls[0][1].body)).provider).toBe("groq");
    expect(JSON.parse(String(fetchImpl.mock.calls[8][1].body)).provider).toBe("gemini");
    expect(result.review.provider).toBe("gemini");
  });

  it("rejects a gateway response that substituted Gemini for the required Groq draft", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({
      text: '{"medical":true}', model: "gemini-3.8-flash", providerUsed: "gemini",
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    await expect(askGroqDraft("Draft a medical topic", {
      env: {
        OMPATH_SUPABASE_AI_REQUIRED: "true",
        OMPATH_SUPABASE_AI_URL: "https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai",
        OMPATH_SUPABASE_AI_TOKEN: "workflow-token",
        OMPATH_SUPABASE_AI_AUTH_KIND: "github",
      },
      fetchImpl,
    })).rejects.toThrow("did not use Groq for the draft");
  });

  it("rejects a gateway response that substituted Groq for the required Gemini review", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({
      text: '{"verdict":"ok","issues":[]}', model: "openai/gpt-oss-120b", providerUsed: "groq",
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    await expect(askGeminiReview("Review a medical topic", {
      env: {
        OMPATH_SUPABASE_AI_REQUIRED: "true",
        OMPATH_SUPABASE_AI_URL: "https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai",
        OMPATH_SUPABASE_AI_TOKEN: "workflow-token",
        OMPATH_SUPABASE_AI_AUTH_KIND: "github",
      },
      fetchImpl,
    })).rejects.toThrow("did not use Gemini for independent review");
  });
});

describe("Groq topic generation boundary", () => {
  it("counts substantial bullet and table content when checking section depth", () => {
    const page = makePage("Laughing gas", "Medicine", 16);
    page.sections = page.sections.map((section) => ({
      h: section.h,
      b: [
        "Nitrous oxide has a rapid onset because it is absorbed through the lungs and reaches the central nervous system quickly, producing effects within minutes.",
        "Its analgesic effect involves endogenous opioid and noradrenergic pathways, while its NMDA receptor antagonism contributes to dissociative anaesthetic effects at higher concentrations.",
        "It is used in selected clinical settings for rapid, titratable analgesia or sedation, including labour and procedural settings when appropriate monitoring and trained staff are available.",
        "Appropriate use requires assessment of contraindications, observation of response and monitoring for adverse effects in the relevant clinical setting.",
      ],
    }));
    expect(sanitizeGatewayPage(page, { name: "Laughing gas", category: "Medicine" }).sections).toHaveLength(16);
  });

  it("disambiguates neonatal umbilical vein thrombosis and requires a sufficiently deep page", () => {
    const prompt = buildPrompt({ name: "Umbilical Vein Thrombosis", category: "Paediatrics / Neonatal" });

    expect(prompt).toContain("PRE-GENERATION CLINICAL ENTITY DISAMBIGUATION");
    expect(prompt).toContain("umbilical venous catheter (UVC)-associated thrombosis");
    expect(prompt).toContain("antenatal umbilical cord thrombosis");
    expect(prompt).toContain("DEPTH: for a complete topic overview");
    expect(prompt).toContain("AUDIENCE: teach two audiences together");
    expect(prompt).toContain('"clinicalScope"');
  });

  it("instructs Gemini to check entity mixing, heading accuracy and missing sections", async () => {
    const page = makePage("Umbilical Vein Thrombosis", "Paediatrics", 16);
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockImplementationOnce(async (_url: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body));
        const prompt = JSON.stringify(body);
        expect(prompt).toContain("flag mixed entities");
        expect(prompt).toContain("section whose content does not match its heading");
        expect(prompt).toContain("topic-type missing-sections and minimum-depth check");
        expect(prompt).toContain("Paediatrics / Neonatal");
        expect(String(_url)).toContain("generativelanguage.googleapis.com");
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"verdict":"ok","issues":[]}' }] } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
      });

    await generateReviewedTopicPage(
      { name: "Umbilical Vein Thrombosis", category: "Paediatrics / Neonatal" },
      { env: { GROQ_API_KEYS: "groq-test-key", GEMINI_API_KEYS: "gemini-test-key" }, fetchImpl, maxFixRounds: 0 },
    );
  });

  it("routes generic AI requests through Supabase only in production", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ error: "provider_unavailable" }), { status: 503 }));
    await expect(askSharedModel("Create a revision summary", {
      env: {
        OMPATH_SUPABASE_AI_REQUIRED: "true",
        OMPATH_SUPABASE_AI_URL: "https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai",
        OMPATH_SUPABASE_AI_TOKEN: "workflow-token",
        OMPATH_SUPABASE_AI_AUTH_KIND: "github",
        OMPATH_SUPABASE_AI_PUBLISHABLE_KEY: "publishable-test",
        GROQ_API_KEYS: "must-not-be-used",
        GEMINI_API_KEYS: "must-not-be-used",
      },
      fetchImpl,
    })).rejects.toThrow("Supabase AI gateway is unavailable");
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(String(fetchImpl.mock.calls[0][0])).toContain("supabase.co/functions/v1/ompath-ai");
  });

  it("never calls provider APIs directly when Supabase is required", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ error: "provider_unavailable" }), { status: 503 }));
    await expect(askGroqModel("Write a topic page", {
      env: {
        OMPATH_SUPABASE_AI_REQUIRED: "true",
        OMPATH_SUPABASE_AI_URL: "https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai",
        OMPATH_SUPABASE_AI_TOKEN: "workflow-token",
        OMPATH_SUPABASE_AI_AUTH_KIND: "github",
        OMPATH_SUPABASE_AI_PUBLISHABLE_KEY: "publishable-test",
        GROQ_API_KEYS: "must-not-be-used",
        GEMINI_API_KEYS: "must-not-be-used",
      },
      fetchImpl,
    })).rejects.toThrow("Supabase AI gateway could not complete");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls.every(([url]) => String(url).includes("supabase.co/functions/v1/ompath-ai"))).toBe(true);
  });

  it("sends generation requests only to Groq and returns the model used", async () => {
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({
        choices: [{ message: { content: '{"medical":true}' } }],
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );

    const result = await askGroqModel("Write a topic page", {
      env: { GROQ_API_KEYS: "groq-test-key", GEMINI_API_KEYS: "gemini-test-key" },
      fetchImpl,
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(new Headers(fetchImpl.mock.calls[0][1]?.headers).get("Authorization")).toBe("Bearer groq-test-key");
    expect(result).toEqual({ text: '{"medical":true}', model: "openai/gpt-oss-120b", providerUsed: "groq" });
  });

  it("uses Gemini as the fallback writer when Groq is not configured", async () => {
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: '{"medical":true}' }] } }],
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );

    const result = await askGroqModel("Write a topic page", {
      env: { GEMINI_API_KEYS: "gemini-test-key" },
      fetchImpl,
    });

    expect(fetchImpl).toHaveBeenCalled();
    expect(String(fetchImpl.mock.calls[0][0])).toContain("generativelanguage.googleapis.com");
    expect(result.text).toBe('{"medical":true}');
    expect(result.providerUsed).toBe("gemini");
    expect(result.fallbackFrom).toBe("groq");
  });

  it("publishes only after Gemini independently approves the generated page", async () => {
    const page = makePage("Asthma", "Medicine", 16);
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"verdict":"ok","issues":[]}' }] } }] }), { status: 200, headers: { "Content-Type": "application/json" } }));

    const result = await generateReviewedTopicPage(
      { name: "Asthma", category: "Medicine" },
      { env: { GROQ_API_KEYS: "groq-test-key", GEMINI_API_KEYS: "gemini-test-key" }, fetchImpl },
    );

    expect(fetchImpl).toHaveBeenCalledTimes(9);
    expect(String(fetchImpl.mock.calls[0][0])).toContain("api.groq.com");
    expect(String(fetchImpl.mock.calls[8][0])).toContain("generativelanguage.googleapis.com");
    expect(result.page.aiReview.status).toBe("passed");
    expect(result.review.status).toBe("passed");
  });

  it("holds a page back when both Groq and Gemini cannot review it", async () => {
    const page = makePage("Asthma", "Medicine", 16);
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response("Groq review unavailable", { status: 503 }))
      .mockResolvedValueOnce(new Response("Gemini review unavailable", { status: 503 }));

    await expect(generateReviewedTopicPage(
      { name: "Asthma", category: "Medicine" },
      { env: { GROQ_API_KEYS: "groq-test-key", GEMINI_API_KEYS: "gemini-test-key" }, fetchImpl, maxFixRounds: 0 },
    )).rejects.toThrow();
  });

  it("hands over the finished parts in reading order while the rest is written", async () => {
    const page = makePage("Asthma", "Medicine", 16);
    const seen: { sections: { h: string }[]; coming: string[] }[] = [];
    const fetchImpl = vi.fn(async (url: RequestInfo | URL) => new Response(JSON.stringify(String(url).includes("generativelanguage")
      ? { candidates: [{ content: { parts: [{ text: '{"verdict":"ok","issues":[]}' }] } }] }
      : { choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }));
    const input = { name: "Asthma", category: "Medicine", onPart: (p: never) => seen.push(p) };
    await generateReviewedTopicPage(input, { env: { GROQ_API_KEYS: "g", GEMINI_API_KEYS: "v" }, fetchImpl });
    expect(seen.length).toBeGreaterThan(0);
    expect(seen[0].sections.length).toBeGreaterThanOrEqual(3);
    expect(seen.map((p) => p.coming.length)).toEqual([...seen.map((p) => p.coming.length)].sort((a, b) => b - a));
    expect(seen.at(-1)?.coming).toEqual([]);
  });

  it("performs a targeted Groq rewrite when Gemini identifies a clinical issue", async () => {
    const page = makePage("Asthma", "Medicine", 16);
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"verdict":"issues","issues":[{"severity":"high","where":"Management: inhaled treatment","problem":"The statement omits the required clinical safety qualification.","fix":"State the appropriate guideline-based safety qualification."}]}' }] } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"verdict":"ok","issues":[]}' }] } }] }), { status: 200, headers: { "Content-Type": "application/json" } }));

    const result = await generateReviewedTopicPage(
      { name: "Asthma", category: "Medicine" },
      { env: { GROQ_API_KEYS: "groq-test-key", GEMINI_API_KEYS: "gemini-test-key" }, fetchImpl },
    );

    expect(fetchImpl).toHaveBeenCalledTimes(18);
    expect(String(fetchImpl.mock.calls[0][0])).toContain("api.groq.com");
    expect(String(fetchImpl.mock.calls[8][0])).toContain("generativelanguage.googleapis.com");
    expect(String(fetchImpl.mock.calls[9][0])).toContain("api.groq.com");
    expect(String(fetchImpl.mock.calls[9][1]?.body)).toContain("appropriate guideline-based safety qualification");
    expect(result.page.aiReview.fixRounds).toBe(1);
  });

  it("persists AI review metadata without marking the page as human-reviewed", async () => {
    const page = makePage("Asthma", "Medicine", 16);
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response("[]", { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response("[]", { status: 200, headers: { "Content-Range": "0-0/0" } }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"verdict":"ok","issues":[]}' }] } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ slug: "asthma" }]), { status: 200, headers: { "Content-Type": "application/json" } }));

    const result = await topicAiCore(
      { name: "Asthma", category: "Medicine" },
      { env: {
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "service-role-test",
        GROQ_API_KEYS: "groq-test-key",
        GEMINI_API_KEYS: "gemini-test-key",
      }, fetchImpl },
    );

    expect(result.code).toBe(200);
    const saved = JSON.parse(String(fetchImpl.mock.calls[12][1]?.body));
    expect(saved.status).toBe("published");
    expect(saved.ai_review_status).toBe("passed");
    expect(saved.ai_review_model).toBeTruthy();
    expect(saved.generator_model).toBe("openai/gpt-oss-120b");
    expect(saved.ai_review_fix_rounds).toBe(0);
    expect(saved.reviewed).toBe(false);
    expect(saved.content.aiReview.status).toBe("passed");
  });

  it("fails closed when Gemini labels findings but supplies no usable correction", async () => {
    const page = makePage("Asthma", "Medicine", 16);
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(page) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"verdict":"issues","issues":[{"severity":"high","where":"","problem":"Error","fix":""}]}' }] } }] }), { status: 200, headers: { "Content-Type": "application/json" } }));

    await expect(generateReviewedTopicPage(
      { name: "Asthma", category: "Medicine" },
      { env: { GROQ_API_KEYS: "groq-test-key", GEMINI_API_KEYS: "gemini-test-key" }, fetchImpl, maxFixRounds: 0 },
    )).rejects.toThrow("malformed clinical findings");
  });
});

describe("topic validation and provider routing", () => {
  it("rejects prose-only sections so generated topics retain clear headings and bullet structure", () => {
    const page = makePage("Asthma", "Medicine", 16);
    page.sections = page.sections.map(({ h, p }) => ({ h, p }));
    expect(() => sanitizePage(page, { name: "Asthma", category: "Medicine" })).toThrow("formatting check");
  });

  it("continues to reject sections whose bullets are too thin to teach the topic", () => {
    const page = makePage("Asthma", "Medicine", 16);
    page.sections = page.sections.map(({ h }) => ({ h, b: ["Short point one", "Short point two", "Short point three"] }));
    expect(() => sanitizePage(page, { name: "Asthma", category: "Medicine" })).toThrow("thin sections");
  });

  it("retries a structural draft failure before invoking the Gemini review", async () => {
    const thinPage = makePage("Asthma", "Medicine", 4);
    const completePage = makePage("Asthma", "Medicine", 16);
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(thinPage) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(thinPage) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(thinPage) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(thinPage) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(thinPage) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(thinPage) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(thinPage) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(thinPage) } }] }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockImplementationOnce(async (_url: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body));
        expect(body.messages?.[0]?.content).toContain("previous draft failed structural validation");
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(completePage) } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
      })
      .mockImplementationOnce(async (_url: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body));
        expect(body.messages?.[0]?.content).toContain("previous draft failed structural validation");
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(completePage) } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
      })
      .mockImplementationOnce(async (_url: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body));
        expect(body.messages?.[0]?.content).toContain("previous draft failed structural validation");
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(completePage) } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
      })
      .mockImplementationOnce(async (_url: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body));
        expect(body.messages?.[0]?.content).toContain("previous draft failed structural validation");
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(completePage) } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
      })
      .mockImplementationOnce(async (_url: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body));
        expect(body.messages?.[0]?.content).toContain("previous draft failed structural validation");
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(completePage) } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
      })
      .mockImplementationOnce(async (_url: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body));
        expect(body.messages?.[0]?.content).toContain("previous draft failed structural validation");
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(completePage) } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
      })
      .mockImplementationOnce(async (_url: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body));
        expect(body.messages?.[0]?.content).toContain("previous draft failed structural validation");
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(completePage) } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
      })
      .mockImplementationOnce(async (_url: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body));
        expect(body.messages?.[0]?.content).toContain("previous draft failed structural validation");
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(completePage) } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
      })
      .mockResolvedValueOnce(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"verdict":"ok","issues":[]}' }] } }] }), { status: 200, headers: { "Content-Type": "application/json" } }));

    const result = await generateReviewedTopicPage(
      { name: "Asthma", category: "Medicine" },
      { env: { GROQ_API_KEYS: "groq-validation-retry-key", GEMINI_API_KEYS: "gemini-validation-retry-key" }, fetchImpl },
    );

    expect(fetchImpl).toHaveBeenCalledTimes(17);
    expect(String(fetchImpl.mock.calls[0][0])).toContain("api.groq.com");
    expect(String(fetchImpl.mock.calls[8][0])).toContain("api.groq.com");
    expect(String(fetchImpl.mock.calls[16][0])).toContain("generativelanguage.googleapis.com");
    expect(result.page.aiReview.status).toBe("passed");
    expect(result.page.aiReview.fixRounds).toBe(1);
  });

  it("can call Gemini independently without routing through Groq", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } }));

    const result = await askGeminiModel("Return a small JSON object.", {
      env: { GEMINI_API_KEYS: "gemini-independent-key", GEMINI_MODELS: "gemini-3.8-flash" },
      fetchImpl,
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0][0])).toContain("generativelanguage.googleapis.com");
    expect(result.text).toContain('"ok":true');
  });

  it("falls back to Gemini when Groq is unavailable in the shared serverless AI client", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response("Groq unavailable", { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: '{"fallback":"gemini"}' }] } }],
      }), { status: 200, headers: { "Content-Type": "application/json" } }));

    const result = await askSharedModel("Return a small JSON object.", {
      env: {
        GROQ_API_KEYS: "groq-shared-fallback-key",
        GROQ_MODELS: "openai/gpt-oss-20b",
        GEMINI_API_KEYS: "gemini-shared-fallback-key",
        GEMINI_MODELS: "gemini-3.8-flash",
      },
      fetchImpl,
    });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(String(fetchImpl.mock.calls[0][0])).toContain("api.groq.com");
    expect(String(fetchImpl.mock.calls[1][0])).toContain("generativelanguage.googleapis.com");
    expect(result.model).toBe("gemini-3.8-flash");
  });

  it("falls back to Gemini when Groq is unavailable in the active Supabase gateway client", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response("Groq unavailable", { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: '{"fallback":"gemini"}' }] } }],
      }), { status: 200, headers: { "Content-Type": "application/json" } }));

    const result = await askGatewayModel("Return a small JSON object.", {
      env: {
        GROQ_API_KEYS: "groq-gateway-fallback-key",
        GROQ_MODELS: "openai/gpt-oss-120b",
        GEMINI_API_KEYS: "gemini-gateway-fallback-key",
        GEMINI_MODELS: "gemini-3.8-flash",
      },
      fetchImpl,
    });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(String(fetchImpl.mock.calls[0][0])).toContain("api.groq.com");
    expect(String(fetchImpl.mock.calls[1][0])).toContain("generativelanguage.googleapis.com");
    expect(result.model).toBe("gemini-3.8-flash");
  });
});
