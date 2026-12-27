import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { squeeze } from "@/lib/extract-text";
import { handle, pictureType } from "../../cloudflare/workers/paper-pages/src/index.js";

const webp = new Uint8Array([82, 73, 70, 70, 1, 0, 0, 0, 87, 69, 66, 80, 1, 2, 3, 4]);
const id = "11111111-2222-4333-8444-555555555555";
const signIn = `Bearer x.${btoa(JSON.stringify({ sub: id }))}.y`;
const send = (body: BodyInit, headers: Record<string, string> = {}) => new Request("https://pages.test/", { method: "POST", headers, body });

describe("pages of an uploaded paper", () => {
  it("lowers the quality only until the page is light enough", () => {
    const tried: number[] = [];
    const out = squeeze((type, q) => { tried.push(q); return `data:${type};base64,` + "A".repeat(Math.round(q * 1000)); }, 400);
    expect(tried).toEqual([0.6, 0.45]);
    expect(out.startsWith("data:image/webp")).toBe(true);
  });
  it("uses JPEG where the browser cannot write WebP", () => {
    expect(squeeze((type) => (type === "image/jpeg" ? "data:image/jpeg;base64,AA" : "data:image/png;base64,AA"))).toContain("image/jpeg");
  });
  it("stores a picture only for a signed-in person, under a name it chooses itself", async () => {
    const put = vi.fn(async () => undefined);
    const env = { BUCKET: { put }, PUBLIC_BASE: "https://cdn.test", NEON_DATA_API_URL: "https://neon.test" };
    const yes = async () => new Response("false"), no = async () => new Response("", { status: 401 });
    expect((await handle(send(webp), env, yes as never)).status).toBe(401);
    expect((await handle(send(webp, { Authorization: signIn }), env, no as never)).status).toBe(401);
    expect((await handle(send("<svg onload=alert(1)>....", { Authorization: signIn }), env, yes as never)).status).toBe(400);
    expect(put).not.toHaveBeenCalled();
    const r = await handle(send(webp, { Authorization: signIn }), env, yes as never);
    expect(r.status).toBe(201);
    expect((await r.json()).url).toMatch(/^https:\/\/cdn\.test\/paper-pages\/11111111\/[0-9a-f-]{36}\.webp$/);
    expect(pictureType(new Uint8Array([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]))?.type).toBe("image/jpeg");
  });
  it("asks for a sign-in before a paper or page is saved, and never deletes kept pages", () => {
    const code = fs.readFileSync("functions/api/contribute.js", "utf8");
    expect(code).toContain("const user = await signedIn(request);");
    expect(code).toMatch(/async function pageAction\(sql, body, request\) \{\s+if \(!\(await signedIn\(request\)\)\)/);
    expect(code).not.toContain("DELETE FROM public.contributed_pages");
  });
});
