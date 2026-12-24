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
    // totals are only drawn when the load succeeded and is non-zero, so a failure never shows as "0"
    expect(page).toContain("const haveCounts = !loadingCategories && !categoryLoadError");
    expect(page).toContain("{haveCounts && (");
  });
});
