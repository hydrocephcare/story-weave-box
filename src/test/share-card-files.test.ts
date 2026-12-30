import fs from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { onRequestGet } from "../../functions/api/note-card.js";
import { SUBJECT_KINDS, SUBJECT_PICS, pageCard } from "@/lib/sharePictures.js";

const SITE = "https://www.ompathstudy.com";
let asked: string[] = [];
beforeEach(() => {
  asked = [];
  vi.stubGlobal("fetch", async (url: string | URL) => {
    const u = new URL(String(url));
    asked.push(u.href);
    if (u.origin !== SITE) return new Response("photo", { headers: { "content-type": "image/jpeg" } });
    const file = `public${u.pathname}`;
    // the site answers a missing file with its own page, not with "not found"
    if (!fs.existsSync(file)) return new Response("<!doctype html>", { headers: { "content-type": "text/html" } });
    return new Response(fs.readFileSync(file), { headers: { "content-type": file.endsWith(".json") ? "application/json" : "image/jpeg" } });
  });
});
afterEach(() => vi.unstubAllGlobals());
const card = async (q: Record<string, string>) => { const r = await onRequestGet({ request: new Request(`${SITE}/api/note-card?${new URLSearchParams(q)}`) } as never); return { status: r.status, type: r.headers.get("content-type"), from: asked[asked.length - 1] }; };

describe("share pictures are finished files", () => {
  it("draws nothing while a request waits", () => {
    const code = fs.readFileSync("functions/api/note-card.js", "utf8");
    expect(code).not.toMatch(/satori|resvg|noteCardTree|wasm/i);
  });
  it("has a card for every main page", () => {
    for (const page of JSON.parse(fs.readFileSync("scripts/seo/share-pages.json", "utf8"))) expect(fs.existsSync(`public/share/card/${pageCard(page)}.jpg`), page.title).toBe(true);
    for (const [, subject] of SUBJECT_PICS) for (const kind of Object.keys(SUBJECT_KINDS)) expect(fs.existsSync(`public/share/card/${kind}-${subject}.jpg`), `${kind}-${subject}`).toBe(true);
  });
  it("answers every kind of page with a picture", async () => {
    for (const kind of ["Anki", "MCQs", "Flashcards", "Exam", "Exams", "Past papers", "Full Examination Paper", "Upload", "Written questions", "Clinical", "Pharmacology", "Books", "Games", "Research", "App", "Health news", "Health questions", "Stories", "Student story", "Timetable", "Course outline", "Topic", "Notes", "Contest", "Coming soon", "System", "Ompath Study", ""]) {
      const r = await card({ title: "Something new", kind });
      expect([r.status, r.type, r.from.includes("/share/card/")], kind).toEqual([200, "image/jpeg", true]);
    }
  });
  it("prefers the page's own picture, then its own card, then its subject", async () => {
    expect((await card({ title: "Malaria", kind: "Topic", pic: "wiki" })).from).toContain("Life_Cycle_of_the_Malaria_Parasite");
    const id = Object.keys(JSON.parse(fs.readFileSync("public/pictures/mcq.json", "utf8")))[0];
    expect((await card({ title: "Set", kind: "MCQs", own: `mcq:${id}` })).from).toContain("upload.wikimedia.org");
    expect((await card({ title: "Anki Card Maker | Create flashcards from lecture materials", kind: "Anki" })).from).toContain("/share/card/page-anki-anki-card-maker.jpg");
    expect((await card({ title: "Hernia", kind: "Notes", unit: "Surgery", own: "article:none" })).from).toContain("/share/card/notes-surgery.jpg");
    expect((await card({ title: "A story", kind: "Student story", image: "https://cdn.ompathstudy.com/a.jpg" })).from).toBe("https://cdn.ompathstudy.com/a.jpg");
    expect((await card({ title: "Thyroid", host: "Ann", kind: "Friend Zone" })).from).toContain("friend-zone-invite");
  });
  it("does not fetch from unknown places", async () => {
    await card({ title: "x", kind: "Notes", image: "https://example.com/a.jpg" });
    expect(asked.some((u) => u.includes("example.com"))).toBe(false);
  });
});
