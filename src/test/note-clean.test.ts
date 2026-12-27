import { describe, expect, it } from "vitest";
import { cleanNote, htmlToMarkdown, leadSentence } from "@/lib/noteClean";
import { preprocessContent } from "@/lib/blog-content";

describe("cleanNote", () => {
  it("takes out slide credits and keeps the medicine", () => {
    const out = cleanNote("# Liver Cirrhosis\n● 435 slides.\n● Done by: Lina & Khalid\n● Revised by: Luluh\n● Ascites: give spironolactone 100 mg\n● Portal pressure > 12 mmHg\n● Low albumin\n", { title: "Liver Cirrhosis" });
    expect(out).not.toMatch(/Done by|Revised by|435|●/);
    expect(out).toContain("spironolactone 100 mg");
    expect(out).toContain("> 12 mmHg");
  });

  it("gives a heading saved on one line its list back", () => {
    expect(cleanNote("### Causes of Jaundice 1. Haemolysis 2. Reduced uptake 3. Cholestasis\n")).toBe("### Causes of Jaundice\n\n1. Haemolysis\n2. Reduced uptake\n3. Cholestasis\n");
    expect(cleanNote("### Pathway - Red cells break down - Biliverdin forms - Bilirubin forms\n")).toBe("### Pathway\n\n- Red cells break down\n- Biliverdin forms\n- Bilirubin forms\n");
  });

  it("separates a heading from the first row of its table", () => {
    expect(cleanNote("### Types| Feature | HSV-1 |\n|---|---|\n| Site | Mouth |\n")).toBe("### Types\n\n| Feature | HSV-1 |\n|---|---|\n| Site | Mouth |\n");
  });

  it("calms shouting headings and keeps short forms", () => {
    expect(cleanNote("## SECTION B: SELF-SUFFICIENCY IN GROWTH SIGNALS (8 Questions)\n\nText here.\n")).toContain("## Section B: self-sufficiency in growth signals (8 Questions)");
  });

  it("keeps every question, option and answer of a paper", () => {
    const paper = Array.from({ length: 6 }, (_, i) => `${i + 1}. Question text number ${i + 1}?\nA. First\nB. Second\nC. Third\nD. Fourth\nAnswer: B`).join("\n\n");
    const out = cleanNote(paper, { kind: "mcq" });
    for (let i = 1; i <= 6; i++) expect(out).toContain(`Question text number ${i}?`);
    expect(out.match(/^Answer: B$/gm)).toHaveLength(6);
    expect(out.match(/^D\. Fourth$/gm)).toHaveLength(6);
  });

  it("keeps pictures, numbering and tables of a page written as HTML", () => {
    const out = htmlToMarkdown('<ol><li>One</li><li>Two</li></ol><figure><img src="https://x.org/a.png" alt="A"><figcaption>Neural crest</figcaption></figure><table><tr><th>F</th><th>M</th></tr><tr><td>Divisions</td><td>One</td></tr></table>');
    expect(out).toContain("1. One\n2. Two");
    expect(out).toContain("![Neural crest](https://x.org/a.png)");
    expect(out).toContain("| F | M |\n| --- | --- |\n| Divisions | One |");
  });

  it("gives choices saved without spaces a line each", () => {
    expect(cleanNote("Holometabolous insects have?\na) 2 life stagesb) 3 life stagesc) 4 life stages (mice)d) 5 life stages\nAnswer: C\n", { kind: "mcq" })).toContain("A. 2 life stages\nB. 3 life stages\nC. 4 life stages (mice)\nD. 5 life stages\nAnswer: C");
  });

  it("does not use a run of dashes as the introduction", () => {
    expect(leadSentence("- Portal hypertension from cirrhosis: - Ascites - Splenomegaly - Varices in the gullet\n\nCirrhosis is the late stage of long-lasting inflammation of the liver.\n")).toMatch(/^Cirrhosis is/);
  });

  it("keeps a mnemonic letter joined to its word", () => {
    expect(preprocessContent("The name is a mnemonic: **A**ppearance and **P**ulse.")).toContain("**A**ppearance and **P**ulse");
    expect(preprocessContent("See the **Label**Text after it here.")).toContain("**Label** Text");
  });

  it("gives the same result when run twice", () => {
    const once = cleanNote("## SEPSIS\n\n- **A**: one point - **B**: another point\n");
    expect(cleanNote(once)).toBe(once);
  });
});
