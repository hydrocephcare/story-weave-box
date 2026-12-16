import { describe, expect, it, vi } from "vitest";
// @ts-expect-error plain JavaScript module shared with the Edge Function
import { askGroqDirect, groqKeysFor, retryAfterMs } from "../../supabase/functions/_shared/topicAi.js";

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
});
