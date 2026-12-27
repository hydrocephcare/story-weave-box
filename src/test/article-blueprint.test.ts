import { describe, expect, it } from "vitest";
import { formatArticleBlueprint, getArticleBlueprint } from "../../api/_lib/articleBlueprint.js";

describe("subject-aware article blueprints", () => {
  it("uses a focused scope for a narrow paediatric scoring topic", () => {
    const blueprint = getArticleBlueprint("Apgar Score", "Year 4: Paediatrics");
    expect(blueprint.domain).toBe("paediatrics and neonatology");
    expect(blueprint.scope).toBe("focused");
    expect(blueprint.minimumSections).toBe(4);
    expect(blueprint.minimumQuestions).toBe(4);
    expect(blueprint.requiredAreas.join(" ")).toContain("age-specific");
  });

  it("uses comprehensive disease coverage for a broad clinical condition", () => {
    const blueprint = getArticleBlueprint("Peptic Ulcer Disease", "Internal Medicine");
    expect(blueprint.domain).toBe("clinical");
    expect(blueprint.scope).toBe("comprehensive");
    expect(blueprint.minimumWords).toBe(1200);
    expect(blueprint.minimumSections).toBe(10);
    expect(blueprint.minimumQuestions).toBe(8);
    expect(blueprint.requiredAreas.join(" ")).toContain("pathophysiology");
    expect(blueprint.requiredAreas.join(" ")).toContain("differential diagnosis");
  });

  it("recognises common clinical disease abbreviations from the topic title", () => {
    const blueprint = getArticleBlueprint("PUD", "Surgery");
    expect(blueprint.scope).toBe("comprehensive");
    expect(blueprint.domain).toContain("surgery");
    expect(blueprint.requiredAreas.join(" ")).toContain("pathophysiology");
  });

  it("recognises broad clinical investigations without forcing disease headings", () => {
    const blueprint = getArticleBlueprint("Liver Function Tests", "Internal Medicine");
    expect(blueprint.domain).toBe("clinical investigation");
    expect(blueprint.scope).toBe("standard");
    expect(blueprint.requiredAreas.join(" ")).toContain("reference ranges");
    expect(blueprint.requiredAreas.join(" ")).toContain("interpretation");
  });

  it("uses anatomy-specific content rather than disease headings", () => {
    const blueprint = getArticleBlueprint("Femoral Triangle Anatomy", "Anatomy");
    expect(blueprint.domain).toBe("anatomy");
    expect(blueprint.requiredAreas.join(" ")).toContain("arterial supply");
    expect(blueprint.requiredAreas.join(" ")).toContain("innervation");
  });

  it("renders a readable quality gate for both writer and reviewer", () => {
    const blueprint = getArticleBlueprint("Apgar Score", "Paediatrics");
    const prompt = formatArticleBlueprint(blueprint);
    expect(prompt).toContain("Primary subject: paediatrics and neonatology");
    expect(prompt).toContain("4 substantive numbered sections");
    expect(prompt).toContain("4 answered exam questions");
  });
});
