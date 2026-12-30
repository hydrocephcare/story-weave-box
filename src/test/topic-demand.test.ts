import { describe, expect, it } from "vitest";
import { subjectOf, wantedTopics } from "../../scripts/topics/wanted.mjs";
import { readViews } from "../../scripts/topics/demand.mjs";
import { caption, fits, goal, sameSet, searchFor } from "../../scripts/pictures/topic-pictures.mjs";

describe("topics follow what people look up", () => {
  const index = [{ s: "malaria", n: "Malaria" }, { s: "gout", n: "Gout" }];
  it("counts a search under its topic and offers a page for one that found nothing", () => {
    expect(subjectOf("Malaria MCQs")).toBe("malaria");
    const { score, missing } = wantedTopics(index, { searches: [{ query: "gout notes", n: 4, nothing: 0 }, { query: "gluteus maximus", n: 6, nothing: 6 }, { query: "0712 345 678", n: 1, nothing: 1 }] }, { malaria: 9000, gout: 10 });
    expect(score.get("gout")).toBeGreaterThan(score.get("malaria") as number);
    expect(missing.map((m: { slug: string }) => m.slug)).toEqual(["gluteus-maximus"]);
  });
  it("adds up reading figures through renames", () => {
    const totals: Record<string, number> = {};
    readViews({ query: { normalized: [{ from: "septic shock", to: "Septic shock" }], redirects: [{ from: "Septic shock", to: "Sepsis" }], pages: { 1: { title: "Sepsis", pageviews: { a: 5, b: null, c: 7 } } } } }, [{ slug: "septic-shock", title: "septic shock" }], totals);
    expect(totals).toEqual({ "septic-shock": 12 });
  });
});

describe("pictures of a topic", () => {
  const x = (d: string, g = "Medicine") => ({ u: "a", c: "a", w: 1200, h: 900, l: "CC BY 4.0", d, g });
  it("takes medical pictures and leaves adverts, history and foreign labels", () => {
    expect(fits("a/aa/Asthma_airway.png", x("The airway in asthma"))).toBe(true);
    for (const f of ["a/aa/Schenck%27s_Seaweed_Tonic.jpg", "a/aa/A_beggar_with_cane_Wellcome_L0001.jpg", "a/aa/World_Asthma_Day.jpg", "a/aa/Asthma_(fr).svg"]) expect(fits(f, x("disease")), f).toBe(false);
    expect(fits("a/aa/Small.jpg", { ...x("lung disease"), w: 300 })).toBe(false);
  });
  it("wants three, or four on a long page, and never two of one set", () => {
    expect([goal(8), goal(13)]).toEqual([3, 4]);
    expect(sameSet("a/aa/Scoliosis_(1)_front.jpg")).toBe(sameSet("b/bb/Scoliosis_(2)_back.jpg"));
  });
  it("searches by the words of the name", () => { expect(searchFor("Septic Shock (adults)")).toBe("intitle:Septic intitle:Shock filetype:bitmap|drawing"); expect(searchFor("a")).toBeNull(); });
  it("gives a caption without file numbers", () => { expect(caption("a/aa/Blausen_0620_Lungs.png", x(""))).toBe("Lungs"); });
});
