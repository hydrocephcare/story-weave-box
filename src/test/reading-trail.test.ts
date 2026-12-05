import { beforeEach, describe, expect, it, vi } from "vitest";

const rows: Record<string, any[]> = {
  user_resource_progress: [],
  articles: [],
};
const upserts: any[] = [];
vi.mock("@/integrations/supabase/client", () => {
  const chain = (table: string) => {
    const q: any = {
      select: () => q, eq: () => q, in: () => q, order: () => q, limit: () => Promise.resolve({ data: rows[table] }),
      upsert: (v: any) => { upserts.push({ table, v }); return Promise.resolve({ error: null }); },
      maybeSingle: () => Promise.resolve({ data: null }),
      then: (res: any) => res({ data: rows[table] }),
    };
    return q;
  };
  return { supabase: { from: (t: string) => chain(t) } };
});

import { loadReadIds, loadTrail, saveNotePosition, syncTrailToAccount, trackNoteOpen } from "@/lib/readingTrail";

const USER_ID = "550e8400-e29b-41d4-a716-446655440000";
const NOTE_ID = "550e8400-e29b-41d4-a716-446655440001";
const PHONE_NOTE_ID = "550e8400-e29b-41d4-a716-446655440002";
const GUEST_NOTE_ID = "550e8400-e29b-41d4-a716-446655440003";

beforeEach(() => { localStorage.clear(); upserts.length = 0; rows.user_resource_progress = []; rows.articles = []; });

describe("reading trail", () => {
  it("remembers a note on this device and in the account when signed in", async () => {
    await trackNoteOpen(USER_ID, { id: NOTE_ID, title: "Normal Growth", category: "Year 4: Paediatrics" });
    expect(upserts.some((u) => u.table === "user_resource_progress" && u.v.resource_id === NOTE_ID && u.v.user_id === USER_ID)).toBe(true);
    const t = await loadTrail(null);
    expect(t[0].id).toBe(NOTE_ID);
  });

  it("a guest only keeps it locally", async () => {
    await trackNoteOpen(null, { id: "n2", title: "Asthma", category: "Year 4: Internal Medicine" });
    expect(upserts.length).toBe(0);
    expect((await loadTrail(null))[0].title).toBe("Asthma");
  });

  it("saves how far the reader got and counts 80% or more as read", async () => {
    await saveNotePosition(USER_ID, NOTE_ID, 0.9);
    expect(upserts.at(-1).v.progress_percent).toBe(90);
    expect((await loadReadIds(null)).has(NOTE_ID)).toBe(true);
    await saveNotePosition(null, "n4", 0.3);
    expect((await loadReadIds(null)).has("n4")).toBe(false);
  });

  it("merges what the account remembers (another device) with this device", async () => {
    await trackNoteOpen(null, { id: "local1", title: "Local note", category: "Year 4: X" });
    rows.user_resource_progress = [{ resource_id: PHONE_NOTE_ID, status: "in_progress", progress_percent: 42, last_opened_at: new Date(Date.now() + 1000).toISOString() }];
    rows.articles = [{ id: PHONE_NOTE_ID, title: "Read on the phone", slug: "year-4-x-read-on-the-phone-abc123", category: "Year 4: X" }, { id: "local1", title: "Local note", slug: null, category: "Year 4: X" }];
    const t = await loadTrail(USER_ID);
    expect(t.map((i) => i.id)).toEqual([PHONE_NOTE_ID, "local1"]);
    expect(t[0].at).toBeCloseTo(0.42, 2);
    expect(t[0].done).toBe(false);
  });

  it("keeps legacy non-UUID resources local instead of syncing them to UUID columns", async () => {
    await trackNoteOpen(null, { id: "legacy-article-42", title: "Legacy note", category: "Year 4: X" });
    await syncTrailToAccount(USER_ID);
    expect(upserts).toHaveLength(0);
    expect((await loadTrail(null))[0].id).toBe("legacy-article-42");
  });

  it("pushes what a guest read into the account after sign-in", async () => {
    await trackNoteOpen(null, { id: GUEST_NOTE_ID, title: "Guest note", category: "Year 4: X" });
    await syncTrailToAccount(USER_ID);
    expect(upserts.at(-1).v[0].user_id).toBe(USER_ID);
    expect(upserts.at(-1).v[0].resource_id).toBe(GUEST_NOTE_ID);
  });
});

describe("a note counts as read only when the reader really spent time on it", () => {
  it("scrolling to the end in a few seconds is not a read", async () => {
    const became = await saveNotePosition(null, "fast", 0.97, 8, 90);
    expect(became).toBe(false);
    expect((await loadReadIds(null)).has("fast")).toBe(false);
  });
  it("reaching the end after enough time is a read, and says so only once", async () => {
    await saveNotePosition(null, "slow", 0.5, 70, 90);
    expect(await saveNotePosition(null, "slow", 0.95, 95, 90)).toBe(true);
    expect(await saveNotePosition(null, "slow", 0.99, 120, 90)).toBe(false);
    expect((await loadReadIds(null)).has("slow")).toBe(true);
  });
});
