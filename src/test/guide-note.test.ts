import { describe, expect, it } from "vitest";
import { plainGuide, splitPractice } from "@/lib/guideNote.js";
import { cleanNoteTitle } from "@/lib/noteClean.js";

const note = `## 1. Introduction – Why this matters
This guide is not a substitute for teaching. Fractures heal in stages.

---

## 2. Fractures
### 2.1 Healing
Callus forms first.

## 3. Empty

## Practice Questions

### Question 1
Which nerve is at risk in a humeral shaft fracture?
A. Radial
B. Ulnar
C. Median
D. Axillary

**Answer:** A
**Explanation:** It runs in the spiral groove.

### Question 2
Name the first stage of bone healing in adults.

**Answer:** Haematoma formation
`;

describe("guide notes", () => {
  it("drops talk about the guide, numbering and empty headings", () => {
    const out = plainGuide(note);
    expect(out).not.toMatch(/This guide|---|## \d|## Empty/);
    expect(out).toContain("## Overview\nFractures heal in stages.");
    expect(out).toContain("### Healing");
  });
  it("turns practice questions into cards and loses none", () => {
    const { body, mcqs, written } = splitPractice(note);
    expect(body).not.toContain("Question 1");
    expect(mcqs).toEqual([{ q: "Which nerve is at risk in a humeral shaft fracture?", o: ["Radial", "Ulnar", "Median", "Axillary"], a: 0, e: "It runs in the spiral groove." }]);
    expect(written[0].a).toBe("Haematoma formation");
  });
  it("leaves the text alone when a question is not understood", () => {
    const odd = note.replace("**Answer:** Haematoma formation", "");
    expect(splitPractice(odd)).toEqual({ body: odd, mcqs: [], written: [] });
  });
  it("names a guide by its subject", () => expect(cleanNoteTitle("Dermatology: Clinical Revision Guide")).toBe("Dermatology"));
});
