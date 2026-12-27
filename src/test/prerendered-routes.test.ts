import { describe, expect, it } from "vitest";
import sections from "@/data/sections.json";
import { isPrerenderedStaticPath } from "../../functions/_lib/prerendered-routes";

describe("Cloudflare crawler prerender routing", () => {
  it("serves build-time HTML directly for the static SEO routes", () => {
    for (const path of [
      "/library/year-1/anatomy/histology/lecture-slides/lectures",
      "/notes/acute-kidney-injury",
      "/topic/rheumatoid-arthritis",
      "/topics",
      "/course-outlines/year-4",
      "/timetable/year-4",
      "/papers",
      "/dental/anatomy",
    ]) {
      expect(isPrerenderedStaticPath(path), path).toBe(true);
    }
  });

  it("gives search engines the pages of every past paper section", () => {
    for (const { slug } of sections) expect(isPrerenderedStaticPath(`/${slug}/units/any`), slug).toBe(true);
    expect(isPrerenderedStaticPath("/items")).toBe(false);
  });

  it("does not bypass dynamic crawler rendering for database-backed routes", () => {
    expect(isPrerenderedStaticPath("/mcqs")).toBe(false);
    expect(isPrerenderedStaticPath("/blog")).toBe(false);
    expect(isPrerenderedStaticPath("/exams")).toBe(false);
  });

  it("normalizes trailing slashes", () => {
    expect(isPrerenderedStaticPath("/library/year-1/")).toBe(true);
  });
  it("sends the written-out research pages to search engines", () => {
    expect(isPrerenderedStaticPath("/research/guides/data-cleaning-spss")).toBe(true);
  });
});
