import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("gives the written page to assistants that open it for a person, and the app to people", () => {
  const source = readFileSync("functions/_middleware.ts", "utf8").match(/const BOT = \/(.+)\/i;/)![1], BOT = new RegExp(source, "i");
  for (const ua of ["ChatGPT-User/1.0", "Claude-User/1.0", "Perplexity-User/1.0", "OAI-SearchBot/1.0", "PerplexityBot/1.0"]) expect(BOT.test(`Mozilla/5.0 (compatible; ${ua})`)).toBe(true);
  expect(BOT.test("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36")).toBe(false);
  expect(readFileSync("api/og-meta.ts", "utf8")).toContain("(?:chatgpt|claude|perplexity|mistralai)-user");
});
