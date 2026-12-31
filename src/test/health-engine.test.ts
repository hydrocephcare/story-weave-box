import { describe, expect, it } from "vitest";
import { readSigns, SIGNS } from "@/health/signs.js";
import { CONDITIONS } from "@/health/conditions.js";
import { SIGN_PAGES, howSoon, rank } from "@/health/think.js";
import { conditionPage } from "@/health/conditionPage.js";
import { CONDITION_PAGES, linked, symptomPage } from "@/health/signPages.js";
import { MED_FACTS, describeMedicine, medicineTitle } from "@/health/medFacts.js";
import { MEDICINES } from "@/health/medicines.js";
import { cardOf, drugPage } from "@/health/drugLink.js";
import { coveredBy, plainPage } from "@/health/covered.js";
import { authorityOf, nearby } from "@/health/nearby.js";
import { HEALTH_PATHS, healthText } from "@/health/serverText.js";
import { placeNamed, placesIn, regionsIn } from "@/lib/world.js";
import { newsHead } from "@/lib/newsHead.js";
import { articlesOn, pickNow } from "@/lib/healthNow.js";
import { subjectKey } from "@/lib/subjects.js";
import { COURSES, HEALTH_COURSES, guessCourse } from "@/lib/courses.js";
import { siteOf } from "@/lib/hosts.js";
import { PAGE_META } from "@/lib/pageMeta";
import { newsListPage, newsLists } from "../../functions/_lib/newsPages.js";
import { spread } from "../../scripts/news/pick.mjs";
import { readPictures, subjectOf } from "../../scripts/news/pictures.mjs";

describe("from what a person feels to what it could be", () => {
  it("reads signs in plain words", () => {
    expect(readSigns("yellow tongue, high fever and painful gums").yes).toEqual(expect.arrayContaining(["yellowtongue", "fever", "gumpain"]));
    expect(readSigns("butterfly rash on my face").yes).toContain("butterfly"); expect(readSigns("hello there").yes).toEqual([]);
  });
  it("puts dangerous signs first", () => {
    expect(howSoon(["fever", "neck"]).level).toBe(3); expect(howSoon(["runny", "sneeze"]).level).toBeLessThan(2);
    expect(rank(["butterfly", "jointpain"])[0].c.id).toBe("lupus");
  });
  it("uses only signs that exist", () => { const ids = new Set(SIGNS.map((s: { id: string }) => s.id)); for (const c of CONDITIONS) for (const k of Object.keys(c.signs)) expect(ids.has(k), `${c.id}: ${k}`).toBe(true); });
});

