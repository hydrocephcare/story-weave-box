import { describe, expect, it, vi } from "vitest";
// @ts-expect-error plain JS module without types
import { sweepBatch, weakNote, weakSet } from "../../api/_lib/contentSweep.js";
import { isJunkTopic } from "@/lib/topicMeta";

const long = "## Causes\n\n" + "Rheumatic fever follows an untreated throat infection with group A streptococcus. ".repeat(40);
const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;

describe("nightly sweep", () => {
  it("keeps a real note and hides an empty one", () => {
    expect(weakNote({ title: "Rheumatic fever", content: long })).toEqual([]);
    expect(weakNote({ title: "PAT 14 with ans", content: "1. A\n2. B\n3. C\n4. D\n5. E\n6. A" }).length).toBeGreaterThan(0);
  });
  it("hides question sets that are too small to use", () => {
    const q = { question: "Which valve is most often affected?", options: ["Mitral", "Aortic", "Tricuspid", "Pulmonary"] };
    expect(weakSet("mcq_sets", { questions: Array(10).fill(q) })).toEqual([]);
    expect(weakSet("mcq_sets", { questions: Array(3).fill(q) })).toEqual(["only 3 usable questions"]);
    expect(weakSet("essays", { short_answer_questions: [], long_answer_questions: "[]" })).toEqual(["no questions"]);
  });
  it("never hides a page a person brought back, and writes nothing on a dry run", async () => {
    const rows = [{ id: id(1), title: "Thin", slug: "thin", content: "Too short." }, { id: id(2), title: "Restored", slug: "restored", content: "Also short." }];
    const query = vi.fn(async (text: string) => /^SELECT id/.test(text) ? rows : /FROM public.content_sweep_log/.test(text) ? [{ item_id: id(2) }] : []);
    const dry = await sweepBatch({ query }, { kind: "articles", dryRun: true });
    expect(dry.hidden.map((h: { slug: string }) => h.slug)).toEqual(["thin"]);
    expect(query.mock.calls.some(([t]) => /^UPDATE/.test(t))).toBe(false);
    await sweepBatch({ query }, { kind: "articles" });
    expect(query.mock.calls.filter(([t]) => /^UPDATE/.test(t))).toHaveLength(1);
  });
  it("does not make topic pages out of exam file names", () => {
    expect(isJunkTopic("PAT 14 with ans")).toBe(true);
    expect(isJunkTopic("Rheumatic fever")).toBe(false);
    expect(isJunkTopic("Cat scratch disease")).toBe(false);
  });
});
