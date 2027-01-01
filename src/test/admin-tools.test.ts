import { describe, expect, it, vi } from "vitest";
import { fitPrompt, providerOrder } from "../../api/_lib/llm.js";
import { ADMIN_JOBS, announce, clip, keepsEverything, lookAt, ourUrls, sections } from "../../api/_lib/adminContent.js";
import { extractMcqs } from "../../api/_lib/noteSorting.js";
import { addressesIn, judge, kindOf, likeness, readHead } from "../../api/_lib/seoErrors.js";
import { mergeRules, readRules, ruleFor } from "../../functions/_lib/pageRules.js";
import { SHELVES, changesFor, fixLine, paymentsLine } from "@/lib/adminSiteTools";

describe("what the admin AI is sent", () => {
  it("always keeps the instructions and the newest message, and drops the oldest turns first", () => {
    const msgs = [{ content: "RULES" }, { content: "old ".repeat(400) }, { content: "recent" }, { content: "publish the malaria note" }];
    const sent = fitPrompt(msgs, 200);
    expect(sent.startsWith("RULES")).toBe(true);
    expect(sent.endsWith("publish the malaria note")).toBe(true);
    expect(sent).toContain("recent");
    expect(sent).not.toContain("old old");
  });
  it("never goes over the limit, even with a very long paste", () => {
    expect(fitPrompt([{ content: "R".repeat(500) }, { content: "T".repeat(5000) }], 1000).length).toBeLessThanOrEqual(1000);
  });
  it("gives a long paste to the service that can read it", () => { expect(providerOrder("groq", 50000)[0]).toBe("gemini"); expect(providerOrder("groq", 4000)[0]).toBe("groq"); });
});

describe("improving a note", () => {
  it("cuts only between sections and loses nothing", () => {
    const text = Array.from({ length: 12 }, (_, i) => `## Part ${i}\n\n${"word ".repeat(300)}\n`).join("\n");
    const parts = sections(text, 4000);
    expect(parts.length).toBeGreaterThan(3);
    expect(parts.join("").replace(/\s/g, "")).toBe(text.replace(/\s/g, ""));
    expect(parts.every((p) => p.startsWith("## "))).toBe(true);
  });
  it("refuses a version that drops a dose, a picture or a table row", () => {
    const old = "Give 500 mg twice a day. ![x](https://a.b/c.jpg)\n| a | b |\n|---|---|\n| 1 | 2 |";
    expect(keepsEverything(old, old.replace("500 mg", "250 mg"))).toBe(false);
    expect(keepsEverything(old, old.replace("![x](https://a.b/c.jpg)", "a picture of x here now"))).toBe(false);
    expect(keepsEverything(old, `${old}\nMore.`)).toBe(true);
  });
  it("a description ends at a word", () => { expect(clip("one two three four", 10)).toBe("one two"); });
});

describe("tidying", () => {
  it("leaves out a question whose answer is not marked", () => {
    const q = (n: number, answer: string) => `Question ${n}\nWhich of these is the commonest cause number ${n}?\nA) First thing\nB) Second thing\nC) Third thing\nD) Fourth thing\n${answer}\n`;
    expect(extractMcqs([q(1, "Answer: B"), q(2, ""), q(3, "Answer: D")].join("\n"))).toHaveLength(2);
  });
  it("never offers to delete", () => { expect(lookAt({ id: "1", title: "Empty", content: "", category: "Year 1: Anatomy" }).fixes).toEqual({ move_to_raw: true }); });
});

