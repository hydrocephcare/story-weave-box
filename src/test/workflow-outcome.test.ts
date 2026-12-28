import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import { classify } from "../../scripts/workflows/outcome.mjs";
import { askNvidia } from "../../supabase/functions/_shared/topicAi.js";

describe("scheduled job outcomes", () => {
  it("waits for the next run when the AI is busy", () => {
    for (const m of ["groq quota is used up on every key.", "The operation was aborted due to timeout", "AI_BUSY Topic maintenance could not complete this task. (HTTP 503)", "Topic maintenance API returned HTTP 429"])
      expect(classify(m)).toBe("deferred");
  });
  it("counts a refused draft as held, not broken", () => {
    expect(classify("review_or_structure (HTTP 422)")).toBe("held");
    expect(classify("deep notes do not meet the comprehensive standard (HTTP 500)")).toBe("held");
    expect(classify("MCQ generation returned too few valid questions. (HTTP 500)")).toBe("held");
    expect(classify("The generated summary did not meet the safety and quality checks. (HTTP 422)")).toBe("held");
  });
  it("still fails on real faults", () => {
    for (const m of ["Topic maintenance API returned HTTP 401", "Unknown maintenance task. (HTTP 400)", "Cannot read properties of undefined", "HTTP 500"])
      expect(classify(m)).toBe("failed");
  });
});

describe("page claims", () => {
  it("compares times at the precision JavaScript keeps", () => {
    for (const file of ["api/_lib/topicMaintenance.js", "api/_lib/topicWrite.js"]) {
      const code = fs.readFileSync(file, "utf8");
      expect(code).not.toMatch(/AND updated_at = \$\{/);
      expect(code).not.toContain("status(502)");
    }
  });
});

describe("a slow NVIDIA model", () => {
  it("is rested after two timeouts so later requests fail over at once", async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_, reject) =>
      init.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))));
    const ask = () => askNvidia("json please", { env: { NVIDIA_API_KEYS: "slow-a,slow-b", NVIDIA_MODELS: "test/slow" }, fetchImpl: fetchImpl as unknown as typeof fetch, timeoutMs: 20000 });
    for (let i = 0; i < 2; i++) { const p = ask(); await vi.advanceTimersByTimeAsync(41000); expect(await p).toBeNull(); }
    const before = fetchImpl.mock.calls.length;
    expect(await ask()).toBeNull();
    expect(fetchImpl.mock.calls.length).toBe(before);
    vi.useRealTimers();
  });
});
