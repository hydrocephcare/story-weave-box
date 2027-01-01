import { describe, expect, it } from "vitest";
import { alertOf, alertsFrom, regionsNamed, regionsOf, standingIn } from "@/health/regions.js";
import { forReader, nearness } from "@/lib/forReader.js";
import { comingBack, lastTime, YEARLY } from "@/next/yearly.js";
import { openTo } from "@/next/rules.js";

const n = (title: string, section = "world") => ({ title, info: { section } });
describe("the reader's country first", () => {
  it("keeps local stories of other countries away and lets research through", () => {
    for (const t of ["Arua, Uganda: Woman Dies in Stampede After Police Enforce Ebola Restrictions at Illegal Disco", "Northern Ireland woman with Crohn's disease declines surgery while living in her car", "At least 69 die in Sudan's RSF-run prison in a week, doctors group says", "Why a 26\u2011Year\u2011Old from Leicestershire Traveled to Gujarat for Endometriosis Surgery"]) expect(nearness(n(t), "Kenya"), t).toBe(2);
    for (const t of ["Nigeria Lassa Fever: 288 Deaths, Fatality Rate 22.3%", "New ERK inhibitor strategy to beat breast cancer drug resistance \u2013 US study", "Mpox clade Ia spreads locally in Germany for the first time: what has changed"]) expect(nearness(n(t), "Kenya"), t).toBe(1);
    expect(nearness(n("Kenya Doctors Still Await Sh150 Million Salary Arrears, KMPDU Reports", "kenya"), "Kenya")).toBe(0);
    expect(nearness(n("Kenya Doctors Still Await Sh150 Million Salary Arrears, KMPDU Reports", "kenya"), "Australia")).toBe(2);
  });
  it("never leaves the list nearly empty", () => { const l = [n("Ghana clinic opens"), n("Togo clinic opens")]; expect(forReader(l, "Australia")).toHaveLength(2); });
});
describe("illness by county", () => {
  it("knows all 47 counties and careful names", () => {
    expect(regionsOf("KE")!.names).toHaveLength(47);
    expect(regionsNamed("Cases in West Virginia and Georgia", "US")).toEqual(["West Virginia"]);
    expect(regionsNamed("Cholera in Rivers State and Lagos", "NG")).toEqual(["Lagos", "Rivers"]);
    expect(regionsNamed("Murang\u2019a and Homa\u2011Bay", "KE")).toEqual(["Homa Bay", "Murang'a"]);
  });
  it("names a county only where a sentence speaks of cases", () => {
    const s = { title: "Kenya measles vaccine gap", slug: "m", created_at: "2026-12-29", content: "<p>CHPs in Kakamega County say families skip the dose.</p><p>Mandera, Garissa and Wajir report the highest measles case numbers.</p>" };
    expect(alertOf(s, "KE")!.regions).toEqual(["Garissa", "Mandera", "Wajir"]);
    expect(alertOf({ title: "Kenya's first Ebola outbreak is over", content: "<p>The declaration was made in Nairobi once 42 days had gone without another confirmed infection. The outbreak is over in Nairobi.</p>" }, "KE")?.regions ?? []).not.toContain("Mombasa");
    expect(alertsFrom([s, { ...s, created_at: "2026-12-30", slug: "n", content: "<p>Two deaths in Siaya.</p>" }], "KE")).toMatchObject([{ id: "measles", to: "/news/n", regions: ["Garissa", "Mandera", "Siaya", "Wajir"] }]);
    expect(alertsFrom([{ ...s, created_at: "2026-12-31", title: "Kenya's measles outbreak is over", content: "<p>Cases in Garissa.</p>" }, s], "KE")).toEqual([]);
    expect(standingIn("KE", "Siaya")[0]).toMatchObject({ id: "malaria" });
  });
});
describe("calls that come back every year", () => {
  it("shows the next first, and not one that is already open", () => {
    const l = comingBack(openTo, "KE", "2027-01-01", [{ title: "Chevening Scholarship 2027", organiser: "FCDO" }]);
    expect(l[0].id).toBe("kmtc-march"); expect(l[0].next).toBe("2027-01-07"); expect(l.some((y) => y.id === "chevening")).toBe(false);
    expect(comingBack(openTo, "AU", "2027-01-01").map((y) => y.id)).toEqual(["chevening"]);
    for (const y of YEARLY) { expect(y.url).toMatch(/^https:/); expect(lastTime(y)).toMatch(/202\d/); }
  });
});
