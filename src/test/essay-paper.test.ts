import { describe, expect, it } from "vitest";
import { parseSaq } from "@/lib/essayPaper";

describe("published essay and SAQ paper parsing", () => {
  it("groups numbered question headings with their model answers", () => {
    const content = [
      "# Obstetrics Mock Paper",
      "Instructions: Answer all questions.",
      "## Question 1 — Antenatal care (4 marks)",
      "**Question**",
      "a. Define antenatal care. (1 mark)",
      "b. State three investigations. (3 marks)",
      "**Model answer**",
      "Antenatal care is planned care.",
      "- Full blood count",
      "- Blood group",
      "## Question 2 — Pre-eclampsia (4 marks)",
      "**Question**",
      "a. Define pre-eclampsia. (1 mark)",
      "**Model answer**",
      "Pre-eclampsia is new hypertension after 20 weeks.",
      "## Question 3 — Eclampsia (20 marks)",
      "**Question**",
      "A woman presents with a seizure.",
      "**Model answer**",
      "### Immediate management",
      "1. Protect the airway.",
      "2. Give magnesium sulphate.",
    ].join("\n");

    const parsed = parseSaq(content);
    expect(parsed).not.toBeNull();
    expect(parsed?.items).toHaveLength(3);
    expect(parsed?.items[0].stem).toContain("Antenatal care (4 marks)");
    expect(parsed?.items[0].stem).toContain("Define antenatal care");
    expect(parsed?.items[0].answer).toContain("- Full blood count");
    expect(parsed?.items[2].answer).toContain("### Immediate management");
  });

  it("recognises numbered headings with a full stop as used in note-based CAT papers", () => {
    const content = [
      "# Gynaecology CAT",
      "# Section A: Short-answer questions",
      "## Question 1. Abnormal uterine bleeding (10 marks)",
      "**(a)** Define AUB.",
      "### Model answer",
      "AUB is abnormal uterine bleeding.",
      "## Question 2. Fibroids (5 marks)",
      "Explain the types.",
      "### Model answer",
      "Fibroids are benign myometrial tumours.",
      "## Question 3. PID (5 marks)",
      "List features.",
      "### Model answer",
      "Features include pelvic pain.",
    ].join("\n");
    const parsed = parseSaq(content);
    expect(parsed?.items).toHaveLength(3);
    expect(parsed?.items[0].stem).toContain("Abnormal uterine bleeding");
    expect(parsed?.items[0].answer).toContain("AUB is abnormal");
  });

  it("accepts model-answer headings with descriptive suffixes", () => {
    const content = [
      "## Question 1. Comparison (5 marks)",
      "Compare the conditions.",
      "### Model answer — comparison",
      "The conditions differ in their location.",
      "## Question 2. Clinical case (5 marks)",
      "A patient presents.",
      "### Model answer",
      "Assess and manage the patient.",
      "## Question 3. Prevention (5 marks)",
      "List measures.",
      "### Model answer",
      "Vaccination and screening.",
    ].join("\n");
    expect(parseSaq(content)?.items).toHaveLength(3);
    expect(parseSaq(content)?.items[0].answer).toContain("The conditions differ");
  });

  it("continues to support the older bold-numbered paper format", () => {
    const content = [
      "**1. First question**",
      "**Model answer:** First answer.",
      "**2. Second question**",
      "**Model answer:** Second answer.",
      "**3. Third question**",
      "**Model answer:** Third answer.",
    ].join("\n");
    expect(parseSaq(content)?.items).toHaveLength(3);
  });

  it("does not classify ordinary notes as an essay paper", () => {
    expect(parseSaq("## Introduction\nOrdinary study notes without question-answer pairs.")).toBeNull();
  });
});
