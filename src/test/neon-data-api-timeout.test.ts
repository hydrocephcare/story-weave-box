import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("Neon Data API timeout recovery", () => {
  it("allows slow authenticated reads more than the old eight-second cutoff", () => {
    const worker = fs.readFileSync("public/sw.js", "utf8");
    expect(worker).toContain('const CACHE_NAME = "ompath-v13"');
    expect(worker).toContain('const API_CACHE = "ompath-api-v8"');
    expect(worker).toContain("setTimeout(() => controller.abort(), 30000)");
    expect(worker).not.toContain("within 8 seconds");
  });

  it("uses a stale public catalogue copy after transient gateway errors", () => {
    const worker = fs.readFileSync("public/sw.js", "utf8");
    expect(worker).toContain("[502, 503, 504].includes(response.status) && cached");
  });

  it("backs off before retrying transient Neon GET failures", () => {
    const client = fs.readFileSync("src/integrations/supabase/client.ts", "utf8");
    expect(client).toContain("800 + Math.floor(Math.random() * 400)");
    expect(client).toContain("never automatically retry writes or RPC POSTs");
  });
});
