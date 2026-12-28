import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isFinished, readForASecond, type Block } from "@/lib/finishedReading";
import { rankNext, subjectOf } from "@/lib/readNext";
import type { TopicIndexItem } from "@/lib/topics";

const topic = (s: string, n: string, c: string): TopicIndexItem => ({ s, n, c, y: [4], d: 5, q: 0, i: 0, a: [], ai: 1, w: 900 }) as unknown as TopicIndexItem;
const index = [
  topic("asthma", "Asthma", "Medicine"), topic("status-asthmaticus", "Status asthmaticus", "Medicine"), topic("copd", "COPD", "Medicine"), topic("pneumonia", "Pneumonia", "Medicine"), topic("heart-failure", "Heart failure", "Medicine"),
  topic("childhood-asthma", "Childhood asthma", "Paediatrics"), topic("femur", "Femur", "Anatomy"), topic("schizophrenia", "Schizophrenia", "Psychiatry"),
];
const about = { title: "Asthma", course: "Medicine" };
const names = (o: Partial<Parameters<typeof rankNext>[0]> = {}) => rankNext({ about, linked: [], index, seed: "a", ...o }).map((x) => x.title);

describe("what to read next", () => {
  it("offers only the same thing or the same course", () => {
    const got = names();
    expect(got).toContain("COPD");
    expect(got).toContain("Childhood asthma");
    expect(got).not.toContain("Femur");
    expect(got).not.toContain("Schizophrenia");
    expect(got).not.toContain("Asthma");
  });
  it("puts what was read last and prefers what has a picture", () => {
    const paths = rankNext({ about, linked: [], index, seed: "a" });
    const pneumonia = paths.find((x) => x.title === "Pneumonia")!;
    expect(names({ read: new Set([pneumonia.to]) }).at(-1)).toBe("Pneumonia");
    expect(names({ hasPicture: (x) => x.title === "Pneumonia" }).slice(0, 2)).toContain("Pneumonia");
  });
  it("changes from visit to visit, and steps back what was offered before", () => {
    expect(new Set([..."abcdefgh"].map((seed) => names({ seed }).join())).size).toBeGreaterThan(1);
    const first = rankNext({ about, linked: [], index, seed: "a" })[0];
    expect(rankNext({ about, linked: [], index, seed: "a", offered: { [first.to]: 4 } })[0].to).not.toBe(first.to);
  });
  it("knows the course from a note's unit", () => {
    expect(subjectOf("Year 4: Internal Medicine")).toBe("Medicine");
    expect(subjectOf("Year 5: Paediatrics and Child Health")).toBe("Paediatrics");
  });
});

describe("finished reading", () => {
  const page = (): Block[] => Array.from({ length: 10 }, () => ({ words: 70, left: 70 }));
  it("does not count scrolling to the end", () => {
    const p = page();
    for (const b of p) readForASecond([b]);
    expect(isFinished(p, true)).toBe(false);
  });
  it("counts a page that was read, once its end is reached", () => {
    const p = page();
    for (const b of p) for (let s = 0; s < 9; s++) readForASecond([b]);
    expect(isFinished(p, false)).toBe(false);
    expect(isFinished(p, true)).toBe(true);
  });
});

it("reader pages never say how or when a page is made", () => {
  for (const f of ["pages/TopicPage.tsx", "pages/BlogPost.tsx", "pages/StaticNote.tsx", "pages/MyWeek.tsx", "pages/Imed.tsx", "components/ReadingDone.tsx", "components/dental/DentalSimilar.tsx"]) {
    const text = readFileSync(`src/${f}`, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/ .*$/gm, "");
    expect(text, f).not.toMatch(/being written|still working on|on its way|could not be written|second check|medically checked|final medical check|full page (opens|follows)|Writing your/i);
  }
});
