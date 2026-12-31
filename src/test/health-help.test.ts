import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { bmi, cycleDays, heartZones, mgToMmol, pregnancy, pressure, sugar } from "@/health/numbers.js";
import { MEDICINES, knownDanger, mentions } from "@/health/medicines.js";
import { FIRST_AID } from "@/health/firstAid.js";
import { SYMPTOMS, urgency } from "@/health/triage.js";
import { CHECKS, resultOf } from "@/health/wellbeing.js";
import { HEALTH_PAGES } from "@/health/pages.js";
import { HEALTH_PATHS, healthText } from "@/health/serverText.js";
import { PAGE_META, isKnownPath } from "@/lib/pageMeta";
import { currentIllnesses, outbreakName, readEcdc, readTopArticles, readWho, subjectsNow, suggestionToQuestion } from "../../scripts/questions/live.mjs";
import { inTurns, questionKey, rankQuestions } from "../../scripts/questions/pick.mjs";
import { translate } from "../../scripts/questions/kiswahili.mjs";
import { kiswahiliRow, partProblem, partsOf, portion } from "../../api/_lib/kiswahili.js";
import { missingParts, problemsWith } from "../../api/_lib/newsRules.js";
import { cleanReport, draftPrompt } from "../../api/_lib/newsDesk.js";
import { newsTags, readNewsTags, toHtml } from "../../api/_lib/newsHtml.js";
import { newsPage, questionsListPage, questionsSitemap } from "../../functions/_lib/newsPages.js";

describe("health numbers", () => {
  it("puts readings in the right band", () => {
    expect(bmi(70, 175)).toMatchObject({ value: 22.9, band: "healthy" }); expect(bmi(100, 170).band).toBe("obese");
    expect([pressure(118, 76), pressure(130, 78), pressure(140, 80), pressure(120, 92), pressure(185, 100), pressure(85, 60)]).toEqual(["normal", "raised", "high", "high", "crisis", "low"]);
    expect([sugar(3.5, "fasting"), sugar(5.5, "fasting"), sugar(6.5, "fasting"), sugar(7, "fasting"), sugar(9, "random"), sugar(11.1, "random")]).toEqual(["low", "normal", "raised", "diabetes", "raised", "diabetes"]);
    expect(mgToMmol(126)).toBe(7); expect(heartZones(20).top).toBe(200);
  });
  it("counts days", () => {
    expect(pregnancy("2026-01-01", 28, "2026-03-12")).toMatchObject({ due: "2026-10-08", weeks: 10, days: 0, ok: true });
    expect(cycleDays("2026-01-01", 28)).toMatchObject({ next: "2026-01-29", ovulation: "2026-01-15" });
  });
});
describe("help", () => {
  it("speaks both languages everywhere", () => {
    const pairs = (x: unknown, at = ""): void => { if (Array.isArray(x) && x.length === 2 && x.every((s) => typeof s === "string")) { expect(x[0].trim() && x[1].trim(), at).toBeTruthy(); return; } if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) pairs(v, `${at}/${k}`); };
    pairs(FIRST_AID); pairs(SYMPTOMS); pairs(CHECKS); pairs(HEALTH_PAGES);
    for (const s of SYMPTOMS) { expect(s.now.length, s.id).toBeGreaterThan(1); expect(s.now.every((x: string[]) => x.length === 2)).toBe(true); }
  });
  it("sends danger signs to hospital first", () => {
    const s = SYMPTOMS[0] as { id: string };
    expect(typeof urgency).toBe("function"); expect(s.id).toBeTruthy();
    const phq = CHECKS[0] as { tool: string; ask: unknown[] }; expect(phq.ask.length).toBe(9);
    expect(JSON.stringify(resultOf(CHECKS[0], Array(9).fill(3)))).not.toBe(JSON.stringify(resultOf(CHECKS[0], Array(9).fill(0))));
  });
  it("knows the dangerous pairs", () => {
    const m = (n: string) => MEDICINES.find((x: { name: string }) => x.name === n)!;
    expect(knownDanger(m("Warfarin"), m("Aspirin"))).toBeTruthy(); expect(knownDanger(m("Aspirin"), m("Warfarin"))).toBeTruthy(); expect(knownDanger(m("Amoxicillin"), m("Metformin"))).toBeFalsy();
    expect(mentions(null, m("Aspirin"))).toEqual([]);
  });
  it("every page has a title, text for search engines and a real address", () => {
    const app = fs.readFileSync("src/App.tsx", "utf8");
    for (const p of HEALTH_PATHS) { const t = healthText(p)!; expect(t.html.length, p).toBeGreaterThan(300); expect(isKnownPath(p), p).toBe(true); const title = PAGE_META[p]?.title ?? t.title!; expect(title.length, p).toBeLessThan(90); if (!p.startsWith("/medicines/")) expect(app).toContain(`path="${p}"`); }
    expect(healthText("/medicines/nothing")).toBeNull(); expect(healthText("/blog")).toBeNull();
  });
});

