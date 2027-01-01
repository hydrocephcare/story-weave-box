import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { essayParts, sentences } from "@/lib/essayLayout";
import { onlyFair, repaired, standsOut } from "../../supabase/functions/_shared/fairMcq.js";
import { applyFixes } from "../../api/_lib/fairDesk.js";
import { tidyMcqs } from "@/components/TopicPractice";

const long = { question: "What change is seen in the myometrium in adenomyosis?", options: ["Atrophy", "Scarring", "Calcification", "No change", "Smooth-muscle hypertrophy and hyperplasia"], correct_answer: 4, explanation: "Smooth muscle hypertrophy and hyperplasia surround the glands." };
const better = { right: "Smooth-muscle hypertrophy and hyperplasia", wrong: ["Smooth-muscle atrophy with fatty replacement", "Diffuse fibrosis with dystrophic calcification", "Coagulative necrosis with neutrophil infiltrate", "Hyaline change of the small uterine arteries"] };
describe("questions nobody can pass by length", () => {
  it("sees the longest answer whatever the number of options", () => {
    expect(standsOut(long.options, 4)).toBe(true); expect(standsOut(long.options, 1)).toBe(false); expect(standsOut(["Aspirin", "Heparin", "Warfarin"], 2)).toBe(false);
  });
  it("accepts a repair that keeps the answer and refuses one that changes it", () => {
    expect(repaired(long, better)?.options[4]).toBe(better.right);
    expect(repaired(long, { ...better, right: "Glandular metaplasia without inflammation" })).toBeNull();
    expect(repaired(long, { right: better.right, wrong: ["Atrophy", "Scarring", "Calcium", "None"] })).toBeNull();
    expect(repaired({ ...long, options: [...long.options.slice(0, 4), "Give 20 mg"] }, { ...better, right: "Give 40 mg" })).toBeNull();
  });
  it("leaves a question out when the second reader does not find the answer", async () => {
    const write = async () => JSON.stringify({ items: [{ i: 0, ...better }] });
    expect(await onlyFair([long], { write, answer: async () => '{"answers":[{"i":0,"a":4}]}' })).toHaveLength(1);
    expect(await onlyFair([long], { write, answer: async () => '{"answers":[{"i":0,"a":1}]}' })).toHaveLength(0);
    expect(await onlyFair([long], { write: async () => { throw new Error("busy"); }, answer: write })).toHaveLength(0);
  });
  it("saves only over the question it was made for", () => {
    const f = repaired(long, better)!;
    expect(applyFixes([long, { ...long, question: "Another?" }], [f]).changed).toBe(1);
    expect(applyFixes([{ ...long, correct_answer: 2 }], [f]).changed).toBe(0);
  });
  it("does not show one that can be guessed on a topic page", () => {
    expect(tidyMcqs([{ q: long.question, o: long.options, a: 4, e: "" }, { q: "Which vessel?", o: ["Aorta", "Vena cava", "Portal vein"], a: 0, e: "" }])).toHaveLength(1);
  });
});
describe("essay answers", () => {
  it("gives every part its heading, its marks and its points", () => {
    const p = essayParts("Aetiology and Pathophysiology (4 marks): Adenomyosis is defined by glands in the muscle. P. falciparum is not involved. Clinical Features (4 marks): Patients present with menorrhagia, e.g. Heavy flow. The uterus is boggy.");
    expect(p.map((x) => [x.h, x.marks, x.points.length])).toEqual([["Aetiology and Pathophysiology", 4, 2], ["Clinical Features", 4, 2]]);
    expect(essayParts("**Causes (4 marks)** Endometriosis is common. It hurts.\n\n**Management** Give NSAIDs.").map((x) => [x.h, x.marks])).toEqual([["Causes", 4], ["Management", null]]);
    expect(essayParts("Anatomy and Relations: 5 marks The IVC is the main vein. It is large. Course: 3 marks It ascends.").map((x) => [x.h, x.marks])).toEqual([["Anatomy and Relations", 5], ["Course", 3]]);
    expect(essayParts("Etiology and Transmission: Caused by a parasite. Mechanism of Disease: Amastigotes invade.").map((x) => x.h)).toEqual(["Etiology and Transmission", "Mechanism of Disease"]);
    expect(essayParts("The **liver** is large. It sits under the ribs.")).toHaveLength(1);
  });
  it("loses no words", () => {
    for (const s of ["adenomyosis", "endometriosis", "hiv-and-aids", "asthma"]) for (const e of JSON.parse(fs.readFileSync(`public/topics/${s}.json`, "utf8")).ai?.essays ?? []) {
      const w = (t: string) => t.toLowerCase().match(/[a-z]{3,}/g)!.filter((x) => !/^(marks?|mks?)$/.test(x)).length;
      expect(w(essayParts(e.answer).map((p) => `${p.h} ${p.points.join(" ")} ${p.raw ?? ""}`).join(" "))).toBe(w(e.answer));
    }
    expect(sentences("Seen in S. aureus. It is common.")).toHaveLength(2);
  });
});
