import { describe, expect, it } from "vitest";
import { shortTitle, tidyTitle } from "@/lib/examMeta";

describe("titles students gave their files", () => {
  it("become readable", () => {
    expect(tidyTitle("paed CAT")).toBe("Paediatrics CAT");
    expect(tidyTitle("Paed y4 CAT p (1)")).toBe("Paediatrics CAT");
    expect(tidyTitle("obs past paper")).toBe("Obstetrics past paper");
    expect(tidyTitle("paed cat21 (1)")).toBe("Paediatrics CAT 2021");
    expect(tidyTitle("PAEDIATRICS")).toBe("Paediatrics");
    expect(tidyTitle("PIIDS (1)")).toBe("PIIDS");
  });
  it("leaves a proper title alone and never cuts one", () => {
    const t = "MKU Paediatrics and Child Health End of semester exam 2024 · 90 MCQs";
    expect(tidyTitle(t)).toBe(t);
    expect(shortTitle(t)).toBe(t);
  });
});
