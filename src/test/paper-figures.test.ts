import { describe, expect, it } from "vitest";
// @ts-ignore plain JS module
import { estimateFigures, needsFigure, normQuestion } from "../../api/_lib/paperFigures.js";

const content = ["1. What is asthma?\nA. x", "2. Name the drug.\nA. y", "3. Identify the rhythm shown in the ECG below:\nA. z", "4. Which is NOT a cause?\nA. w", "5. A child with a barking cough, X-ray shown below.\nA. v"].join("\n");

describe("paper figure estimation", () => {
  it("flags only questions that point at a figure", () => {
    expect(needsFigure("Identify the rhythm shown in the ECG below:")).toBe(true);
    expect(needsFigure("Which of the following is NOT a cause of asthma?")).toBe(false);
  });
  it("estimates the page from where the question number sits in the text", () => {
    const mcqs = [1, 2, 3, 4, 5].map((n, i) => ({ n, q: ["What is asthma?", "Name the drug.", "Identify the rhythm shown in the ECG below:", "Which is NOT a cause?", "A child with a barking cough, X-ray shown below."][i] }));
    const f = estimateFigures(content, mcqs, 5);
    expect(f.map((x: any) => x.q)).toEqual([normQuestion("Identify the rhythm shown in the ECG below:"), normQuestion("A child with a barking cough, X-ray shown below.")]);
    expect(f[0].page).toBeLessThan(f[1].page);
    expect(f.every((x: any) => x.page >= 1 && x.page <= 5)).toBe(true);
  });
  it("returns nothing without text, pages or question numbers", () => {
    expect(estimateFigures("", [{ n: 1, q: "see below" }], 3)).toEqual([]);
    expect(estimateFigures(content, [{ n: 1, q: "see below" }], 0)).toEqual([]);
    expect(estimateFigures(content, [{ q: "see below" }], 3)).toEqual([]);
  });
});

import { canonUnit } from "@/components/UnitWrittenQuestions";
describe("unit matching for written questions", () => {
  it("treats naming variants as one unit", () => {
    expect(canonUnit("Paediatrics and Child Health")).toBe(canonUnit("Paediatrics"));
    expect(canonUnit("Obstetrics and Gynaecology")).toBe(canonUnit("O&G"));
    expect(canonUnit("Behavioural Sciences")).toBe(canonUnit("Psychiatry"));
    expect(canonUnit("Surgery")).not.toBe(canonUnit("Pathology"));
  });
});
