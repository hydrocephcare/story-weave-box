import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { countDay, eventKey, feedOnPage, isAbout, pageText, pickEvents, readFeed, sameStory } from "../../scripts/news/pick.mjs";
import { SOURCES } from "../../scripts/news/sources.mjs";
import { findPictures, readPictures } from "../../scripts/news/pictures.mjs";
import { addressOf } from "../../api/_lib/newsDesk.js";
import { readNewsTags, readReport, toHtml, toStoryRow } from "../../api/_lib/newsHtml.js";
import { closeSentences, fit, reorderLists, missingParts, numbersIn, problemsWith, repair, sharedRun, unsupportedNumbers } from "../../api/_lib/newsRules.js";
import { cleanReport, draftReport, growReport, publishLaunch, rewordReport, saveReport } from "../../api/_lib/newsDesk.js";
import { faq, newsListPage, newsPage, newsSitemap } from "../../functions/_lib/newsPages.js";

const now = Date.parse("2026-12-27T10:00:00Z");
const on = (h: number) => new Date(now - h * 3_600_000).toUTCString();
const rss = (...items: [string, string, string, number][]) => `<?xml version="1.0"?><rss><channel>${items.map(([t, u, d, h]) => `<item><title><![CDATA[${t}]]></title><link>${u}</link><description>${d}</description><pubDate>${on(h)}</pubDate></item>`).join("")}</channel></rss>`;
const src = (id: string) => SOURCES.find((s: { id: string }) => s.id === id)!;

const feeds = () => [
  ...readFeed(src("moh-ke"), rss(["Ministry of Health confirms cholera outbreak in Isiolo County", "https://www.health.go.ke/a", "Forty cases and three deaths have been confirmed in Isiolo after floods.", 5])),
  ...readFeed(src("nation"), rss(["Cholera kills three in Isiolo as floods cut off villages", "https://nation.africa/b", "Isiolo residents are drinking river water.", 4], ["Ten tips for a great football season", "https://nation.africa/c", "Sport", 2])),
  ...readFeed(src("bbc"), rss(["New cholera vaccine approved for children in Bangladesh", "https://www.bbc.co.uk/d", "Regulators in Bangladesh approved it.", 6], ["Actor opens up about his health", "https://www.bbc.co.uk/e", "Celebrity news", 3])),
  ...readFeed(src("citizen"), rss(["Old measles outbreak in Garissa", "https://www.citizen.digital/f", "Measles", 24 * 20])),
];

describe("finding the news", () => {
  it("watches at least ten Kenyan and ten other sites", () => {
    expect(SOURCES.filter((s: { region: string }) => s.region === "kenya").length).toBeGreaterThanOrEqual(10);
    expect(SOURCES.filter((s: { region: string }) => s.region !== "kenya").length).toBeGreaterThanOrEqual(10);
    expect(new Set(SOURCES.map((s: { id: string }) => s.id)).size).toBe(SOURCES.length);
  });
  it("joins reports of one event and puts Kenya first", () => {
    const events = pickEvents(feeds(), { now });
    expect(events[0].event).toBe("cholera-isiolo");
    expect(events[0].items).toHaveLength(2);
    expect(events.map((e: { title: string }) => e.title).join(" ")).not.toMatch(/football|Actor|Old measles/);
  });
  it("leaves out a story told by one unofficial site only", () => {
    expect(pickEvents(readFeed(src("nation"), rss(["Cholera outbreak confirmed in Kitui, deaths reported", "https://nation.africa/z", "Kitui", 2])), { now })).toHaveLength(0);
  });
  it("does not write about the same event twice in ten days", () => {
    const known = [{ event: "cholera-isiolo", title: "x", time: now - 3 * 86_400_000 }];
    expect(pickEvents(feeds(), { now, known }).some((e: { event: string }) => e.event === "cholera-isiolo")).toBe(false);
    expect(pickEvents(feeds(), { now, known: [{ ...known[0], time: now - 12 * 86_400_000 }] })[0].event).toBe("cholera-isiolo");
  });
  it("keeps the same disease in two countries apart", () => {
    const events = pickEvents([
      ...readFeed(src("who-news"), rss(["Marburg outbreak declared in Ethiopia", "https://www.who.int/1", "Ethiopia", 3], ["Marburg outbreak declared in Tanzania", "https://www.who.int/2", "Tanzania", 3])),
    ], { now });
    expect(events.map((e: { event: string }) => e.event).sort()).toEqual(["marburg-ethiopia", "marburg-tanzania"]);
  });
  it("reads Atom and the WHO list", () => {
    expect(readFeed(src("conversation-africa"), `<feed><entry><title>Why malaria is rising</title><link rel="alternate" type="text/html" href="https://theconversation.com/x"/><published>2026-12-26T08:00:00Z</published><summary>Text</summary></entry></feed>`)[0].url).toBe("https://theconversation.com/x");
    expect(readFeed(src("who-don"), JSON.stringify({ value: [{ Title: "Nipah virus infection - India", UrlName: "2026-DON634", PublicationDateAndTime: "2026-12-18T10:00:00Z", Summary: "<p>Seven cases</p>" }] }))[0]).toMatchObject({ url: "https://www.who.int/emergencies/disease-outbreak-news/item/2026-DON634", text: "Seven cases" });
  });
  it("takes the article and leaves the menus", () => expect(pageText("<nav><p>Menu</p></nav><article><h1>Title here</h1><p>First &amp; second.</p></article>")).toBe("Title here\nFirst & second."));
});

