import { describe, expect, it } from "vitest";
import { PAGE_META, isKnownPath, isPrivatePath, searchTitle } from "@/lib/pageMeta";

describe("directory page metadata", () => {
  it("keeps fixed-page titles and descriptions distinct and within snippet limits", () => {
    const pages = Object.values(PAGE_META);
    expect(new Set(pages.map((page) => page.title)).size).toBe(pages.length);
    expect(new Set(pages.map((page) => page.description)).size).toBe(pages.length);
    for (const page of pages) {
      expect(page.title.length, page.title).toBeLessThanOrEqual(60);
      expect(page.description.length, page.title).toBeLessThanOrEqual(158);
      expect(page.description.length, page.title).toBeGreaterThan(30);
    }
  });

  it("keeps the homepage and browse titles branded", () => {
    expect(PAGE_META["/"].title).toContain("Escorts Hot");
    expect(PAGE_META["/browse"].title).toContain("Escorts Hot");
  });

  it("recognises public directory routes and private account routes", () => {
    for (const path of ["/", "/browse", "/locations", "/escorts", "/services", "/blog", "/about", "/contact"]) {
      expect(isKnownPath(path), path).toBe(true);
      expect(isPrivatePath(path), path).toBe(false);
    }
    for (const path of ["/login", "/register", "/my-account", "/admin", "/search"]) {
      expect(isPrivatePath(path), path).toBe(true);
    }
    expect(isKnownPath("/this-page-does-not-exist")).toBe(false);
  });
});

describe("directory listing titles", () => {
  it("adds the listing category and brand suffix", () => {
    expect(searchTitle("Jane Doe", "Massage")).toBe("Jane Doe – Massage in Kenya | Escorts Hot");
  });

  it("removes an existing brand tail rather than duplicating it", () => {
    expect(searchTitle("Jane Doe | Escorts Hot", "Massage")).toBe("Jane Doe – Massage in Kenya | Escorts Hot");
  });

  it("keeps listing titles within the 60-character title limit", () => {
    const title = searchTitle("A very long profile name that needs shortening", "Massage and companionship");
    expect(title.length).toBeLessThanOrEqual(60);
  });
});
