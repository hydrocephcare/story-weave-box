import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { healthTrends, inSentence, questionKey, rankQuestions, readMedline, readTrends } from "../../scripts/questions/pick.mjs";
import { writeReport } from "../../scripts/news/write.mjs";
import { DESK_CATEGORIES, QUESTIONS_CATEGORY, QUESTION_GROUPS, SECTIONS, readNewsTags, toStoryRow } from "../../api/_lib/newsHtml.js";
import { missingParts, problemsWith } from "../../api/_lib/newsRules.js";
import { checkReport, draftPrompt, draftReport, growReport, saveReport } from "../../api/_lib/newsDesk.js";
import { firstAnswer, newsPage, questionsListPage, questionsSitemap } from "../../functions/_lib/newsPages.js";
import { labelOf, newsPath } from "@/lib/news";

const common = JSON.parse(fs.readFileSync("scripts/questions/common.json", "utf8")) as { q: string; group: string; about: string; wiki: string }[];
const topics = [{ s: "asthma", n: "Asthma", c: "Medicine" }, { s: "liver", n: "Liver", c: "Anatomy" }, { s: "developmental-milestones", n: "Developmental Milestones", c: "Paediatrics" }, { s: "early-infant-diagnosis", n: "Early Infant Diagnosis", c: "Paediatrics" }, { s: "rare-osis", n: "Rare Thingitis", c: "Medicine" }];
const none = { common: [], topics, wiki: {}, known: [], views: { asthma: 90000, liver: 90000, "developmental-milestones": 90000, "early-infant-diagnosis": 90000, "rare-osis": 20 } };

describe("choosing the question", () => {
  it("has a ready list where every line is a real question of a known kind, asked once", () => {
    for (const c of common) { expect(c.q, c.q).toMatch(/^(What|How|Why|Which|Where|Can|Is|Are|When|Who)\b.{6,}\?$/); expect(Object.keys(QUESTION_GROUPS), c.q).toContain(c.group); expect(c.q.length).toBeLessThan(90); }
    expect(new Set(common.map((c) => questionKey(c.q))).size).toBe(common.length);
  });
  it("asks about illnesses people read about, and never about organs, lectures or rare names", () => {
    const list = rankQuestions(none).map((x: { q: string }) => x.q);
    expect(list).toEqual(["What are the symptoms of asthma?", "How is asthma managed?", "What causes asthma?", "What is the pathophysiology of asthma?", "What is asthma?", "How is asthma diagnosed?"]);
  });
  it("answers a question once, however it is worded", () => {
    expect(questionKey("What are the signs of asthma?")).toBe(questionKey("What are the symptoms of asthma?"));
    expect(questionKey("What causes asthma?")).not.toBe(questionKey("What is asthma?"));
    const list = rankQuestions({ ...none, known: [{ title: "What are the early signs of asthma?", about: "asthma" }] });
    expect(list.map((x: { q: string }) => x.q)).not.toContain("What are the symptoms of asthma?");
  });
  it("puts what is searched for here or on Google today first", () => {
    const wide = { ...none, topics: [topics[0], { s: "gout", n: "Gout", c: "Medicine" }], views: { asthma: 90000, gout: 30000 } };
    expect(rankQuestions(wide)[0].about).toBe("asthma");
    expect(rankQuestions({ ...wide, searches: [{ query: "gout treatment", n: 6 }] })[0].about).toBe("gout");
    expect(rankQuestions({ ...wide, trends: ["Actor speaks of life with gout"] })[0].about).toBe("gout");
    expect([...healthTrends(["epl table", "asthmatic"], ["asthma"])]).toEqual([]);
    expect(readTrends("<item><title>celtic</title><ht:news_item_title>Gout &amp; diet</ht:news_item_title></item>")).toEqual(["celtic", "Gout & diet"]);
  });
  it("writes names as they stand in a sentence", () => {
    expect([inSentence("Septic Shock"), inSentence("HIV"), inSentence("Parkinson's Disease"), inSentence("HIV-Associated Nephropathy"), inSentence("Hepatitis B")]).toEqual(["septic shock", "HIV", "Parkinson's disease", "HIV-associated nephropathy", "hepatitis B"]);
  });
  it("reads a public health page, and only one about the subject", () => {
    const doc = (t: string, body = "x ".repeat(300)) => `<document rank="1" url="https://medlineplus.gov/a.html"><content name="title">&lt;span class="qt0"&gt;${t}&lt;/span&gt;</content><content name="FullSummary">&lt;p&gt;${body}&lt;/p&gt;</content></document>`;
    expect(readMedline(doc("Asthma"), "asthma")?.title).toBe("Asthma");
    expect(readMedline(doc("Weight Loss"), "asthma")).toBeNull();
  });
});