describe("one page for one subject", () => {
  it("gives every symptom, condition and medicine a title and description of its own that fit a search result", () => {
    const seen = new Set<string>();
    for (const p of [...SIGN_PAGES.map((s: { slug: string }) => symptomPage(s.slug)!), ...CONDITION_PAGES.map((c: { slug: string }) => conditionPage(c.slug)!), ...MEDICINES.map((m: { slug: string }) => ({ path: m.slug, title: medicineTitle(m), description: describeMedicine(m) }))]) {
      expect(p.title.length, p.path).toBeLessThanOrEqual(62); expect(p.description.length, p.path).toBeGreaterThan(70); expect(p.description.length, p.path).toBeLessThanOrEqual(155);
      expect(seen.has(p.title), p.title).toBe(false); seen.add(p.title);
    }
    for (const m of MEDICINES) expect(MED_FACTS[m.slug], m.slug).toBeTruthy();
  });
  it("gives every condition a full article for everybody, in the order readers ask", () => {
    for (const c of CONDITION_PAGES as { slug: string }[]) {
      const p = conditionPage(c.slug)!, words = p.sections.flatMap((s) => s.blocks.flatMap((b) => [(b as { text?: string }).text ?? "", ...((b as { items?: string[] }).items ?? [])])).join(" ").split(/\s+/).length;
      expect(words, c.slug).toBeGreaterThan(300); expect(p.faq.length, c.slug).toBeGreaterThan(0); expect(p.sections.map((s) => s.id).slice(0, 6), c.slug).toEqual(["what", "symptoms", "causes", "risk", "tests", "treatment"]);
      for (const f of p.faq) { expect(f.q.endsWith("?"), f.q).toBe(true); expect(f.a.length, f.q).toBeGreaterThan(30); }
      for (const s of p.sections) for (const b of s.blocks) if ((b as { items?: string[] }).items) expect((b as { items: string[] }).items.every((x) => x.trim().length > 3), `${c.slug} ${s.id}`).toBe(true);
      expect(healthText(`/conditions/${c.slug}`)!.html, c.slug).not.toMatch(/undefined|For students/);
    }
  });
  it("brings news and answers to the pages they are about, and to no others", () => {
    const list = ["What are the first signs of a stroke?", "Cholera spreads in Chad", "Heat stroke warning", "New dengue vaccine"].map((title, i) => ({ title, slug: `a${i}` }));
    expect(articlesOn(["Dengue fever"], list).map((x) => x.slug)).toEqual(["a3"]); expect(articlesOn(["Stroke"], list).map((x) => x.slug)).toEqual(["a0"]); expect(articlesOn(["Fever"], list)).toEqual([]);
  });
  it("links only to pages that exist", () => {
    const real = new Set([...HEALTH_PATHS, "/questions", "/news", "/topics", "/maswali"]);
    for (const p of HEALTH_PATHS) for (const [, to] of healthText(p)!.html.matchAll(/<a href="(\/[^"?#]*)/g)) if (!/^\/(topic|pharmacology)\//.test(to)) expect(real.has(to), `${p} -> ${to}`).toBe(true);
  });
  it("gives search engines the answers and their data", () => {
    const lupus = healthText("/conditions/lupus")!; expect(lupus.schema.map((x: { "@type": string }) => x["@type"])).toEqual(["MedicalCondition", "FAQPage", "BreadcrumbList"]); expect(lupus.html).toMatch(/<h2>What are the symptoms of lupus/i); expect(lupus.html).toContain("/topic/");
    expect(healthText("/symptoms/nothing-here")).toBeNull(); expect(healthText("/conditions/nothing-here")).toBeNull();
  });
  it("links a word once and keeps the text", () => { const parts = linked("Lupus and lupus again") as (string | { to: string; text: string })[]; expect(parts.map((x) => (typeof x === "string" ? x : x.text)).join("")).toBe("Lupus and lupus again"); expect(parts.filter((x) => typeof x !== "string")).toHaveLength(1); });
  it("knows what is written already", () => {
    expect(subjectKey("Haemolytic anaemia")).toBe(subjectKey("Hemolytic Anemia")); expect(coveredBy("Butterfly (malar) rash")?.to ?? coveredBy("Malar rash")?.to).toBe("/symptoms/butterfly-rash");
    expect(coveredBy("Haloperidol")?.to).toBe("/medicines/haloperidol"); expect(coveredBy("Lupus")).toBeNull(); expect(plainPage("systemic-lupus-erythematosus", "Systemic Lupus Erythematosus")?.to).toBe("/conditions/lupus");
    expect(cardOf(MEDICINES.find((m: { slug: string }) => m.slug === "metformin"))).toBeTruthy(); expect(drugPage("not a drug")).toBeNull();
  });
});

describe("news of the whole world, the reader's country first", () => {
  const row = (title: string, section: string, slug = title) => ({ title, slug, category: "Health news", created_at: "2026-12-30T08:00:00Z", meta_description: "x", tags: ["news", `section:${section}`] });
  it("finds the country of a headline", () => {
    expect(placesIn("Nipah in Kerala").map((p: { name: string }) => p.name)).toEqual(["India"]); expect(placesIn("Woman wins prize")).toEqual([]); expect(regionsIn("Measles in Brazil")).toEqual(["americas"]);
    expect(placeNamed("kenya")?.region).toBe("africa"); expect(newsHead("", "United States").heading).toBe("Health news from the United States");
  });
  it("puts outbreaks near the reader first and names the national body", () => {
    const o = (id: string, places: string[]) => ({ id, name: [id, id], places, at: "2026-12-20T00:00:00Z", reports: [{ title: `${id} - ${places[0]}` }] });
    const list = nearby([o("far", ["Brazil"]), o("near", ["Uganda"]), o("home", ["Kenya"])], "Kenya"); expect(list.map((x: { id: string }) => x.id)).toEqual(["home", "near", "far"]);
    expect(authorityOf("Kenya").name).toContain("Kenya"); expect(authorityOf("Tuvalu").url).toMatch(/^https/);
  });
  it("lists places that have a story, and keeps empty ones out of search", () => {
    const rows = [row("Cholera in Kitui", "kenya"), row("Nipah kills five in India", "world"), row("What is asthma", "health")];
    expect(newsLists(rows)).toEqual(expect.arrayContaining(["/news?region=asia", "/news?place=India", "/news?place=Kenya"])); expect(newsLists(rows)).not.toContain("/news?place=Brazil");
    expect(newsListPage(rows, "", "India")).toMatchObject({ empty: false, title: expect.stringContaining("India") }); expect(newsListPage(rows, "", "Brazil").empty).toBe(true); expect(newsListPage(rows, "kenya").canonical).toContain("place=Kenya");
  });
  it("says what is new about a disease and nothing about others", () => {
    const now = Date.parse("2026-12-31"), news = [{ ...row("Nipah kills five in India", "world"), info: { section: "world" } }];
    expect(pickNow(["Nipah virus infection"], news, [], now)).toHaveLength(1); expect(pickNow(["Asthma"], news, [], now)).toEqual([]);
  });
  it("does not let one country fill the day", () => {
    const e = (title: string, score: number, kenya = false) => ({ title, score, kenya });
    expect(spread([e("a", 50, true), e("b", 49, true), e("c", 48, true), e("Measles in Brazil", 40)]).map((x: { title: string }) => x.title)).toEqual(["a", "b", "Measles in Brazil", "c"]);
  });
  it("takes only a picture that names the subject", () => {
    const page = (title: string) => ({ index: 1, title, imageinfo: [{ width: 2000, height: 1200, mime: "image/jpeg", url: `https://upload.wikimedia.org/${title}`, extmetadata: { LicenseShortName: { value: "CC BY 2.0" }, ImageDescription: { value: "" } } }] });
    const must = subjectOf("preterm patient care"); expect(must).toEqual(["preterm"]);
    expect(readPictures({ query: { pages: { 1: page("File:Governor visits clinic.jpg") } } }, new Set(), must)).toHaveLength(0); expect(readPictures({ query: { pages: { 1: page("File:Preterm baby.jpg") } } }, new Set(), must)).toHaveLength(1);
  });
});

describe("every health course", () => {
  it("lives on the main site, the others on the courses site", () => { for (const c of HEALTH_COURSES) { expect(siteOf(`/course/${c.slug}`)).toBe("study"); const m = PAGE_META[`/course/${c.slug}`]; expect(m.title.length).toBeLessThanOrEqual(62); expect(m.description.length).toBeLessThanOrEqual(155); } expect(siteOf("/it")).toBe("courses"); expect(new Set(COURSES.map((c: { slug: string }) => c.slug)).size).toBe(COURSES.length); });
  it("reads the course from the paper", () => {
    expect(guessCourse("BACHELOR OF SCIENCE IN NURSING\nPharmacology II")).toBe("nursing"); expect(guessCourse("Diploma in Clinical Medicine and Surgery")).toBe("clinical-medicine"); expect(guessCourse("SCHOOL OF CLINICAL MEDICINE\nMBChB Year 4")).toBe("medicine");
    expect(guessCourse("Unit: x", "BPharm_cat.pdf")).toBe("pharmacy"); expect(guessCourse("Paediatrics CAT 1. A nurse calls you")).toBe("medicine");
  });
});

describe("the server build", () => {
  it("has no JSON import attributes in shared code: the builder of the live site cannot read them", async () => {
    const fs = await import("node:fs"), path = await import("node:path");
    const files = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "test" || e.name === "node_modules" ? [] : files(path.join(d, e.name))) : /\.(js|ts|tsx|mjs)$/.test(e.name) ? [path.join(d, e.name)] : []));
    expect(["src", "api", "functions"].flatMap(files).filter((f) => /from\s+["'][^"']+\.json["']\s+(with|assert)\s*\{/.test(fs.readFileSync(f, "utf8")))).toEqual([]);
  });
});

describe("what is happening now", () => {
  it("shows an outbreak only where the illness really brings the sign", async () => {
    const { pickNow } = await import("@/lib/healthNow.js"), { symptomPage } = await import("@/health/signPages.js");
    const at = new Date().toISOString(), who = [{ id: "x", at, name: ["Bird flu"], places: [], reports: [{ title: "Influenza A(H5N1) - United States of America", at, url: "https://www.who.int/x" }] }] as never;
    expect(pickNow(["Flu (influenza)"], [], who)).toHaveLength(0); expect(pickNow(["Bird flu"], [], [{ ...(who as never[])[0] as object, reports: [{ title: "Avian influenza, bird flu - Asia", at, url: "https://www.who.int/y" }] }] as never)).toHaveLength(1);
    const now = (symptomPage("yellow-tongue") as unknown as { now: string[] }).now; expect(now.some((n) => /flu/i.test(n))).toBe(false);
    expect((symptomPage("fever") as unknown as { now: string[] }).now).toContain("Malaria");
  });
});
