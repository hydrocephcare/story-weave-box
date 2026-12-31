import { describe, expect, it, vi } from "vitest";
import { numberTitle, setAddress } from "../../api/_lib/setAddress.js";

const asShown = (slug: string) => slug.replace(/-[0-9a-f]{6,12}$/i, "").replace(/-+/g, "-").replace(/^-|-$/g, "");
describe("the address of a new set", () => {
  it("stays its own when the site shortens it", () => {
    const a = setAddress("Sepsis: MCQs", "25da1d10-aaaa"), b = setAddress("Sepsis: MCQs", "1199fa88-bbbb");
    expect(a).toBe("sepsis-mcqs-x25da1"); expect(asShown(a)).toBe(a); expect(asShown(a)).not.toBe(asShown(b));
  });
  it("keeps the date of a paper with a long name", () => {
    const at = (d: string) => setAddress(`Weekly Year 1: Carbohydrate Metabolism and Bioenergetics Exam - ${d}`, "8ec5bdfc");
    expect(at("13 November 2026")).toContain("-13-november-2026-x"); expect(at("13 November 2026")).not.toBe(at("20 November 2026")); expect(at("13 November 2026").length).toBeLessThan(80);
  });
  it("numbers the title of a second set, and never writes to another table", async () => {
    const db = { query: vi.fn(async (_sql: string, _values: string[]) => []) };
    await numberTitle(db, "mcq_sets", "s", "Malaria: MCQs", "Year 4: Paediatrics"); expect(db.query.mock.calls[0][1]).toEqual(["s", "Malaria: MCQs", "Year 4: Paediatrics", "Malaria"]);
    await expect(numberTitle(db, "users", "s", "x", "y")).rejects.toThrow();
  });
});
