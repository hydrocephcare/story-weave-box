import { describe, expect, it } from "vitest";
import { PAGE_META, isKnownPath, isPrivatePath, searchTitle } from "@/lib/pageMeta";

describe("directory page metadata", () => {
  it("preserves unique fixed-page titles and descriptions within search snippet limits", () => {
    const pages = Object.values(PAGE_META);
    expect(new Set(pages.map((page) => page.title)).size).toBe(pages.length);
    expect(new Set(pages.map((page) => page.description)).size).toBe(pages.length);
    for (const page of pages) {
      expect(page.title.length, page.title).toBeLessThanOrEqual(60);
      expect(page.description.length, page.title).toBeLessThanOrEqual(158);
      expect(page.description.length, page.title).toBeGreaterThan(30);
    }
  });

  it("keeps the existing homepage and browse titles unchanged and branded", () => {
    expect(PAGE_META["/"].title).toBe("Kenya Escorts & Call Girls – Verified Listings | Escorts Hot");
    expect(PAGE_META["/browse"].title).toBe("Browse All Kenya Escorts & Call Girls | Escorts Hot");
  });

  it("keeps the existing locations, services and guides titles unchanged", () => {
    expect(PAGE_META["/locations"].title).toBe("Kenya Escort Locations – All Counties & Towns");
    expect(PAGE_META["/escorts"].title).toBe("Escorts in Kenya by Town – County Directory");
    expect(PAGE_META["/services"].title).toBe("Escort Services in Kenya – Massage, GFE, Overnight");
    expect(PAGE_META["/blog"].title).toBe("Kenya Escort Guides – City Guides & Advice");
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
  it("adds the first listing category and the existing brand suffix", () => {
    expect(searchTitle("Jane Doe", "Massage")).toBe("Jane Doe – Massage in Kenya | Escorts Hot");
  });

  it("removes an existing brand tail rather than duplicating it", () => {
    expect(searchTitle("Jane Doe | Escorts Hot", "Massage")).toBe("Jane Doe – Massage in Kenya | Escorts Hot");
  });

  it("keeps listing titles within the existing 60-character title limit", () => {
    const title = searchTitle("A very long profile name that needs shortening", "Massage and companionship");
    expect(title.length).toBeLessThanOrEqual(60);
  });
});