describe("search engines", () => {
  it("sends only our own pages, each to its own site", async () => {
    expect(ourUrls(["/news/x", "https://evil.com/a", "https://ompathstudy.com/blog/y", "https://www.ompathstudy.com/admin"])).toEqual(["https://health.ompathstudy.com/news/x", "https://www.ompathstudy.com/blog/y"]);
    const post = vi.fn(async () => new Response("", { status: 200 }));
    expect((await announce(["/news/x", "/blog/y"], post as never)).submitted).toBe(2);
    expect(post).toHaveBeenCalledTimes(2);
  });
  it("reads what was pasted", () => {
    expect(kindOf("Duplicate without user-selected canonical")).toBe("canonical");
    expect(kindOf("Not found (404)")).toBe("not_found");
    expect(addressesIn("Not found (404)\nhttps://www.ompathstudy.com/blog/old-page\t1 Dec\n/mcqs/gone and https://example.com/x")).toEqual(["https://www.ompathstudy.com/blog/old-page", "https://www.ompathstudy.com/mcqs/gone"]);
    expect(readHead('<title>A &amp; B</title><link rel="canonical" href="https://x/y"><meta name="robots" content="noindex">')).toMatchObject({ title: "A & B", canonical: "https://x/y", robots: "noindex" });
    expect(likeness("acute-abdomen-notes", "acute-abdomen-and-appendicitis")).toBeGreaterThan(0.6);
    expect(likeness("acute-abdomen", "renal-failure")).toBe(0);
  });
  const db = { from: () => ({ select: () => ({ or: () => ({ limit: () => ({ eq: () => ({ is: async () => ({ data: [{ slug: "acute-abdomen-explained" }] }), then: (f: (v: unknown) => void) => f({ data: [] }) }) }) }) }) }) };
  it("proposes the closest live page for a lost address", async () => {
    const r = await judge({ url: "https://www.ompathstudy.com/blog/acute-abdomen", status: 404, hops: [], final: "" }, "not_found", db);
    expect(r.fix).toEqual({ redirects: [{ from: "/blog/acute-abdomen", to: "/blog/acute-abdomen-explained" }] });
  });
  it("does not call a normal redirect a mistake", async () => {
    const r = await judge({ url: "https://www.ompathstudy.com/about", status: 200, hops: [{ status: 301, to: "x" }], final: "https://www.ompathstudy.com/about-us" }, "redirect", db);
    expect(r.ok).toBe(true); expect(r.fix).toBeNull();
  });
});

describe("address rules", () => {
  const rules = (c: object, old: unknown = null) => mergeRules(readRules(old), c);
  it("moves an address, one jump only", () => {
    const one = rules({ redirects: [{ from: "/a/", to: "/b" }] }), two = rules({ redirects: [{ from: "/b", to: "/c" }] }, one);
    expect(ruleFor(two, "/a")).toEqual({ to: "/c" });
    expect(ruleFor(two, "/b/")).toEqual({ to: "/c" });
  });
  it("can never make a loop, or touch the front page, the admin or another site", () => {
    const back = rules({ redirects: [{ from: "/b", to: "/a" }] }, rules({ redirects: [{ from: "/a", to: "/b" }] }));
    expect(back.redirects).toEqual({ "/b": "/a" });
    expect(rules({ redirects: [{ from: "/", to: "/x" }, { from: "/admin/seo", to: "/x" }, { from: "/x", to: "https://evil.com/" }, { from: "/x", to: "//evil.com" }], gone: ["/", "/api/ai"] })).toEqual({ redirects: {}, gone: [] });
  });
  it("marks a page as gone and takes it back", () => { const g = rules({ gone: ["/old"] }); expect(ruleFor(g, "/old")).toEqual({ gone: true }); expect(ruleFor(rules({ remove: ["/old"] }, g), "/old")).toBeNull(); });
});

describe("the assistant's tools for every site", () => {
  it("checks a change before it is made", () => {
    expect(changesFor(SHELVES.event, { closes_on: "2027-02-01", country: "ke", title: "Congress" }).patch).toEqual({ closes_on: "2027-02-01", country: "KE", title: "Congress" });
    expect(changesFor(SHELVES.event, { closes_on: "next week" }).problem).toBeTruthy();
    expect(changesFor(SHELVES.note, { slug: "new-address" }).problem).toBeTruthy();
    expect(changesFor(SHELVES.group, { link: "javascript:alert(1)" }).problem).toBeTruthy();
  });
  it("says in words what it will do", () => {
    expect(fixLine({ redirects: [{ from: "/a", to: "/b" }], gone: ["/c"] })).toContain("/a → /b");
    expect(fixLine({})).toBe("");
    expect(paymentsLine({ mode: "on" }).problem).toBeTruthy();
    expect(paymentsLine({ mode: "on", price: 200, days: 30 }).line).toMatch(/KES 200/);
  });
  it("every tool the server may plan is known to the browser", async () => {
    const fs = await import("node:fs"), server = fs.readFileSync("api/_lib/adminAgent.js", "utf8"), browser = fs.readFileSync("src/lib/adminAgent.ts", "utf8");
    for (const [, tool] of (/KNOWN = new Set\(\[([^\]]+)\]/.exec(server)?.[1] || "").matchAll(/"([a-z_]+)"/g)) expect(browser.includes(`"${tool}"`), tool).toBe(true);
  });
  it("the four services the admin buttons call exist", () => { for (const n of ["content-upgrade", "bulk-cleanup", "google-indexing", "seo-batch-update", "seo-errors"]) expect(ADMIN_JOBS[n as keyof typeof ADMIN_JOBS], n).toBeTypeOf("function"); });
});
