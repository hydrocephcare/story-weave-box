import { fireEvent, render, screen } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import ReadPrescription from "@/pages/health/ReadPrescription";
import { apart, inWords, medicineCalled, mergeReads } from "@/health/noteRead.js";
import { SHORTHAND, SHORTHAND_GROUPS, decode, lengthOf, pregnanciesOf, timesOf } from "@/health/shorthand.js";

const med = (x = {}) => ({ written: "Tab Amoxicillin 500mg TDS 5/7", name: "Amoxicillin", brand: "", strength: "500 mg", form: "tablet", amount: "1 tablet", times_written: "TDS", days_written: "5/7", route_written: "PO", for: "infections", sure: true, ...x });
const read = (medicines: unknown[], more = {}) => ({ kind: "prescription", readable: true, lines: [], medicines, conditions: [], findings: [], plan: [], summary: "A prescription.", ...more });

describe("doctors' shorthand", () => {
  it("knows how often", () => {
    expect(timesOf("BD")!.perDay).toBe(2); expect(timesOf("tds")!.slots).toEqual([true, true, false, true]);
    expect(timesOf("1x3")!.text).toBe("One each time: three times a day, about 8 hours apart"); expect(timesOf("1 tab x 2") === null || timesOf("1 tab x 2")!.perDay > 0).toBe(true);
    expect(timesOf("1-0-1")!.slots).toEqual([true, false, false, true]); expect(timesOf("q8h")!.perDay).toBe(3); expect(timesOf("6 hourly")!.perDay).toBe(4);
    expect(timesOf("nocte")!.slots).toEqual([false, false, false, true]); expect(timesOf("PRN")!.text).toBe("Only when you need it"); expect(timesOf("BD PC")!.text).toContain("after food");
    expect(timesOf("")).toBeNull(); expect(timesOf("[?]")).toBeNull(); expect(timesOf("500 mg")).toBeNull();
  });
  it("knows how long", () => { expect(lengthOf("5/7")).toBe("For 5 days"); expect(lengthOf("2/52")).toBe("For 2 weeks"); expect(lengthOf("1/12")).toBe("For 1 month"); expect(lengthOf("x 10 days")).toBe("For 10 days"); expect(lengthOf("120/80")).toBe(""); });
  it("knows gravida and para", () => {
    expect(pregnanciesOf("Para 2+0")).toBe("Has given birth 2 times; no pregnancy ended early"); expect(pregnanciesOf("G3P1+1")).toContain("1 pregnancy ended early");
    expect(pregnanciesOf("G4P2012")).toContain("2 living children"); expect(pregnanciesOf("PR 88")).toBe("");
  });
  it("reads a typed line and leaves everyday words alone", () => {
    const codes = decode("Tab amoxicillin 500mg TDS 5/7. TCA 2/52").map((x) => x.code); expect(codes).toEqual(["Tab", "TDS", "5/7", "TCA", "2/52"]);
    expect(decode("the cap is on top of my age")).toEqual([]); expect(decode("BP 120/80 PR 88")[1].full).toBe("pulse");
  });
  it("has every entry complete", () => { for (const s of SHORTHAND) { expect(s.codes.length && s.full && s.plain, s.codes[0]).toBeTruthy(); expect(SHORTHAND_GROUPS).toContain(s.group); } });
});

describe("two readings of one paper", () => {
  it("is sure only when both agree", () => {
    const r = mergeReads(read([med()]), read([med()]))!; expect(r.medicines[0]).toMatchObject({ name: "Amoxicillin", sure: true, strength: "500 mg", days: "For 5 days", slug: "amoxicillin" }); expect(r.unclear).toBe(0);
  });
  it("never shows a strength, a time or a length the two readings disagree on", () => {
    const m = mergeReads(read([med()]), read([med({ strength: "250 mg", times_written: "BD", days_written: "7/7" })]))!.medicines[0];
    expect(m).toMatchObject({ sure: false, strength: "", times: "", days: "" }); expect(m.check.join(" ")).toContain("500 mg or 250 mg");
  });
  it("warns about a name only one reader saw, or that has two readings", () => {
    const one = mergeReads(read([med(), med({ name: "Metformin", written: "Metformin 500mg" })]), read([med()]))!; expect(one.medicines[1].sure).toBe(false);
    const two = mergeReads(read([med({ name: "Losec", brand: "Losec", written: "Losec 40" })]), read([med({ name: "Lasix", brand: "Lasix", written: "Lasix 40" })]))!; expect(two.medicines).toHaveLength(1); expect(two.medicines[0].sure).toBe(false);
  });
  it("is not sure of a single reading or of an unknown name", () => {
    expect(mergeReads(read([med()]), null)!.medicines[0].sure).toBe(false);
    expect(mergeReads(read([med({ name: "Zzyrtol" })]), read([med({ name: "Zzyrtol" })]))!.medicines[0]).toMatchObject({ sure: false, to: "" });
  });
  it("finds brands, and gives nothing for an unreadable photo", () => {
    expect(medicineCalled("Augmentin")?.slug).toBe("amoxicillin-and-clavulanic-acid"); expect(apart("lasix", "losec")).toBe(3);
    expect(mergeReads({ readable: false }, null)).toBeNull(); expect(mergeReads(read([]), read([]))).toBeNull(); expect(inWords(mergeReads(read([med()]), null)!)).toContain("CHECK WITH THE PHARMACIST");
  });
});

it("decodes typed shorthand on the page", () => {
  render(<HelmetProvider><MemoryRouter initialEntries={["/read-prescription"]}><ReadPrescription /></MemoryRouter></HelmetProvider>);
  fireEvent.change(screen.getByLabelText("Shorthand"), { target: { value: "para 2+1" } }); expect(document.body.textContent).toContain("Has given birth 2 times; 1 pregnancy ended early");
});
