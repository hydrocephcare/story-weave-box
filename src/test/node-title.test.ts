import { describe, expect, it } from "vitest";
import { nodeTitle } from "@/lib/connections";
describe("nodeTitle", () => {
  it.each([
    ["11 Cardiovascular System", "Cardiovascular System"],
    ["048 How to Read an Electrocardiogram", "How to Read an Electrocardiogram"],
    ["18.Chestwall,Pleura, Lungs", "Chestwall, Pleura, Lungs"],
    ["Development of the Heart — Study Notes", "Development of the Heart"],
    ["5-HT receptors", "5-HT receptors"],
    ["Cardiac Muscle Contraction-1", "Cardiac Muscle Contraction-1"],
  ])("%s", (a, b) => expect(nodeTitle(a)).toBe(b));
});
