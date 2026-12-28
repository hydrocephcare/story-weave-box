import { describe, expect, it, vi } from "vitest";
// @ts-expect-error plain JavaScript module shared with the Edge Function
import { askGroqDirect, askModel, askNvidia, groqKeysFor, providerKeys, retryAfterMs } from "../../supabase/functions/_shared/topicAi.js";

const env = { GROQ_API_KEY1: "students", GROQ_API_KEY2: "two", GROQ_API_KEY3: "three" };

describe("Groq key roles", () => {
  it("never gives the student key to a workflow", () => {
    for (let i = 0; i < 5; i++) expect(groqKeysFor(env, "workflow")).not.toContain("students");
  });

  it("tries the student key first, then the others", () => {
    const keys = groqKeysFor(env, "user");
    expect(keys[0]).toBe("students");
    expect([...keys].sort()).toEqual(["students", "three", "two"]);
  });

  it("shares a lone key with everyone", () => {
    expect(groqKeysFor({ GROQ_API_KEY: "only" }, "workflow")).toEqual(["only"]);
  });

  it("reads how long the provider asks us to wait", () => {
    expect(retryAfterMs(new Response("", { headers: { "retry-after": "90" } }))).toBe(90_000);
    expect(retryAfterMs(new Response(""), "Please try again in 1h2m3s.")).toBe(3_723_000);
    expect(retryAfterMs(new Response(""), "no hint")).toBe(60_000);
  });

  it("reports a spent quota as 429 and stops calling the provider", async () => {
    const fetchImpl = vi.fn(async () => new Response("tokens per day, try again in 2h", { status: 429 }));
    const options = { env: { GROQ_API_KEY1: "spent-a", GROQ_API_KEY2: "spent-b" }, fetchImpl, keyRole: "workflow" };
    await expect(askGroqDirect("json please", options)).rejects.toMatchObject({ status: 429 });
    const calls = fetchImpl.mock.calls.length;
    await expect(askGroqDirect("json please", options)).rejects.toMatchObject({ status: 429 });
    expect(fetchImpl.mock.calls.length).toBe(calls);
  });

  it("drafts with NVIDIA once Groq is spent", async () => {
    const fetchImpl = vi.fn(async (url: string) => url.includes("nvidia")
      ? new Response(JSON.stringify({ choices: [{ message: { content: '```json\n{"ok":true}\n```' } }] }))
      : new Response("try again in 2h", { status: 429 }));
    const options = { env: { GROQ_API_KEY1: "spent-c", NVIDIA_API_KEY: "nv" }, fetchImpl };
    await expect(askGroqDirect("json please", options)).resolves.toEqual({ text: '{"ok":true}', model: "nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b" });
  });

  it("says which provider answered on the automatic route", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] })));
    await expect(askModel("json please", { env: { GROQ_API_KEY: "auto-key" }, fetchImpl })).resolves.toMatchObject({ providerUsed: "groq" });
  });

  it("sends short workflow jobs to NVIDIA first and leaves students on Groq", async () => {
    const fetchImpl = vi.fn(async (_url: string) => new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] })));
    const keys = { GROQ_API_KEY1: "role-a", NVIDIA_API_KEY_PRIMARY: "nv-a" };
    await askGroqDirect("json please", { env: keys, fetchImpl, keyRole: "workflow", maxTokens: 800 });
    expect(fetchImpl.mock.calls[0][0]).toContain("nvidia");
    await askGroqDirect("json please", { env: keys, fetchImpl });
    expect(fetchImpl.mock.calls[1][0]).toContain("groq");
  });

  it("reads primary and secondary key names", () => {
    expect(providerKeys({ NVIDIA_API_KEY_PRIMARY: "p", NVIDIA_API_KEY_SECONDARY: "s" }, "NVIDIA")).toEqual(["p", "s"]);
  });

  it("starts long workflow drafts on the shared Groq keys", async () => {
    const fetchImpl = vi.fn(async (_url: string) => new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] })));
    await askGroqDirect("json please", { env: { GROQ_API_KEY1: "long-a", GROQ_API_KEY2: "long-b", NVIDIA_API_KEY: "nv" }, fetchImpl, keyRole: "workflow", maxTokens: 9000 });
    expect(fetchImpl.mock.calls[0][0]).toContain("groq");
  });

  it("keeps the small Groq model for long drafts until last", async () => {
    const seen: string[] = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("groq")) seen.push(JSON.parse(String(init?.body)).model);
      return new Response("tokens per day, try again in 1h", { status: 429 });
    });
    await expect(askGroqDirect("json please", { env: { GROQ_API_KEY1: "big-a" }, fetchImpl, maxTokens: 9000 })).rejects.toMatchObject({ status: 429 });
    expect(seen[0]).toBe("openai/gpt-oss-120b");
    expect(seen.slice(0, 1)).not.toContain("openai/gpt-oss-20b");
  });
});

describe("NVIDIA drafting", () => {
  it("switches thinking off, and retries without it if a model rejects the setting", async () => {
    const bodies: Record<string, unknown>[] = [];
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      bodies.push(body);
      return body.chat_template_kwargs
        ? new Response("unsupported", { status: 400 })
        : new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] }));
    });
    const out = await askNvidia("json please", { env: { NVIDIA_API_KEY: "think-a" }, fetchImpl });
    expect(out?.text).toBe("{}");
    expect(bodies[0].chat_template_kwargs).toEqual({ enable_thinking: false });
    expect(bodies[1].chat_template_kwargs).toBeUndefined();
  });
});
