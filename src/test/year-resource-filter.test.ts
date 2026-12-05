import { describe, expect, it } from "vitest";
import { buildUnitResourceFilter, buildYearResourceFilter } from "@/lib/year-resource-filter";

describe("relational article catalogue filters", () => {
  it("includes all resources attached to selected-year curriculum units", () => {
    expect(buildYearResourceFilter("Year 4", ["0a23a97a-c7cd-4458-9eff-949aa6403cbf"])).toBe(
      "unit_id.in.(0a23a97a-c7cd-4458-9eff-949aa6403cbf),category.like.Year 4:%",
    );
  });
  it("retains the documented Year 2 aponeurosis compatibility mapping", () => {
    expect(buildYearResourceFilter("Year 2", [])).toBe(
      "category.like.Year 2:%,category.like.Year 1: Aponeurosis%",
    );
  });
  it("rejects malformed unit identifiers", () => {
    expect(buildYearResourceFilter("Year 6", ["not-a-uuid"])).toBe("category.like.Year 6:%");
  });
  it("uses canonical unit IDs and exact legacy category together", () => {
    expect(buildUnitResourceFilter("0a23a97a-c7cd-4458-9eff-949aa6403cbf", "Year 4: Surgery")).toBe(
      "unit_id.eq.0a23a97a-c7cd-4458-9eff-949aa6403cbf,category.eq.Year 4: Surgery",
    );
  });
});
