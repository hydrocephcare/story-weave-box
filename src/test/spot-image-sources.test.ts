import { describe, expect, it } from "vitest";
import { extractArticleImageSources, parseSpotMcqs } from "../../api/_lib/spotImageSources.js";

describe("spot exam image sources", () => {
  it("reuses existing Markdown and featured images without duplicates", () => {
    const sources = extractArticleImageSources({
      id: "article-1",
      title: "Histology question bank",
      category: "Year 1: Aponeurosis - Histology",
      featured_image: "https://cdn.ompathstudy.com/images/rough-er.jpg",
      content: "Identify the organelle.\n\n![Rough endoplasmic reticulum on electron microscopy](https://cdn.ompathstudy.com/images/rough-er.jpg)\n\nAnswer: Rough endoplasmic reticulum.",
    });
    expect(sources).toHaveLength(1);
    expect(sources[0].image_alt).toContain("Rough endoplasmic reticulum");
    expect(sources[0].context).toContain("Answer");
  });

  it("keeps an image paired with its own heading and answer, not the next question", () => {
    const sources = extractArticleImageSources({
      id: "article-2",
      title: "Embryology spot bank",
      content: [
        "## Q80: Identify the anomaly",
        "",
        "![Oropharyngeal mass](https://cdn.ompathstudy.com/images/oropharyngeal-mass.jpg)",
        "",
        "**Answer:**",
        "- Anomaly: oropharyngeal teratoma",
        "- Basis: ectopic primordial germ cells",
        "",
        "## Q81: Identify another anomaly",
        "",
        "![Limb constriction bands](https://cdn.ompathstudy.com/images/limb-bands.jpg)",
        "",
        "**Answer:**",
        "- Anomaly: amniotic band syndrome",
      ].join("\\n"),
    });
    expect(sources).toHaveLength(2);
    expect(sources[0].context).toContain("ectopic primordial germ cells");
    expect(sources[0].context).not.toContain("amniotic band syndrome");
    expect(sources[1].context).toContain("amniotic band syndrome");
  });

  it("resolves approved same-site paper image paths", () => {
    const sources = extractArticleImageSources({
      title: "Clinical biochemistry past paper",
      category: "Year 2: Clinical Biochemistry",
      content: "![Chemical structure](/papers-img/bisphenol-a-question.png)",
    });
    expect(sources).toHaveLength(1);
    expect(sources[0].image_url).toBe("https://ompathstudy.com/papers-img/bisphenol-a-question.png");
  });

  it("rejects insecure and local image URLs", () => {
    const sources = extractArticleImageSources({
      title: "Unsafe source",
      content: "![remote](http://example.com/image.jpg) ![local](https://127.0.0.1/image.jpg)",
    });
    expect(sources).toHaveLength(0);
  });

  it("attaches the exact source image to a validated five-option question", () => {
    const source = {
      image_url: "https://cdn.ompathstudy.com/images/slide.jpg",
      image_alt: "Histology slide",
      category: "Year 1: Aponeurosis - Histology",
      article_title: "Aponeurosis histology spot review",
      article_id: "histology-article",
    };
    const result = parseSpotMcqs(JSON.stringify([{
      image_index: 0,
      question: "Which tissue is shown?",
      options: ["Dense regular connective tissue", "Hyaline cartilage", "Skeletal muscle", "Smooth muscle", "Elastic cartilage"],
      correct_answer: 1,
      explanation: "The caption identifies the tissue.",
    }]), [source]);
    expect(result).toHaveLength(1);
    expect(result[0].image_url).toBe(source.image_url);
    expect(result[0].image_alt).toBe("Medical spot examination image");
    expect(result[0].discipline).toBe("Histology");
    expect(result[0].section).toBe("Aponeurosis - Histology");
    expect(result[0].source_article_id).toBe("histology-article");
    expect(result[0].source_caption).toBe("Histology slide");
    expect(result[0].source_context).toBeUndefined();
  });

  it("rejects a question stem that copies the answer-bearing image caption", () => {
    const source = {
      image_url: "https://cdn.ompathstudy.com/images/rough-er.jpg",
      image_alt: "Rough endoplasmic reticulum on electron microscopy",
      article_title: "Cell histology",
    };
    const result = parseSpotMcqs(JSON.stringify([{
      image_index: 0,
      question: "Rough endoplasmic reticulum on electron microscopy is shown. Identify it.",
      options: ["Ectopic primordial germ cells", "Persistent primitive streak cells", "Neural crest cells", "Endodermal cells", "Pharyngeal arch mesenchyme"],
      correct_answer: 1,
    }]), [source]);
    expect(result).toHaveLength(0);
  });

  it("rejects five letter-only placeholder choices", () => {
    const source = {
      image_url: "https://cdn.ompathstudy.com/images/slide.jpg",
      image_alt: "Embryology diagram",
      category: "Year 1: Aponeurosis - Embryology",
      article_title: "Aponeurosis embryology",
      article_id: "embryology-article",
    };
    const result = parseSpotMcqs(JSON.stringify([{
      image_index: 0,
      question: "Which embryonic structure is shown?",
      options: ["A", "B", "C", "D", "E"],
      correct_answer: 1,
    }]), [source]);
    expect(result).toHaveLength(0);
  });

  it("rejects repeated image indices and malformed answer keys", () => {
    const source = {
      image_url: "https://cdn.ompathstudy.com/images/slide.jpg",
      image_alt: "Slide",
      category: "Year 1: Aponeurosis - Histology",
      article_title: "Aponeurosis histology spot review",
      article_id: "histology-article",
    };
    const result = parseSpotMcqs(JSON.stringify([
      { image_index: 0, question: "Q1", options: ["Option alpha", "Option beta", "Option gamma", "Option delta", "Option epsilon"], correct_answer: 0 },
      { image_index: 0, question: "Q2", options: ["Option alpha", "Option beta", "Option gamma", "Option delta", "Option epsilon"], correct_answer: 1 },
      { image_index: 1, question: "Q3", options: ["Option alpha", "Option beta", "Option gamma", "Option delta", "Option epsilon"], correct_answer: 1 },
    ]), [source]);
    expect(result).toHaveLength(1);
  });
});
