import { beforeEach, describe, expect, it, vi } from "vitest";

const ask = vi.hoisted(() => ({ draft: vi.fn(), check: vi.fn() }));
vi.mock("../../supabase/functions/_shared/topicAi.js", async (load) => ({ ...(await load<object>()), askGroqDraft: ask.draft }));
vi.mock("../../supabase/functions/_shared/contentCheck.js", async (load) => ({ ...(await load<object>()), checkContent: ask.check }));

import { finalLayout, reviewStep } from "../../api/_lib/blogPolishVerify.js";
import { mayRun, worstFirst } from "../../api/_lib/blogPolishQueue.js";

const line = "Malaria is a parasitic infection spread by the female Anopheles mosquito, and severe disease needs treatment without delay. ";
const sections = Array.from({ length: 9 }, (_, i) => `## ${i + 1}. Section ${"abcdefghi"[i]}\n\n${line.repeat(10)}\n`);
const questions = Array.from({ length: 10 }, (_, i) => `### Question ${i + 1}\n\nWhat spreads malaria?\n\n**Answer:** The female Anopheles mosquito.\n\n**Explanation:** It carries the parasite.\n`);
const article = { title: "Malaria", category: "Year 4: Internal Medicine", content: [...sections, "## 10. Practice questions\n", ...questions].join("\n") };
const same = (prompt: string) => ({ text: prompt.split(/ARTICLE PART(?: TO REFINE)?:\n\n/)[1].replace(/\n\nReturn only the complete corrected Markdown for this part\.$/, ""), model: "test" });

describe("the review runs in short steps and keeps what is done", () => {
  beforeEach(() => { ask.draft.mockReset(); ask.check.mockReset(); });

  it("finishes over several requests without asking for the same section twice", async () => {
    ask.draft.mockImplementation(async (p: string) => same(p));
    ask.check.mockResolvedValue({ issues: [], model: "reviewer" });
    let state: any = null, review: any = null, steps = 0;
    while (!review && steps < 20) { const r: any = await reviewStep(article, state, {}); steps++; state = r.state && JSON.parse(JSON.stringify(r.state)); review = r.review; }
    expect(review.status).toBe("passed");
    expect(steps).toBeGreaterThan(1);
    expect(ask.draft.mock.calls.length).toBeLessThanOrEqual(5);
    expect(ask.check).toHaveBeenCalledTimes(1);
  });
  it("keeps the sections that succeeded when the quota runs out", async () => {
    let n = 0;
    ask.draft.mockImplementation(async (p: string) => { if (++n === 2) throw Object.assign(new Error("quota"), { status: 429 }); return same(p); });
    const r: any = await reviewStep(article, null, {});
    expect(r.quota).toBe(true);
    expect(r.state.parts.filter((x: any) => x.done).length).toBeGreaterThan(0);
  });
  it("starts again when the article was edited in between", async () => {
    ask.draft.mockImplementation(async (p: string) => same(p));
    const first: any = await reviewStep(article, null, {});
    const second: any = await reviewStep({ ...article, content: `${article.content}\nOne more line.` }, first.state, {});
    expect(second.state.mark).not.toBe(first.state.mark);
  });
  it("gives up after repeated failures instead of looping", async () => {
    ask.draft.mockRejectedValue(new Error("timed out"));
    let state: any = null;
    for (let i = 0; i < 3; i++) { const r: any = await reviewStep(article, state, {}); expect(r.hiccup).toBe(true); state = r.state; }
    await expect(reviewStep(article, state, {})).rejects.toThrow("timed out");
  });
  it("never accepts a paper with questions missing", () => {
    const paper = Array.from({ length: 12 }, (_, i) => `### Question ${i + 1}\n\nWhich organism causes this disease?\n\nA. One\nB. Two\nC. Three\nD. Four\n\nAnswer: B\n`);
    expect(finalLayout({ title: "MCQs" }, paper.join("\n"), paper.slice(1).join("\n")).reasons.join()).toContain("questions or options are missing");
  });
});

describe("the queue", () => {
  const row = (status: string, hoursAgo: number, more = {}) => ({ status, updated_at: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(), ...more });
  it("takes half-finished work first, then the messiest note", () => {
    const list = [{ id: "tidy", started: false, mess: 0, place: 0 }, { id: "messy", started: false, mess: 70, place: 1 }, { id: "half", started: true, mess: 0, place: 2 }];
    expect(list.sort(worstFirst).map((x) => x.id)).toEqual(["half", "messy", "tidy"]);
  });
  it("does not bring a held article back the same day", () => {
    expect(mayRun(undefined)).toBe(true);
    expect(mayRun(row("partial", 0))).toBe(true);
    expect(mayRun(row("done", 13, { ai_review_status: "held", verification_count: 1 }))).toBe(false);
    expect(mayRun(row("done", 24 * 8, { ai_review_status: "held", verification_count: 1 }))).toBe(true);
    expect(mayRun(row("done", 24 * 8, { ai_review_status: "held", verification_count: 3 }))).toBe(false);
    expect(mayRun(row("done", 9999, { ai_review_status: "passed" }))).toBe(false);
  });
});
