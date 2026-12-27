import { describe, expect, it, vi } from "vitest";
import { askSpareWriters, restBeforeLimit } from "../../supabase/functions/_shared/topicAi.js";

const headers = (h: Record<string, string>) => ({ headers: new Headers(h) });
const reply = (h: Record<string, string> = {}) => new Response(JSON.stringify({ choices: [{ message: { content: "{\"a\":1}" }, finish_reason: "stop" }] }), { status: 200, headers: h });

describe("no key is run down to its limit", () => {
  it("rests a key while a quarter is still left", () => {
    expect(restBeforeLimit(headers({ "x-ratelimit-limit-requests": "1000", "x-ratelimit-remaining-requests": "600" }))).toBe(0);
    expect(restBeforeLimit(headers({ "x-ratelimit-limit-requests": "1000", "x-ratelimit-remaining-requests": "240", "x-ratelimit-reset-requests": "1m26.4s" }))).toBe(600_000);
    expect(restBeforeLimit(headers({ "x-ratelimit-limit-tokens": "8000", "x-ratelimit-remaining-tokens": "1000", "x-ratelimit-reset-tokens": "7.66s" }))).toBe(7660);
    expect(restBeforeLimit(headers({}))).toBe(0);
  });
  it("background jobs leave a nearly used key alone, students still get it", async () => {
    const fetchImpl = vi.fn(async () => reply({ "x-ratelimit-limit-requests": "100", "x-ratelimit-remaining-requests": "20" }));
    const env = { ZAI_API_KEY: "reserve-key" };
    expect(await askSpareWriters("json", { env, fetchImpl, keyRole: "workflow" })).not.toBeNull();
    expect(await askSpareWriters("json", { env, fetchImpl, keyRole: "workflow" })).toBeNull();
    expect(await askSpareWriters("json", { env, fetchImpl, keyRole: "user" })).not.toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
  it("gives a free key one background job at a time", async () => {
    let finish = () => {};
    const fetchImpl = vi.fn(() => new Promise<Response>((done) => { finish = () => done(reply()); }));
    const env = { ZAI_API_KEY: "single-key" };
    const first = askSpareWriters("json", { env, fetchImpl, keyRole: "workflow" });
    expect(await askSpareWriters("json", { env, fetchImpl, keyRole: "workflow" })).toBeNull();
    finish();
    expect(await first).not.toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
