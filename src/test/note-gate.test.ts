import { describe, expect, it } from "vitest";
import { refuseNote } from "@/lib/noteClean";

const sentence = "Meningitis is inflammation of the membranes that surround the brain and the spinal cord, and it needs treatment without delay. ";
const good = `## Introduction\n\n${sentence.repeat(10)}\n\n## Treatment\n\n${sentence.repeat(12)}`;

describe("refuseNote: what may never be published", () => {
  it("lets a real note and a real paper through", () => {
    expect(refuseNote(good, { title: "Meningitis" })).toEqual([]);
    const paper = Array.from({ length: 30 }, (_, i) => `**${i + 1}. Which organism causes bacterial meningitis in this age group most often?**\nA. Streptococcus pneumoniae\nB. Neisseria meningitidis\nC. Candida albicans\nD. Giardia lamblia\n\nAnswer: B\nExplanation: It spreads by droplets.\n`).join("\n");
    expect(refuseNote(paper, { title: "Microbiology MCQs", kind: "mcq" })).toEqual([]);
  });
  it.each([
    ["raw file dump", `**Year 4 · Paediatrics**\n*Collection: 4TH YEAR ALL NOTES / PAEDS*\n\n${good}`, "Meningitis"],
    ["raw file dump", `Source collection: Year 1 papers\n\n${good}`, "Meningitis"],
    ["copied from an online quiz page", `Question 1\nNot yet answered\nMarked out of 1.00\nFlag question\n\n${good}`, "PAT 14"],
    ["a reply from an AI, not a note", `Please provide the medical content you wish to have reformatted.\n\n${good}`, "Notes"],
    ["a notice or timetable", good, "NOTICE TO ALL STUDENTS: class attendance"],
    ["a notice or timetable", good, "Year 3 Examination Timetable"],
    ["a list of answer letters", Array.from({ length: 40 }, (_, i) => `${i + 1}. ${"ABCDE"[i % 5]}`).join("\n"), "PAT answers"],
    ["under 350 real words", `## Malaria\n\n${sentence.repeat(3)}`, "Malaria"],
  ])("refuses: %s", (reason, text, title) => expect(refuseNote(text, { title })).toContain(reason));
  it("refuses a raw dump only when it is new", () => {
    const dump = `*Collection: 4TH YEAR ALL NOTES / PAEDS*\n\n${good}`;
    expect(refuseNote(dump, { title: "Meningitis" })).toEqual(["raw file dump"]);
    expect(refuseNote(dump, { title: "Meningitis", existing: true })).toEqual([]);
  });
  it("does not mistake medicine for a notice or an AI reply", () => {
    expect(refuseNote(`${good}\n\nPlease provide the patient with written advice on the vaccination schedule.`, { title: "Immunisation schedule" })).toEqual([]);
  });
});