const filler = (n: number) => Array.from({ length: n }, (_, i) => `Health teams in the county visited homes and spoke with families about clean water, part ${"abcdefghij"[i % 10]}.`).join(" ");
const good = () => cleanReport({ title: "Cholera in Isiolo: what the new outbreak means for families", summary: "Isiolo County has confirmed 40 cases of cholera and three deaths after floods. Here is how it spreads and what to do about it now.", section: "kenya", key: ["There are 40 cases.", "Three people died.", "Boil water."],
  body: ["What is happening", "Why it is happening", "The response", "What this means for Kenya", "For medical students"].map((h) => `## ${h}\n\n${filler(14)}`).join("\n\n") });
const sources = [{ name: "Ministry of Health, Kenya", url: "https://www.health.go.ke/a", title: "Cholera", date: "26 Dec 2026", official: true, text: "The ministry has confirmed forty cases, that is 40 patients, and three deaths in Isiolo County following heavy flooding along the river. ".repeat(3) }];

describe("what a report must pass", () => {
  it("accepts a full report in our own words", () => expect(problemsWith(good(), sources)).toEqual([]));
  it("refuses short articles", () => expect(problemsWith({ ...good(), body: "## For medical students\n\nShort." }, sources).join()).toMatch(/at least 480/));
  it("refuses a figure that no source has", () => {
    expect(unsupportedNumbers({ ...good(), summary: "", key: [], body: "There were 57 cases and 13,392 tests." }, "13 392 tests")).toEqual(["57"]);
    expect(numbersIn("13 392 and 13,392 and KSh 1,200,000")).toEqual(["13392", "1200000"]);
  });
  it("refuses copied sentences", () => {
    const copied = { ...good(), body: good().body + "\n\nThree deaths in Isiolo County following heavy flooding along the river." };
    expect(problemsWith(copied, sources).join()).toMatch(/Too close to Ministry of Health/);
    expect(sharedRun("the cat sat on a mat", "a dog sat on a mat today").words).toBe("sat on a mat");
  });
  it("needs an official source or two separate ones", () => {
    const press = { ...sources[0], official: false, url: "https://nation.africa/b" };
    expect(problemsWith(good(), [press]).join()).toMatch(/two separate sources/);
    expect(problemsWith(good(), [press, { ...press, url: "https://www.the-star.co.ke/x" }])).toEqual([]);
  });
  it("tells the writer what is wrong with a draft", async () => {
    const r = await draftReport({ title: "Cholera", sources }, {}, (async () => ({ text: JSON.stringify({ ...good(), body: "Too short" }), model: "test" })) as never);
    expect(r.data.problems!.length).toBeGreaterThan(1);
  });
});

