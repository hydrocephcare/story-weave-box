import { describe, expect, it } from "vitest";
import { withTimeout } from "@/lib/withTimeout";

describe("bounded resource loading", () => {
  it("returns a fallback when a resource request never settles", async () => {
    const pending = new Promise<string>(() => {});
    await expect(withTimeout(pending, 5, "fallback")).resolves.toBe("fallback");
  });

  it("preserves successful resource responses", async () => {
    await expect(withTimeout(Promise.resolve("fresh"), 100, "fallback")).resolves.toBe("fresh");
  });

  it("uses a cached static resource when the live query rejects", async () => {
    const failed = Promise.reject(new Error("Neon Auth quota exceeded"));
    await expect(withTimeout(failed.catch(() => "static"), 5, "fallback")).resolves.toBe("static");
  });
});
