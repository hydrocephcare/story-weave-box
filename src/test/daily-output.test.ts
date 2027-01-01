import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { bankGoal, notePart } from "../../api/_lib/topicMaintenance.js";
import { refuse } from "../../scripts/git/push-main.mjs";
import { deployMessage } from "../../scripts/git/deploy-turn.mjs";
import { classify } from "../../scripts/workflows/outcome.mjs";

const read = (f: string) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");

describe("daily question sets", () => {
  it("gives a long note more questions than a short one, 40 at most", () => {
    expect(bankGoal("a".repeat(5000))).toBe(10);
    expect(bankGoal("a".repeat(15000))).toBe(30);
    expect(bankGoal("a".repeat(90000))).toBe(40);
  });
  it("writes extra questions from the part of the note that has none yet", () => {
    const note = Array.from({ length: 3000 }, (_, i) => `line ${i}`).join("\n");
    expect(notePart(note, 0).startsWith("line 0\n")).toBe(true);
    const later = notePart(note, 20);
    expect(note.indexOf(later)).toBeGreaterThan(8000);
    expect(later.length).toBeGreaterThan(11000);
    expect(notePart(note, 400).endsWith("line 2999")).toBe(true);
    expect(notePart("short note", 12)).toBe("short note");
  });
  it("counts only sets that got questions", () => {
    const code = read("scripts/topics/generate-note-banks.mjs");
    expect(code.indexOf("if (!size)")).toBeLessThan(code.indexOf("outcome.done()"));
  });
});

describe("daily topics", () => {
  it("treats a draft below the standard as held back, not as a broken run", () => {
    for (const m of ["summary not acceptable", "full topic page needs at least 8 applied examiner questions", "complete topic page requires at least 8 MCQs, 3 SAQs and 1 essay"])
      expect(classify(`Topic maintenance could not complete this task. (HTTP 500): ${m}`)).toBe("held");
    expect(classify("Topic maintenance could not complete this task. (HTTP 401)")).toBe("failed");
  });
});

describe("the main version", () => {
  it("takes content files from the daily jobs and nothing else", () => {
    const ok = () => "{}";
    expect(refuse(["public/topics/asthma.json", "src/data/topicAi/asthma.json", "public/image-sitemap.xml"], ok)).toBe("");
    for (const f of ["src/lib/seo.ts", "api/og-meta.ts", ".github/workflows/quality.yml", "public/topics/../../api/x.json", "package.json", "index.html"])
      expect(refuse([f], ok)).toContain("not a content file");
    expect(refuse(["public/topics/asthma.json"], () => "{broken")).toContain("not valid JSON");
    expect(refuse(["public/topics/old.json"], () => null)).toBe("");
  });
  it("lets every job that saves to main mark its commit", () => {
    for (const f of fs.readdirSync(".github/workflows")) {
      const w = read(".github/workflows/" + f);
      const saves = w.match(/scripts\/git\/(?:commit-generated|push-main)\.mjs/g)?.length ?? 0;
      if (!saves || /^(quality|main-sync)\.yml$/.test(f)) continue;
      expect(w, f).toContain("statuses: write");
      expect(w.match(/GH_TOKEN: \$\{\{ github\.token \}\}/g)?.length ?? 0, f).toBeGreaterThanOrEqual(saves);
      expect(w, f).not.toMatch(/git push origin (?:HEAD:)?main/);
    }
  });
});

describe("dates for search engines", () => {
  it("never gives a page the day the site was built", () => {
    expect(read("scripts/library/prerender.mjs")).not.toContain("?? today");
    expect(read("scripts/topics/prerender-topics.mjs")).toContain("writtenOn(t), indexable");
  });
  it("tells search engines about topic pages too", () => {
    expect(read("scripts/indexnow.mjs")).not.toMatch(/library-sitemap/);
  });
});

describe("how often the site is built", () => {
  const now = Date.parse("2027-01-02T12:00:00Z"), at = (h: number) => Math.round((now - h * 3_600_000) / 1000), skip = "[CF-Pages-Skip] ";
  it("lets daily jobs save quietly until ten hours after the last build", () => {
    expect(deployMessage("New pictures", `${at(1)} ${skip}Topic pages\0${at(4)} A release (#330)`, now)).toBe(`${skip}New pictures`);
    expect(deployMessage("New pictures", `${at(1)} ${skip}Topic pages\0${at(11)} A release (#330)`, now)).toBe("New pictures");
    // a merge whose notes carry the marker was not built either
    expect(deployMessage("New pictures", `${at(1)} A release (#330)\n\n* ${skip}one step\0${at(11)} Another (#329)`, now)).toBe("New pictures");
  });
  it("builds when the last build is not known", () => { expect(deployMessage("New pictures", "", now)).toBe("New pictures"); });
});
