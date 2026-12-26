import { describe, expect, it } from "vitest";
import merged from "../../functions/_lib/mergedContent.json";
import { keptAddress } from "../../functions/_middleware";

describe("addresses of posts that were merged", () => {
  const map = merged as Record<string, string>;
  it("never forwards to another forwarded address, or to itself", () => {
    for (const [from, to] of Object.entries(map)) { expect(to).not.toBe(from); expect(Object.hasOwn(map, to)).toBe(false); }
  });
  it("sends an old address to the copy that was kept and leaves others alone", () => {
    const [from, to] = Object.entries(map)[0];
    expect(keptAddress(from)).toBe(to.split("/").map(encodeURIComponent).join("/"));
    expect(keptAddress("/about")).toBe("/about-us");
    expect(keptAddress("/blog")).toBeNull();
    expect(keptAddress("/constructor")).toBeNull();
  });
});