describe("saving a report", () => {
  const db = (known: unknown[]) => { const calls: unknown[][] = []; const run = (async (s: TemplateStringsArray, ...v: unknown[]) => { calls.push([s.join("?"), ...v]); return /INSERT/.test(s.join("")) ? [{ id: "1", slug: v[1] }] : known; }) as never; return { run, calls }; };
  it("saves with tags the page can read, and never repeats a picture", async () => {
    const url = "https://upload.wikimedia.org/a.jpg";
    const d = db([{ slug: "old", title: "Old", created_at: new Date().toISOString(), tags: toStoryRow({ ...good(), sources: [], pictures: [{ url }] }).tags }]);
    const r = await saveReport({ report: good(), sources, event: "cholera-isiolo", topics: ["cholera"], pictures: [{ url }, { url: "https://upload.wikimedia.org/b.jpg", caption: "Clean water", credit: "CDC, Public domain", page: "https://commons.wikimedia.org/wiki/File:b.jpg" }] }, d.run);
    expect(r.data).toMatchObject({ saved: true });
    const info = readNewsTags(d.calls.at(-1)!.at(-1) as string[])!;
    expect(info).toMatchObject({ section: "kenya", event: "cholera-isiolo", topics: ["cholera"], auto: true });
    expect(info.pictures.map((p: { url: string }) => p.url)).toEqual(["https://upload.wikimedia.org/b.jpg"]);
    expect(info.sources[0].name).toBe("Ministry of Health, Kenya");
  });
  it("skips an event that was covered this week and holds a faulty report", async () => {
    const d = db([{ slug: "old", title: "Old", created_at: new Date().toISOString(), tags: ["news", "event:cholera-isiolo"] }]);
    expect((await saveReport({ report: good(), sources, event: "cholera-isiolo" }, d.run)).data).toHaveProperty("skipped");
    expect((await saveReport({ report: { ...good(), body: "x" }, sources }, d.run)).status).toBe(422);
  });
});

describe("the first articles", () => {
  const dir = "scripts/news/launch/";
  const all = fs.readdirSync(dir).map((f) => [f, readReport(fs.readFileSync(dir + f, "utf8"))] as const);
  it("there are at least ten, all complete", () => {
    expect(all.length).toBeGreaterThanOrEqual(10);
    for (const [f, r] of all) expect([f, problemsWith(r, null)]).toEqual([f, []]);
    expect(new Set(all.map(([, r]) => (r as { slug: string }).slug)).size).toBe(all.length);
  });
  it("each has its own picture for the top and at least one more inside, none used twice", () => {
    const urls = all.flatMap(([, r]) => r.pictures.map((p: { url: string }) => p.url));
    expect(new Set(urls).size).toBe(urls.length);
    for (const [f, r] of all) expect([f, r.pictures.length >= 2]).toEqual([f, true]);
  });
  it("links only to topic pages that exist", () => {
    const have = new Set((JSON.parse(fs.readFileSync("public/topics/index.json", "utf8")) as { s: string }[]).map((t) => t.s));
    expect(all.flatMap(([, r]) => r.topics).filter((t: string) => !have.has(t))).toEqual([]);
  });
});

describe("pages for search engines", () => {
  const row = { ...toStoryRow({ ...good(), slug: "cholera-isiolo", event: "e", sources: [{ name: "MoH", url: "https://www.health.go.ke/a" }], pictures: [], topics: ["cholera"] }), id: "1", created_at: new Date(now).toISOString() };
  it("carries the whole article, its sources and NewsArticle data", () => {
    const p = newsPage(row);
    expect(p.canonical).toBe("https://www.ompathstudy.com/news/cholera-isiolo");
    expect(p.body).toContain('<h2 id="the-response">'); expect(p.body).toContain("https://www.health.go.ke/a"); expect(p.body).toContain("/topic/cholera");
    expect((p.schema[0] as { "@type": string })["@type"]).toBe("NewsArticle");
  });
  it("lists a section and only the last two days in the news sitemap", () => {
    expect(newsListPage([row], "health").body).not.toContain("/news/cholera-isiolo");
    expect(newsListPage([row], "kenya").body).toContain("/news/cholera-isiolo");
    expect(newsSitemap([row], now)).toContain("<news:title>"); expect(newsSitemap([row], now + 3 * 86_400_000)).not.toContain("<news:title>");
  });
  it("finds the common questions", () => expect(faq(toHtml("## Common questions\n\n**Is it safe?** Yes, when boiled.\n\n## Next"))).toEqual([{ q: "Is it safe?", a: "Yes, when boiled." }]));
});