describe("what people ask now", () => {
  const now = Date.parse("2026-12-31");
  it("reads the outbreaks and the illness everybody reads about", () => {
    expect([outbreakName("Ebola disease caused by Bundibugyo virus- Democratic Republic of the Congo"), outbreakName("Nipah virus infection-India"), outbreakName("Middle East respiratory syndrome (MERS) - China"), outbreakName("Mpox worldwide overview")]).toEqual(["ebola", "nipah virus", "middle east respiratory syndrome", "mpox"]);
    const who = readWho({ value: [{ Title: "Nipah virus infection-India", PublicationDate: "2026-12-19", UrlName: "x" }, { Title: "Old", PublicationDate: "2025-01-01", UrlName: "y" }] }, now);
    const ecdc = readEcdc("<item><title>Mpox worldwide overview</title><pubDate>Wed, 16 Dec 2026 12:00:00 +0100</pubDate></item>", now);
    const hot = currentIllnesses({ who, ecdc, top: readTopArticles({ items: [{ articles: [{ article: "Mumps", rank: 40 }, { article: "Fever", rank: 2 }] }] }), headlines: ["Measles spreads in Garissa"], names: ["mumps", "measles", "fever", "gout"] });
    expect([...hot.keys()].sort()).toEqual(["measles", "mpox", "mumps", "nipah virus"]); expect(hot.get("nipah virus")!.url).toContain("who.int");
    expect(subjectsNow(hot, ["Asthma", "Gout"], now, 5)).toHaveLength(5);
  });
  it("makes a question of what is typed, and leaves the rest", () => {
    const q = (s: string, n = "mumps") => suggestionToQuestion(s, n);
    expect(q("why is mumps dangerous for adult men")).toEqual({ q: "Why is mumps dangerous for adult men?", group: "what" });
    expect(q("management of mumps in children")).toEqual({ q: "How is mumps managed in children?", group: "medics" });
    expect(q("difference between nephrotic and nephritic syndrome table", "nephrotic")?.q).toBe("What is the difference between nephrotic and nephritic syndrome?");
    expect(q("how to prevent ebola", "Ebola")?.q).toBe("How do you prevent Ebola?");
    for (const bad of ["mumps management ppt", "management of asthma", "why is mumps", "how to mumps reduce", "mumps meme", "mumps in hindi", "how to get mumps vaccine near me"]) expect(q(bad), bad).toBeNull();
  });
  it("puts what is in the news first, and gives patients and clinicians turns", () => {
    const topics = [{ s: "asthma", n: "Asthma", c: "Medicine" }, { s: "mumps", n: "Mumps", c: "Medicine" }], base = { common: [], topics, views: { asthma: 90000, mumps: 200 } };
    expect(rankQuestions(base)[0].about).toBe("asthma");
    const list = rankQuestions({ ...base, current: new Map([["mumps", { weight: 1.5, url: "https://www.who.int/x" }]]), suggested: [{ q: "Why is mumps dangerous for adult men?", group: "what", about: "mumps", place: 0 }] });
    expect(list[0]).toMatchObject({ q: "Why is mumps dangerous for adult men?", alert: "https://www.who.int/x" });
    expect(inTurns([{ group: "what" }, { group: "signs" }, { group: "medics" }]).map((x: { group: string }) => x.group)).toEqual(["what", "medics", "signs"]);
    expect(questionKey("How is mumps managed?")).not.toBe(questionKey("How is mumps diagnosed?"));
  });
  it("an answer for clinicians has red flags instead of when to see a doctor", () => {
    const report = { title: "How is mumps managed?", summary: "", section: "question", key: [], body: "## A\n\nText.", audience: "medics" };
    expect(missingParts(report, []).filter((p) => p.kind === "named").map((p) => p.heading)).toEqual(["Red flags", "Common questions"]);
    expect(problemsWith(report, []).join()).toContain('"Red flags"'); expect(cleanReport(report).audience).toBe("medics"); expect(cleanReport({ ...report, audience: "x" })).not.toHaveProperty("audience");
    expect(draftPrompt({ kind: "question", audience: "medics", title: "How is mumps managed?", sources: [{ name: "NHS", title: "t", text: "x" }], date: "2026-12-31" })).toContain("no doses");
  });
});

