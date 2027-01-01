import { beforeEach, describe, expect, it, vi } from "vitest";
const rows: Record<string, unknown[]> = {
  "Health news": [{ id: "1", title: "Malaria vaccine reaches Siaya", slug: "malaria-siaya", category: "Health news", created_at: new Date().toISOString(), meta_description: "x" }, { id: "2", title: "A flood in Busia", slug: "flood", category: "Health news", created_at: new Date().toISOString(), meta_description: "Malaria cases may rise" }, { id: "3", title: "Nothing of it", slug: "no", category: "Health news", created_at: new Date().toISOString(), meta_description: "x" }],
  "Health questions": [{ id: "4", title: "How long does malaria last?", slug: "malaria-last", category: "Health questions", created_at: "2026-10-01", meta_description: "About a week" }],
};
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => { let c = ""; const q: Record<string, unknown> = {}; for (const k of ["select", "is", "or", "order"]) q[k] = () => q; q.eq = (k: string, v: string) => { if (k === "category") c = v; return q; }; q.limit = () => Promise.resolve({ data: rows[c] ?? [] }); return q; } } }));
vi.mock("@/next/data", () => ({ loadOpen: () => Promise.resolve([{ slug: "mal", title: "Malaria research fellowship", kind: "fellowship", summary: "", organiser: "KEMRI", place: "Kisumu", topics: [], closes_on: "2999-01-01" }, { slug: "x", title: "Nursing week", kind: "conference", summary: "", organiser: "", place: "", topics: [] }]) }));
import { everywhere } from "@/lib/everywhere";

describe("one search over everything", () => {
  beforeEach(() => vi.clearAllMocks());
  it("finds news, answers, events and the condition for malaria", async () => {
    const hits = await everywhere("malaria", ["malaria"]), groups = new Set(hits.map((h) => h.group));
    expect([...groups].sort()).toEqual(["Events and opportunities", "Health news", "Health questions", "Symptoms, conditions and medicines"]);
    expect(hits.some((h) => h.href === "/news/no" || h.href.includes("/x"))).toBe(false);
    const news = hits.filter((h) => h.group === "Health news").sort((a, b) => b.score - a.score);
    expect(news[0].href).toBe("/news/malaria-siaya");
  });
});
import { readPlan } from "@/lib/edge-cache-rules";
describe("search for guests", () => {
  it("reads every list it needs from the shared copy, so one slow list cannot empty the page", () => {
    for (const [t, q] of [["search_aliases", "approved=eq.true"], ["syllabus_topics", "published=eq.true"], ["articles", "published=eq.true"], ["mcq_sets", "published=eq.true"], ["flashcard_sets", "published=eq.true"], ["units", "published=eq.true"], ["academic_years", ""]]) expect(readPlan(t, new URLSearchParams(q), ""), t).toMatchObject({ scope: "shared" });
    expect(readPlan("search_aliases", new URLSearchParams(""), "")).toBeNull();
  });
});