it("chooses open pictures and leaves out maps, portraits and small files", () => {
  const page = (index: number, title: string, over = {}) => ({ index, title: `File:${title}`, imageinfo: [{ width: 2000, height: 1200, mime: "image/jpeg", url: `https://upload.wikimedia.org/${title}`, thumburl: `https://thumb.wikimedia.org/${title}?x=1`, extmetadata: { LicenseShortName: { value: "CC BY 2.0" }, Artist: { value: "<a>NIAID</a>" }, ImageDescription: { value: "Virus particles seen under an electron microscope." } }, ...over }] });
  const got = readPictures({ query: { pages: { a: page(1, "Map of cases.png"), b: page(2, "Small.jpg", { width: 400 }), c: page(3, "Virus.jpg") } } });
  expect(got).toEqual([{ url: "https://upload.wikimedia.org/Virus.jpg", caption: "Virus particles seen under an electron microscope.", credit: "NIAID, CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File%3AVirus.jpg" }]);
});
it("names an event by illness and place", () => expect(eventKey([{ diseases: ["mpox"], counties: [], places: ["germany"], kenya: false, bag: new Set() }] as never)).toBe("mpox-germany"));

describe("articles written by hand", () => {
  it("publishes only the ones that are not there yet, and none without a picture", async () => {
    const row = (slug: string, cover = "https://upload.wikimedia.org/a.jpg") => ({ slug, title: slug, content: "<p>x</p>", cover_image_url: cover });
    let inserts = 0;
    const db = (s: TemplateStringsArray) => { if (/INSERT/.test(s[0])) inserts++; return Promise.resolve(/SELECT/.test(s[0]) ? [{ slug: "old" }] : []); };
    const r = await publishLaunch(db as never, [row("old"), row("new"), row("bare", "")] as never);
    expect(r.data).toEqual({ saved: ["new"], held: ["bare"], already: 1 });
    expect(inserts).toBe(1);
  });
});

