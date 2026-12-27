import { describe, expect, it, vi } from "vitest";
import { askCloudflare, askGroqDirect, groqKeysFor, mayUseDailyAllowance } from "../../supabase/functions/_shared/topicAi.js";

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const good = reply.bind(null, { choices: [{ finish_reason: "stop", message: { content: '{"ok":true}' } }] });
const envFor = (n: string) => ({ CLOUDFLARE_AI_ACCOUNT_ID: n.repeat(32), CLOUDFLARE_AI_TOKEN: "test-token" });

describe("Cloudflare Workers AI", () => {
  it("is skipped when it is not set up", async () => {
    const f = vi.fn();
    expect(await askCloudflare("x", { env: {}, fetchImpl: f })).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
  it("answers from the account's own address", async () => {
    const f = vi.fn(async () => good());
    const got = await askCloudflare("give json", { env: envFor("a"), fetchImpl: f });
    expect(got).toEqual({ text: '{"ok":true}', model: "cloudflare/@cf/openai/gpt-oss-120b" });
    expect(String((f.mock.calls as unknown[][])[0][0])).toContain(`/accounts/${"a".repeat(32)}/ai/v1/chat/completions`);
  });
  it("rests the account once the daily allowance is used", async () => {
    const f = vi.fn(async () => reply({ errors: [{ message: "you have used up your daily free allocation of neurons" }] }, 429));
    expect(await askCloudflare("json", { env: envFor("b"), fetchImpl: f })).toBeNull();
    expect(await askCloudflare("json", { env: envFor("b"), fetchImpl: f })).toBeNull();
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("asks the next model when an answer is cut off", async () => {
    let n = 0;
    const f = vi.fn(async () => (n++ ? good() : reply({ choices: [{ finish_reason: "length", message: { content: '{"ok' } }] })));
    expect((await askCloudflare("json", { env: envFor("c"), fetchImpl: f }))?.model).toContain("gpt-oss-20b");
  });
  it("writes first, and Groq follows when it cannot answer", async () => {
    const f = vi.fn(async () => good());
    const env = { ...envFor("d"), GROQ_API_KEY: "g" };
    expect((await askGroqDirect("json", { env, fetchImpl: f as unknown as typeof fetch })).model).toContain("cloudflare/");
    const down = vi.fn(async (url: string) => (url.includes("cloudflare") ? reply({}, 500) : good()));
    expect((await askGroqDirect("json", { env, fetchImpl: down as unknown as typeof fetch })).model).toBe("openai/gpt-oss-120b");
  });
  it("hands over to Cerebras when Cloudflare is used up", async () => {
    const f = vi.fn(async (url: string) => (url.includes("cloudflare") ? reply({ errors: [{ message: "daily free allocation" }] }, 429) : good()));
    const got = await askGroqDirect("json", { env: { ...envFor("e"), CEREBRAS_API_KEY: "c", GROQ_API_KEY: "g" }, fetchImpl: f as unknown as typeof fetch });
    expect(got.model).toBe("cerebras/gpt-oss-120b");
  });
  it("keeps the daily allowances for students until the last hour of the day", async () => {
    expect(mayUseDailyAllowance("user", new Date("2026-12-27T09:00:00Z"))).toBe(true);
    expect(mayUseDailyAllowance("workflow", new Date("2026-12-27T22:59:00Z"))).toBe(false);
    expect(mayUseDailyAllowance("workflow", new Date("2026-12-27T23:10:00Z"))).toBe(false);
    expect(mayUseDailyAllowance("workflow", new Date("2026-12-27T23:25:00Z"))).toBe(true);
    vi.useFakeTimers({ now: new Date("2026-12-27T09:00:00Z"), toFake: ["Date"] });
    const f = vi.fn(async () => good());
    await askGroqDirect("json", { env: { ...envFor("f"), CEREBRAS_API_KEY: "c2", GROQ_API_KEYS: "g1,g2" }, keyRole: "workflow", fetchImpl: f as unknown as typeof fetch });
    vi.useRealTimers();
    expect((f.mock.calls as unknown[][]).some(([u]) => /cloudflare|cerebras/.test(String(u)))).toBe(false);
  });
  it("holds a third of the Groq keys for students", () => {
    const env = { GROQ_API_KEYS: "k1,k2,k3,k4,k5,k6,k7,k8,k9" };
    expect(groqKeysFor(env, "workflow").sort()).toEqual(["k4", "k5", "k6", "k7", "k8", "k9"]);
    expect(groqKeysFor(env).slice(0, 3)).toEqual(["k1", "k2", "k3"]);
  });
});
