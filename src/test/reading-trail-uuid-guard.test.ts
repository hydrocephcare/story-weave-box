import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { isValidProgressUuid } from "@/lib/readingTrail";

describe("reading-trail UUID safety", () => {
  it("accepts UUID identifiers and rejects legacy/local-only IDs", () => {
    expect(isValidProgressUuid("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
    expect(isValidProgressUuid("12345")).toBe(false);
    expect(isValidProgressUuid("legacy-article-42")).toBe(false);
    expect(isValidProgressUuid(null)).toBe(false);
  });

  it("keeps invalid resource IDs out of UUID-backed database writes and reads", () => {
    const source = fs.readFileSync("src/lib/readingTrail.ts", "utf8");
    expect(source).toContain("if (!isUuid(userId) || !isUuid(a.id)) return;");
    expect(source).toContain("if (!isUuid(userId) || !isUuid(id)) return becameRead;");
    expect(source).toContain("const need = [...items.keys()].filter(isUuid)");
    expect(source).toContain("const validLocal = local.filter((r) => isUuid(r.id))");
    expect(source).toContain("validLocal.map((r) =>");
  });
});
