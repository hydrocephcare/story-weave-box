import { describe, expect, it, vi } from "vitest";
import { makeCover } from "../../supabase/functions/_shared/coverArt.js";
import { askSpareWriters } from "../../supabase/functions/_shared/topicAi.js";
import { readPicture } from "@/lib/pictures";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const env = { CLOUDFLARE_AI_ACCOUNT_ID: "a".repeat(32), CLOUDFLARE_AI_TOKEN: "t", GROQ_API_KEY: "g", GEMINI_API_KEY: "m" };
const world = (scene: string, draw: () => Response, ok: boolean) => vi.fn(async (url: string) => {
  if (url.includes("flux")) return draw();
  if (url.includes("googleapis")) return json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ ok, why: "w" }) }] } }] });
  if (url.includes("groq") || url.includes("chat/completions")) return json({ choices: [{ finish_reason: "stop", message: { content: scene } }] });
  return json({}, 500);
}) as unknown as typeof fetch;
const picture = () => json({ result: { image: "x".repeat(6000) } });
const scene = "A blue salbutamol inhaler and a peak flow meter on a pale wooden table beside a small green plant.";

describe("topic covers", () => {
  it("uses a picture only after the second look agrees", async () => {
    expect((await makeCover("Asthma", { env, fetchImpl: world(scene, picture, true) })).status).toBe("made");
    expect((await makeCover("Asthma", { env, fetchImpl: world(scene, picture, false) })).status).toBe("refused");
  });
  it("draws no people, organs or scans, and skips titles without an honest scene", async () => {
    for (const bad of ["A human heart diagram with labels on a clean white table top.", "SKIP"]) {
      const f = world(bad, picture, true);
      expect((await makeCover("Heart", { env, fetchImpl: f })).status).toBe("refused");
      expect((f as unknown as { mock: { calls: string[][] } }).mock.calls.some(([u]) => u.includes("flux"))).toBe(false);
    }
  });
  it("says when the allowance is used up", async () => {
    expect((await makeCover("Asthma", { env, fetchImpl: world(scene, () => json({ errors: [] }, 429), true) })).status).toBe("resting");
  });
  it("is read from our own folder", () => { expect(readPicture("a:asthma.jpg")?.url()).toBe("/pictures/made/asthma.jpg"); });
});

describe("spare writers", () => {
  it("uses only the services whose key is saved", async () => {
    const f = vi.fn(async () => json({ choices: [{ finish_reason: "stop", message: { content: "{}" } }] }));
    expect(await askSpareWriters("json", { env: {}, fetchImpl: f as unknown as typeof fetch })).toBeNull();
    expect((await askSpareWriters("json", { env: { ZAI_API_KEY: "z" }, fetchImpl: f as unknown as typeof fetch }))?.model).toBe("zai/glm-4.7-flash");
    expect(f).toHaveBeenCalledTimes(1);
  });
});
