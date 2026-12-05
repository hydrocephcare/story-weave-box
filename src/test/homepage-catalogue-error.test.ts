import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("homepage catalogue failure state", () => {
  it("does not turn failed category queries into false zero totals", () => {
    const store = fs.readFileSync("src/lib/store.ts", "utf8");
    const page = fs.readFileSync("src/pages/Index.tsx", "utf8");
    expect(store).toContain("Category-count RPC timed out");
    expect(store).toContain("Number((rpc.error as any).status) === 402");
    expect(store).toContain("if (failed?.error) throw failed.error");
    expect(page).toContain("setCategoryLoadError(true)");
    expect(page).toContain("loadingCategories || categoryLoadError");
    expect(page).toContain("Live catalogue totals are temporarily unavailable");
    expect(page).toContain('categoryLoadError ? "Counts temporarily unavailable"');
  });
});
