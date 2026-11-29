import { describe, expect, it } from "vitest";
import { extractSpotItems, isoWeekKey, selectSpotItems } from "../../api/_lib/examUtils.js";

describe("image-based spot exam source extraction", () => {
  const source = {
    id: "article-1",
    title: "Year 1 Anatomy Question Bank",
    category: "Year 1: Aponeurosis - Anatomy",
  };

  it("extracts a question, source answer and image URL from a question-bank section", () => {
    const content = [
      "## Q1: Identify the highlighted nerve",
      "![Posterior thigh dissection with a nerve labelled X](https://cdn.ompathstudy.com/spot/nerve.jpg)",
      "**Answer:**",
      "- Posterior cutaneous nerve of the thigh",
      "",
      "---",
      "## Q2: State two attachments",
      "![Pelvic dissection](https://cdn.ompathstudy.com/spot/pelvis.jpg)",
      "**Answer:**",
      "- Sacrotuberous ligament",
      "- Sacrospinous ligament",
    ].join("\n");
    const items = extractSpotItems(content, source);
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual(expect.objectContaining({
      question: "Identify the highlighted nerve",
      answer: "Posterior cutaneous nerve of the thigh",
      image_url: "https://cdn.ompathstudy.com/spot/nerve.jpg",
      discipline: "Gross Anatomy",
      source_article_id: "article-1",
    }));
  });

  it("does not create image questions without an answer or image", () => {
    const content = [
      "## Q1: Identify the structure",
      "![Image with no answer](https://cdn.ompathstudy.com/spot/no-answer.jpg)",
      "---",
      "## Q2: State the function",
      "**Answer:**",
      "- A supported answer with enough detail.",
    ].join("\n");
    expect(extractSpotItems(content, source)).toHaveLength(0);
  });

  it("deduplicates identical source image URLs", () => {
    const content = [
      "## Q1: Identify A",
      "![Same image](https://cdn.ompathstudy.com/spot/same.jpg)",
      "**Answer:** A named structure.",
      "---",
      "## Q2: Identify B",
      "![Same image reused](https://cdn.ompathstudy.com/spot/same.jpg)",
      "**Answer:** Another named structure.",
    ].join("\n");
    expect(extractSpotItems(content, source)).toHaveLength(1);
  });

  it("classifies histology and embryology collections separately", () => {
    expect(extractSpotItems(
      "## Q1: Identify the tissue\n![Histology slide](https://cdn.ompathstudy.com/h.jpg)\n**Answer:** Stratified squamous epithelium.",
      { ...source, category: "Year 1: Aponeurosis - Histology" },
    )[0].discipline).toBe("Histology");
    expect(extractSpotItems(
      "## Q1: Identify the stage\n![Embryology diagram](https://cdn.ompathstudy.com/e.jpg)\n**Answer:** Blastocyst.",
      { ...source, category: "Year 1: Aponeurosis - Embryology" },
    )[0].discipline).toBe("Embryology");
  });
});

describe("exam scheduling and selection", () => {
  it("uses ISO week numbering across year boundaries", () => {
    expect(isoWeekKey(new Date("2021-01-01T12:00:00Z"))).toBe("2020-W53");
    expect(isoWeekKey(new Date("2026-11-29T12:00:00Z"))).toBe("2026-W48");
  });

  it("selects unique images and distributes questions across disciplines", () => {
    const items = [
      { image_url: "a", discipline: "Gross Anatomy" },
      { image_url: "b", discipline: "Gross Anatomy" },
      { image_url: "c", discipline: "Histology" },
      { image_url: "d", discipline: "Embryology" },
      { image_url: "c", discipline: "Histology" },
    ];
    const selected = selectSpotItems(items, 4, "sectioned");
    expect(selected).toHaveLength(4);
    expect(new Set(selected.map((item) => item.image_url)).size).toBe(4);
    expect(new Set(selected.map((item) => item.discipline))).toEqual(new Set(["Gross Anatomy", "Histology", "Embryology"]));
  });

  it("keeps a reproducible mixed order for the same seed", () => {
    const items = ["a", "b", "c", "d", "e"].map((image_url) => ({ image_url, discipline: "Histology" }));
    expect(selectSpotItems(items, 5, "mixed", "week-1")).toEqual(selectSpotItems(items, 5, "mixed", "week-1"));
  });
});