const say = (n: number, w = "Rest and fluids help the body while the airways settle down again") => Array.from({ length: Math.ceil(n / 12) }, () => `${w}.`).join(" ");
const body = `An asthma attack is stopped by opening the airways quickly.\n\n## What to do first\n\n${say(150)}\n\n## Why it happens\n\n${say(150)}\n\n## What helps later\n\n${say(150)}\n\n## When to see a doctor\n\n${say(100)}\n\n## Common questions\n\n**Can it come back?** Yes, it can.\n\n**Is it catching?** No, it is not.\n\n**Can children have it?** Yes, they can.\n\n## For medical students\n\n${say(330)}`;
const answer = () => ({ title: "What causes asthma attacks?", summary: "Asthma attacks happen when the airways react to a trigger, swell and tighten. Smoke, dust, colds and cold air are the usual ones.", section: "question", key: ["Triggers differ.", "Attacks can be prevented.", "Get help early."], body });
const sources = [{ name: "MedlinePlus", url: "https://medlineplus.gov/asthma.html", title: "Asthma", text: "Triggers can set off symptoms in people who live with it. ".repeat(12), official: true }];

describe("the answer", () => {
  it("must be headed by the question and hold the parts a worried reader needs", () => {
    expect(problemsWith(answer(), sources)).toEqual([]);
    expect(problemsWith({ ...answer(), title: "Asthma attacks explained in full" }, sources)).toContain("The title must be the question.");
    const thin = { ...answer(), body: body.replace(/## When to see a doctor[\s\S]*?(?=## Common)/, "").replace("**Can it come back?** Yes, it can.\n\n", "") };
    expect(problemsWith(thin, sources).filter((p) => /section headed/.test(p))).toHaveLength(2);
    expect(missingParts(thin, sources).filter((p) => p.kind === "named").map((p) => p.heading)).toEqual(["When to see a doctor", "Common questions"]);
  });
  it("asks the writer for this question only, and keeps the question as the title", async () => {
    expect(draftPrompt({ kind: "question", title: "What causes asthma attacks?", sources, date: "2026-12-31" })).toContain("Answer this question completely: What causes asthma attacks?");
    const r = await draftReport({ kind: "question", title: "What causes asthma attacks?", sources }, {}, (async () => ({ text: JSON.stringify({ ...answer(), title: "Asthma!" }), model: "t" })) as never);
    expect([r.data.report?.title, r.data.report?.section, r.data.problems]).toEqual(["What causes asthma attacks?", "question", []]);
  });
  it("puts a missing part in its place and never leaves two of it", async () => {
    const thin = { ...answer(), body: body.replace("**Can it come back?** Yes, it can.\n\n", "") };
    const b = ["Can it come back?", "Is it catching?", "Can children have it?", "Can sport set it off?"].map((q) => `**${q}** ${say(24)}`).join("\n\n");
    const r = await growReport({ report: thin, sources }, {}, (async () => ({ text: JSON.stringify({ sections: [{ h: "Common questions", b }] }), model: "t" })) as never);
    const text = r.data.report?.body ?? "";
    expect(text.match(/^## Common questions/gm)).toHaveLength(1);
    expect(text.indexOf("## Common questions")).toBeLessThan(text.indexOf("## For medical students"));
    expect(r.data.problems).toEqual([]);
  });
  it("tells the medical reader to look for a missing danger sign", async () => {
    let seen = ""; await checkReport({ report: answer(), sources }, {}, (async (p: string) => { seen = p; return { text: '{"important":true,"issues":[]}', model: "t" }; }) as never);
    expect(seen).toContain("danger sign");
  });
  it("is saved apart from news and stories, once", async () => {
    const saved: unknown[][] = [], db = (known: unknown[]) => (async (s: TemplateStringsArray, ...v: unknown[]) => { if (/INSERT/.test(s.join(""))) { saved.push(v); return [{ id: "1", slug: v[1] }]; } return known; }) as never;
    const ask = { report: answer(), sources, event: "asthma-attack", group: "what", about: "asthma", topics: ["asthma"], pictures: [{ url: "https://upload.wikimedia.org/a.jpg", caption: "An inhaler", credit: "Ann", page: "https://commons.wikimedia.org/a" }] };
    expect((await saveReport(ask, db([]))).data).toMatchObject({ saved: true, slug: "what-causes-asthma-attacks" });
    expect(saved[0][3]).toBe(QUESTIONS_CATEGORY);
    expect((await saveReport({ ...ask, group: "x" }, db([]))).status).toBe(400);
    expect((await saveReport(ask, db([{ slug: "a", title: answer().title, created_at: "2020-01-01", tags: ["news"] }]))).data).toHaveProperty("skipped");
  });
});

describe("the pages", () => {
  const row = { ...toStoryRow({ ...answer(), slug: "what-causes-asthma-attacks", event: "asthma-attack", group: "what", about: "asthma", sources, pictures: [], topics: ["asthma"] }), created_at: "2026-12-31T09:00:00Z", id: "1" };
  it("gives search engines the question, its answer and the way back", () => {
    const p = newsPage(row, [{ slug: "b", title: "B?" }]), schema = JSON.stringify(p.schema);
    expect(p.canonical).toBe("https://www.ompathstudy.com/questions/what-causes-asthma-attacks");
    expect(p.body).toContain('href="/questions/b"'); expect(p.body).not.toContain('href="/news');
    expect(schema).toContain('"@type":"FAQPage"'); expect(schema).toContain(`"name":"${row.title}","acceptedAnswer":{"@type":"Answer","text":"${firstAnswer(row.content)}"`);
    expect(schema).not.toContain("NewsArticle");
  });
  it("lists the answers by kind and in their own sitemap", () => {
    expect(questionsListPage([row], "what").body).toContain("/questions/what-causes-asthma-attacks");
    expect(questionsListPage([row], "treat").body).not.toContain("/questions/what-causes-asthma-attacks");
    expect(questionsSitemap([row])).toContain("<loc>https://www.ompathstudy.com/questions/what-causes-asthma-attacks</loc><lastmod>2026-12-31");
    const map = fs.readFileSync("api/_lib/sitemap-index.js", "utf8"); expect(map.match(/questions-sitemap\.xml/g)).toHaveLength(2);
  });
  it("never stands among the news or the stories", () => {
    expect(Object.keys(SECTIONS)).not.toContain("question");
    const info = readNewsTags(row.tags) as never;
    expect(labelOf({ title: row.title, info })).toBe("Causes and meaning"); expect(newsPath(row)).toBe("/questions/what-causes-asthma-attacks");
    for (const f of ["src/components/HomeStories.tsx", "src/components/StoryMore.tsx"]) for (const c of DESK_CATEGORIES) expect(fs.readFileSync(f, "utf8"), f).toContain(c);
    for (const f of ["functions/_middleware.ts", "functions/stories-sitemap.xml.ts", "api/sitemap.js", "api/_lib/wrapFigures.js"]) expect(fs.readFileSync(f, "utf8"), f).toContain("'Health questions'");
  });
});

it("one writing loop serves both desks: mend, check, correct once, or hold", async () => {
  const steps: string[] = [], request = vi.fn(async (task: string) => { steps.push(task); return task === "news-check" ? { important: true, issues: steps.filter((s) => s === "news-check").length === 1 ? ["One wrong word."] : [] } : { report: answer(), problems: steps.length === 1 ? ['A section headed "Common questions" with at least three questions is needed.'] : [] }; });
  await expect(writeReport({ title: "Q?", kind: "question", section: "question", sources }, { request } as never)).resolves.toMatchObject({ section: "question" });
  expect(steps).toEqual(["news-draft", "news-grow", "news-check", "news-draft", "news-check"]);
  await expect(writeReport({ title: "Q?", kind: "question", sources }, { request: async (t: string) => (t === "news-check" ? { issues: ["Unsafe."] } : { report: answer(), problems: [] }) } as never)).rejects.toThrow("held: Unsafe.");
});