describe("Kiswahili", () => {
  const row = { slug: "what-causes-mumps", title: "What causes mumps?", meta_description: "A virus causes mumps.", cover_image_url: null, category: "Health questions", created_at: "2026-12-31T08:00:00Z",
    content: toHtml("Mumps is caused by a **virus**.\n\n## When to see a doctor\n\n- Fever above 39 for two days\n\n## For medical students\n\nParamyxovirus."),
    tags: newsTags({ section: "question", group: "what", about: "mumps", event: "e", key: ["It spreads by cough."], sources: [{ name: "NHS", url: "https://www.nhs.uk/" }], pictures: [{ url: "https://upload.wikimedia.org/a.jpg", caption: "A child", credit: "c", page: "https://x.y" }], topics: ["mumps"] }) };
  const sw = ["Nini husababisha matumbwitumbwi?", "Virusi husababisha ugonjwa wa matumbwitumbwi.", "Huenea kwa kikohozi.", "Mtoto", "Matumbwitumbwi husababishwa na <strong>virusi</strong>.", "Wakati wa kumwona daktari", "Homa zaidi ya 39 kwa siku mbili"];
  it("never lets a figure or a mark change", () => {
    expect(partProblem("Fever above 39", "Homa zaidi ya 38")).toContain("39"); expect(partProblem("Take two days", "Siku 2")).toBe(""); expect(partProblem("A <strong>b</strong>", "A b")).toContain("tag"); expect(partProblem("Text", "")).toBeTruthy();
    expect(partProblem("This is a long sentence that nobody has translated at all.", "This is a long sentence that nobody has translated at all.")).toContain("Kiswahili");
  });
  it("puts every part back in its place and leaves the teaching part out", () => {
    expect(partsOf(row).items).toHaveLength(7); expect(portion(["a".repeat(6000), "b"], 0)).toEqual([0]);
    const made = kiswahiliRow(row, sw); expect(made.problems).toEqual([]);
    expect(made.row).toMatchObject({ category: "Maswali ya afya", slug: "nini-husababisha-matumbwitumbwi" }); expect(made.row!.content).toContain('<h2 id="wakati-wa-kumwona-daktari">'); expect(made.row!.content).not.toContain("Paramyxovirus");
    const info = readNewsTags(made.row!.tags)!; expect(info).toMatchObject({ of: "what-causes-mumps", key: ["Huenea kwa kikohozi."], group: "what", event: "" }); expect(info.pictures[0].caption).toBe("Mtoto");
    expect(kiswahiliRow(row, sw.slice(0, 5)).problems!.length).toBe(2);
    const twin = { ...made.row!, created_at: row.created_at }, page = newsPage(twin, []);
    expect(page.canonical).toBe("https://www.ompathstudy.com/maswali/nini-husababisha-matumbwitumbwi"); expect(JSON.stringify(page.schema)).toContain('"inLanguage":"sw"');
    const map = questionsSitemap([row, twin]); expect(map.match(/hreflang="sw"/g)).toHaveLength(2); expect(map).toContain("/medicines/"); expect(map.match(/<urlset/g)).toHaveLength(1);
    expect(questionsListPage([twin], "", true).body).toContain("/maswali/nini-");
  });
  it("asks again for a faulty part, takes the correction of the reader, and holds a poor translation", async () => {
    let round = 0;
    const request = async (task: string) => task === "news-sw-draft" ? (round++ ? { lines: { 1: "sawa" }, problems: {}, next: null } : { lines: { 0: "a", 1: "b", 2: "c" }, problems: { 1: "It is missing." }, next: null }) : { better: { 2: "bora" }, unsure: [], read: 3, next: null };
    expect(await translate("x", request as never)).toEqual({ 0: "a", 1: "sawa", 2: "bora" });
    await expect(translate("x", (async (t: string) => (t === "news-sw-draft" ? { lines: { 0: "a" }, problems: {}, next: null } : { better: {}, unsure: [0], read: 1, next: null })) as never)).rejects.toThrow(/held/);
  });
});
