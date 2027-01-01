import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import AskDoctor from "@/pages/health/AskDoctor";
import { needsHospital, notesFor, readDoctor, readMore, readQuestion, readReply, safeAnswer, withoutContacts } from "@/health/care.js";
import { fromUs, makePass, passCookies, whoIs } from "../../functions/_lib/pass.js";

const env = { DATABASE_URL: "postgres://test" }, id = "0b0e7f5e-1111-4222-8333-444455556666";
const ask = (text: string, more = {}) => readQuestion({ text, age: "18 to 39 years", sex: "Woman", ...more }) as { error?: string; level: number; body: string; title: string; all: boolean };
const from = (cookie: string, url = "https://www.ompathstudy.com/api/care") => new Request(url, { headers: { cookie } });

describe("one sign-in for every site", () => {
  it("knows the reader it gave the note to, and nobody else", async () => {
    const pass = await makePass(env, id); expect(await whoIs(from(`a=1; ompath_pass=${pass}`), env)).toBe(id);
    expect(await whoIs(from(`ompath_pass=${pass.replace("0b0e", "0b0f")}`), env)).toBe(""); expect(await whoIs(from(`ompath_pass=${pass}x`), env)).toBe(""); expect(await whoIs(from(""), env)).toBe("");
    expect(await whoIs(from(`ompath_pass=${pass}`), { DATABASE_URL: "another" })).toBe(""); expect(await whoIs(from(`ompath_pass=${pass}`), env, Date.now() + 15 * 86400_000)).toBe("");
  });
  it("keeps the note away from scripts and shares it with our own sites only", async () => {
    const [note, name] = passCookies(new Request("https://www.ompathstudy.com/"), await makePass(env, id), "Sam"); expect(note).toContain("HttpOnly"); expect(note).toContain("Domain=ompathstudy.com; Secure"); expect(name).not.toContain("HttpOnly");
    expect(passCookies(new Request("http://localhost/"), "")[0]).toContain("Max-Age=0");
    const post = (origin?: string) => ({ headers: new Headers(origin ? { origin } : {}) }) as Request;
    expect(fromUs(post("https://health.ompathstudy.com"))).toBe(true); expect(fromUs(post("https://ompathstudy.com.evil.com"))).toBe(false); expect(fromUs(post())).toBe(false);
  });
});
describe("a question for a doctor", () => {
  it("needs enough words and an age", () => { expect(ask("My head").error).toBeTruthy(); expect((readQuestion({ text: "I have had a bad headache since Monday morning." }) as { error?: string }).error).toContain("age"); expect(ask("I have had a bad headache since Monday morning.").all).toBe(false); });
  it("takes out phone numbers, addresses and links but leaves readings", () => {
    const t = withoutContacts("Call +254 712 345 678 or me@mail.com, see www.x.com. BP 150/95, sugar 14.2, since 2024"); expect(t).not.toMatch(/712|@|www/); expect(t).toContain("150/95"); expect(t).toContain("14.2"); expect(t).toContain("2024");
  });
  it("sends the dangerous ones to hospital", () => {
    const baby = { age: "1 to 11 months" };
    for (const t of ["My baby is breathing very fast and the chest pulls in", "She refuses to breastfeed since last night and is hot", "He is floppy"]) expect(needsHospital(t, baby), t).toBe(true);
    for (const t of ["I want to die, I cannot go on like this", "My brother swallowed some battery acid", "He will not wake up"]) expect(needsHospital(t), t).toBe(true);
    expect(needsHospital("I have a mild headache and a runny nose", { age: "18 to 39 years" })).toBe(false); expect(ask("I have crushing pressure in the chest and I sweat a lot now").level).toBe(3); expect((readMore("My lips are blue now") as { level: number }).level).toBe(3);
  });
  it("thinks of malaria first where it is common", () => { const about = { age: "18 to 39 years" }; expect(notesFor("fever and headache", about, "KE")).toMatch(/^Malaria is common/); expect(notesFor("fever and headache", about, "AU")).not.toMatch(/^Malaria is common/); });
});
describe("the quick answer", () => {
  const good = { short: "It could be malaria.", causes: [{ name: "Malaria", why: "Fever for three days", check: "A blood test" }], danger: ["Confusion"], now: ["Drink water", "Take amoxicillin 500 mg"], ask: [], soon: 1 };
  it("never names a prescription medicine or a dose", () => { const a = safeAnswer(good, 0)!; expect(a.now).toEqual(["Drink water"]); expect(safeAnswer({ ...good, short: "Take ciprofloxacin" }, 0)).toBeNull(); });
  it("can only make care sooner, never later", () => { expect(safeAnswer(good, 3)!.soon).toBe(3); expect(safeAnswer({ ...good, soon: 2 }, 0)!.soon).toBe(2); expect(safeAnswer(null, 1)).toBeNull(); expect(safeAnswer({ short: "x", causes: [] }, 1)).toBeNull(); });
});
it("asks a professional for everything that is needed to check them", () => {
  const d = { name: "Jane Doe", cadre: "Doctor", regulator: "KMPDC", reg_no: "A1234", country: "KE" }; expect(readDoctor(d)).toMatchObject({ name: "Jane Doe" });
  for (const k of Object.keys(d)) expect((readDoctor({ ...d, [k]: "" }) as { error?: string }).error, k).toBeTruthy(); expect((readReply({ text: "Malaria." }) as { error?: string }).error).toBeTruthy();
});
it("keeps working when the server gives something unexpected", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>")));
  render(<MemoryRouter initialEntries={["/ask-a-doctor"]}><AskDoctor /></MemoryRouter>); await new Promise((r) => setTimeout(r, 50));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Ask a doctor"); vi.unstubAllGlobals();
});
