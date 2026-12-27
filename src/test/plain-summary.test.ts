import { describe, expect, it } from "vitest";
import { plainSummary } from "@/components/PageSummary";

describe("the short summary above a note", () => {
  it("drops the filler and keeps the facts", () => {
    expect(plainSummary("The page explains cirrhosis as end-stage fibrosis. Understanding this framework is essential for rotations.")).toBe("Explains cirrhosis as end-stage fibrosis.");
    expect(plainSummary("Rheumatoid arthritis is a chronic disease of joints.")).toBe("Rheumatoid arthritis is a chronic disease of joints.");
  });
  it("never leaves the box empty", () => {
    expect(plainSummary("Understanding shock is essential for doctors.")).toBe("Understanding shock is essential for doctors.");
  });
});
