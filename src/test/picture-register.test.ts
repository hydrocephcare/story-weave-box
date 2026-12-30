import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { buildIndex, find, partsOf } from "../../scripts/pictures/match.mjs";

const kinds = ["article", "topic", "mcq", "flashcard", "essay"];
const pic = (d: string, g = "", c = "BruceBlaus") => ({ u: c, c, w: 1200, h: 900, l: "CC BY-SA 4.0", d, g });

describe("picture register", () => {
  it("never gives the same picture to two pages", () => {
    const reserved: string[] = JSON.parse(fs.readFileSync("scripts/pictures/reserved.json", "utf8"));
    const seen = new Set(reserved), twice: string[] = [];
    for (const kind of kinds) for (const refs of Object.values(JSON.parse(fs.readFileSync(`public/pictures/${kind}.json`, "utf8"))) as string[][])
      for (const ref of refs) { const file = ref.slice(2); if (seen.has(file)) twice.push(file); seen.add(file); }
    for (const f of fs.readdirSync("public/pictures/more")) for (const refs of Object.values(JSON.parse(fs.readFileSync(`public/pictures/more/${f}`, "utf8"))) as string[][])
      for (const ref of refs) { const file = ref.slice(2); if (seen.has(file)) twice.push(file); seen.add(file); }
    expect(twice).toEqual([]);
  });

  it("matches the subject, not the artist or another organ", () => {
    const ix = buildIndex({
      "a/aa/Brain_stem_sagittal.svg": pic("Brain stem, by Patrick J. Lynch", "Lynch illustrations", "Patrick J. Lynch"),
      "a/ab/Carotid_artery_stenosis.png": pic("Carotid artery stenosis"),
      "a/ac/Renal_artery_stenosis.png": pic("Renal artery stenosis"),
    });
    expect(find(ix, "Lynch syndrome")).toEqual([]);
    expect(find(ix, "Renal artery stenosis", { parts: partsOf("Renal artery stenosis") }).map((h: { p: { f: string } }) => h.p.f)).toEqual(["a/ac/Renal_artery_stenosis.png"]);
  });
});