describe("repairs before an article is refused", () => {
  const src = [{ name: "MoH", url: "https://www.health.go.ke/a", title: "Cholera", text: "Forty cases, 45 of them in Isiolo. ".repeat(12), official: true }];
  it("cuts a long summary at a sentence and never leaves a loose word", () => {
    const long = `${"Cholera is spreading in Isiolo after floods cut off clean water. ".repeat(5)}`;
    const s = fit(long, 255, 90);
    expect(s.length).toBeLessThanOrEqual(255); expect(s.endsWith(".")).toBe(true);
    expect(fit("Cholera spreads in Isiolo and the neighbouring counties of northern Kenya after floods, with more people at risk in the camps there", 110, 25).length).toBeLessThanOrEqual(110);
  });
  it("takes out sentences and rows with figures that no source has, and keeps decimals and the teaching part", () => {
    const r = repair({ title: "Cholera in Isiolo: what is known so far", summary: "Too short.", section: "kenya", key: ["There are 45 cases.", "There are 99 deaths."], body: "There are 45 cases in Isiolo. There are 99 deaths.\n\n## Figures\n\n| a | b |\n| - | - |\n| cases | 45 |\n| deaths | 99 |\n\n## For medical students\n\nGive 75 ml per kg." }, src);
    expect(r.body).not.toContain("99"); expect(r.body).toContain("| cases | 45 |"); expect(r.body).toContain("75 ml"); expect(r.key).toEqual(["There are 45 cases."]);
  });
  it("adds the missing parts in their place", async () => {
    const body = "Opening paragraph. ".repeat(60) + "\n\n## What this means for Kenya\n\nWash hands.";
    expect(missingParts({ body, section: "kenya" }).map((p) => p.kind)).toEqual(["more", "students"]);
    const text = "Clean water matters to everyone in the county. ".repeat(12);
    const r = await growReport({ report: { title: "Cholera in Isiolo", section: "kenya", key: [], body }, sources: src }, {}, (async () => ({ text: JSON.stringify({ sections: [{ h: "Why floods spread it", b: text }, { h: "For medical students", b: text }] }) })) as never);
    const heads = (r.data as { report: { body: string } }).report.body.match(/^## .*$/gm);
    expect(heads).toEqual(["## Why floods spread it", "## What this means for Kenya", "## For medical students"]);
  });
});

it("does not write a story again under another name", () => {
  const known = [{ event: "cholera-outbreak-kenya-2026", title: "Cholera in northern Kenya: what is known", time: now - 3_600_000 }];
  expect(pickEvents(feeds(), { now, known, max: 9 }).some((e: { event: string }) => /cholera-(isiolo|kenya)/.test(e.event))).toBe(false);
  expect(pickEvents(feeds(), { now, known: [], max: 9 }).some((e: { event: string }) => /cholera/.test(e.event))).toBe(true);
});

describe("sentences too close to a source", () => {
  const text = "The county plans to build a new maternity wing at the main referral hospital before the end of June. " + "More background follows here for length. ".repeat(8);
  const src = [{ name: "MoH", url: "https://www.health.go.ke/a", title: "Wing", text, official: true }];
  const copied = "The county plans to build a new maternity wing at the main referral hospital.";
  const report = { title: "New maternity wing planned for Kwale", summary: "", section: "kenya", key: [], body: `Kwale is growing. ${copied} Mothers will travel less.` };
  it("finds the sentence, rewords only that one, and drops it on the last try if it stays close", async () => {
    expect(closeSentences(report, src).map((c: { text: string }) => c.text)).toEqual([copied]);
    const say = (line: string) => (async () => ({ text: JSON.stringify({ lines: [line] }) })) as never;
    const ok = await rewordReport({ report, sources: src }, {}, say("Kwale wants more beds for mothers at its largest hospital."));
    expect((ok.data as { report: { body: string } }).report.body).toBe("Kwale is growing. Kwale wants more beds for mothers at its largest hospital. Mothers will travel less.");
    const gone = await rewordReport({ report, sources: src, last: true }, {}, say(copied));
    expect((gone.data as { report: { body: string } }).report.body).toBe("Kwale is growing. Mothers will travel less.");
  });
  it("keeps the section and the fuller text when a correction loses them", async () => {
    const old = { ...report, body: "Long text. ".repeat(200) };
    const r = await draftReport({ report: old, issues: ["x"], section: "kenya", sources: src }, {}, (async () => ({ text: JSON.stringify({ title: "", body: "Short." }) })) as never);
    expect((r.data as { report: { section: string; body: string; title: string } }).report).toMatchObject({ section: "kenya", title: old.title });
  });
});

it("cuts a report's address between words", () => {
  expect(addressOf("Kenya launches USD 36 million Community Health Workforce Programme in Kwale")).toBe("kenya-launches-usd-36-million-community-health-workforce-programme-in");
  expect(addressOf("Best medical schools in Kenya")).toBe("best-medical-schools-in-kenya");
});

it("never illustrates a health story with a donkey hospital, and looks further when the first pictures are used up", async () => {
  const pic = (index: number, title: string) => ({ index, title, imageinfo: [{ url: `https://upload.wikimedia.org/${title}`, thumburl: `https://upload.wikimedia.org/${title}`, width: 1600, height: 1000, mime: "image/jpeg", extmetadata: { LicenseShortName: { value: "CC BY 2.0" } } }] });
  const pages: Record<string, object> = {
    "0": { continue: { gsroffset: 50 }, query: { pages: { a: pic(1, "File:Donkey Hospital Lamu.jpg"), b: pic(2, "File:Used.jpg") } } },
    "50": { query: { pages: { c: pic(1, "File:Clinic Kisumu.jpg") } } },
  };
  const fetchImpl = async (url: string) => new Response(JSON.stringify(pages[new URL(url).searchParams.get("gsroffset") || "0"]));
  const got = await findPictures(["hospital Kenya"], new Set(["https://upload.wikimedia.org/File:Used.jpg"]), { fetchImpl: fetchImpl as unknown as typeof fetch, wait: 0 });
  expect(got.map((p: { url: string }) => p.url)).toEqual(["https://upload.wikimedia.org/File:Clinic Kisumu.jpg"]);
});

describe("a list of signs taken over from the source", () => {
  const signs = ["jaundice", "dark urine", "feeling very tired", "nausea", "vomiting", "pain in the abdomen"];
  const src = [{ name: "WHO", url: "https://www.who.int/a", title: "Hepatitis B", text: `Some people have acute illness with ${signs.join(", ")}.`, official: true }];
  const base = { title: "Hepatitis B explained for families", summary: "", section: "health", key: [] };
  it("puts the points in another order, and leaves numbered steps alone", () => {
    const body = `Signs:\n\n${signs.map((x) => `- ${x}`).join("\n")}\n\nMore text.`;
    const fixed = reorderLists({ ...base, body }, src);
    expect(sharedRun(fixed.body, src[0].text).length).toBeLessThan(9);
    for (const x of signs) expect(fixed.body).toContain(`- ${x}`);
    expect(fixed.body).toMatch(/\n\nMore text\.$/);
    const steps = signs.map((x, i) => `${i + 1}. ${x}`).join("\n");
    expect(reorderLists({ ...base, body: steps }, src).body).toBe(steps);
  });
  it("finds a copied run that goes over the end of a sentence", () => {
    const list = closeSentences({ ...base, body: "People may have jaundice, dark urine. Feeling very tired, nausea, vomiting, pain follow." }, src);
    expect(list).toHaveLength(1);
  });
});

it("a day full of guides is still a day without news", () => {
  const now = Date.now(), hour = 3_600_000;
  const known = [...Array.from({ length: 20 }, (_, i) => ({ event: `health-${i}`, time: now - hour })), { event: "ebola-uganda", time: now - hour }, { event: "older", time: now - 30 * hour }];
  expect(countDay(known, new Set(known.slice(0, 20).map((k) => k.event)), now)).toEqual({ news: 1, guides: 20 });
});

it("never takes sport or general news for health news", () => {
  const now = Date.now(), date = new Date(now - 3_600_000).toISOString();
  const item = (id: string, title: string, text: string) => ({ url: `https://${id}.example/${title.length}`, title, text, date });
  const from = (id: string, list: ReturnType<typeof item>[]) => list.map((i) => ({ ...i, time: Date.parse(i.date), source: id, name: id, official: false, region: "kenya" }));
  const list = (id: string) => from(id, [
    item(id, "What fans need to know about Kenya Railways tickets for Bayern vs Ajax match in Nairobi", "The international match is at the stadium. Hospitality seats are sold out in Kenya."),
    item(id, "President opens new road in Nakuru county, Kenya", "The road passes the county hospital. Patients and doctors were there. Kenya."),
    item(id, "Cholera outbreak kills 12 people in Garissa county, Kenya", "The ministry of health confirmed a cholera outbreak with 12 deaths in Garissa."),
  ]);
  const titles = pickEvents([...list("one"), ...list("two")], { now, max: 12, least: 0, days: 7 }).map((e: { title: string }) => e.title);
  expect(titles).toHaveLength(1);
  expect(titles[0]).toMatch(/Cholera/);
});

describe("news keeps coming by itself", () => {
  const now = Date.now();
  const rss = (title: string, link: string) => `<rss><item><title>${title}</title><link>${link}</link><pubDate>${new Date(now - 3_600_000).toUTCString()}</pubDate><description>Health news from Kenya.</description></item></rss>`;
  it("takes one health newsroom alone, but never for deaths or an outbreak", () => {
    const pick = (t: string) => pickEvents(readFeed(src("willow"), rss(t, "https://willowhealthmedia.org/a")), { now, least: 20 });
    expect(pick("Kenya hospitals get new cancer machines for early treatment")).toHaveLength(1);
    expect(pick("Cholera outbreak confirmed in Kitui hospital")).toHaveLength(0);
  });
  it("sees the health stories it used to miss, and still leaves out accusations, sport and politics", () => {
    const one = (id: string, t: string, url: string) => pickEvents(readFeed(src(id), rss(t, url)), { now, least: 14, days: 7 }).length;
    expect(one("capital", "Kisumu health workers threaten strike over medical cover", "https://capitalfm.africa/a")).toBe(1);
    expect(one("willow", "Kenya's C-section divide: routine in some counties, rare in others", "https://willowhealthmedia.org/b")).toBe(1);
    expect(one("medicalxpress", "Leisure-time exercise linked to lower risk of depression and anxiety", "https://medicalxpress.com/c")).toBe(1);
    expect(one("eastleigh", "Inside Kwale's drug seizure and the trafficking network under probe", "https://eastleighvoice.co.ke/d")).toBe(0);
    expect(one("kenyans", "Details of billions Kenya is set to receive from FIFA", "https://www.kenyans.co.ke/e")).toBe(0);
    expect(one("nation", "Doctor accused of fraud at Nairobi hospital", "https://nation.africa/f")).toBe(0);
  });
  it("finds where a feed has moved, on the same site only", () => {
    const page = `<link rel="alternate" type="application/rss+xml" href="https://other.example/rss"><link rel="alternate" type="application/rss+xml" title="Health" href="/health/feed.xml">`;
    expect(feedOnPage(page, "https://www.paper.co.ke/")).toBe("https://www.paper.co.ke/health/feed.xml");
    expect(feedOnPage("<p>nothing</p>", "https://www.paper.co.ke/")).toBe("");
  });
  it("reads a list of addresses", () => {
    const got = readFeed({ id: "x", name: "X", region: "kenya", kind: "sitemap" }, `<urlset><url><loc>https://x.co.ke/health/article/2001/new-cancer-centre-opens-in-kisumu</loc><lastmod>2026-12-28</lastmod></url></urlset>`);
    expect(got[0]).toMatchObject({ title: "New cancer centre opens in kisumu", region: "kenya" });
  });
  it("does not hold a story for naming the year we are in", () => {
    const report = good();
    expect(problemsWith({ ...report, body: `${report.body}\n\nThis is the position in ${new Date().getFullYear()}.` }, sources.map((s) => ({ ...s, date: "" }))).join()).not.toMatch(/in no source/);
  });
});

describe("nothing is invented", () => {
  const story = `<p>${"Eye care teams crossed the river in the Zambezi Region to screen families for trachoma, and the World Health Organization validated Namibia this month. ".repeat(6)}</p>`;
  const page = `<main><article><h3>Kenya completes 42 days with no Ebola</h3></article><div>${story}</div><article><h3>Zero leprosy in Angola</h3></article></main>`;
  it("reads the story and not the box of other stories", () => {
    expect(pageText(page)).toContain("Zambezi Region");
    expect(isAbout(pageText(page), "How Namibia eliminated trachoma in the Zambezi Region")).toBe(true);
    expect(isAbout("Kenya completes 42 days with no Ebola\nZero leprosy in Angola", "How Namibia eliminated trachoma")).toBe(false);
  });
  it("holds a report with a body, a place or an amount that no source has", () => {
    const report = { ...good(), body: `The Kenya Obstetric Society (KOGS) has called for a review in Kavango. About 1.2 million people were treated.\n\n${good().body}` };
    const found = problemsWith(report, sources).join(" ");
    expect(found).toMatch(/Obstetric/); expect(found).toMatch(/KOGS/); expect(found).toMatch(/Kavango/); expect(found).toMatch(/1\.2 million/);
    expect(problemsWith(good(), sources)).toEqual([]);
  });
  it("takes writing instructions out of headings and titles", () => {
    const r = cleanReport({ title: "Kenya medicines linked to irregular heartbeat –", body: "## Two opening paragraphs\n\nText.\n\n## For medical students (≈300 words)\n\nMore." });
    expect(r.title).toBe("Kenya medicines linked to irregular heartbeat");
    expect(r.body).toBe("Text.\n\n## For medical students\n\nMore.");
  });
});

it("knows a story it has told, under another title", () => {
  expect(sameStory("10 counties pay doctors' arrears as Sh150m remains pending", "Kenya Doctors Still Await Sh150 Million Salary Arrears, KMPDU Reports")).toBe(true);
  expect(sameStory("Mombasa's Baba Care draws 322,000 patients", "Kenya Doctors Still Await Sh150 Million Salary Arrears")).toBe(false);
  expect(problemsWith({ ...good(), body: `${good().body}\n\nThe article does not state how many.` }, sources).join()).toMatch(/Never write about/);
});
