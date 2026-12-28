import { describe, expect, it } from "vitest";
import { BUSY, NO_CONNECTION, plainMessage } from "@/lib/plainMessage";
import { inParallel, readerCount } from "@/lib/extract-text";
import { progressOf } from "@/components/UploadCard";
import { lookFor } from "@/lib/noteCardArt.js";
import { geminiKeysFor, geminiRestMs, sinceGeminiRefill } from "../../supabase/functions/_shared/topicAi.js";

describe("messages students see", () => {
  it("hides the machinery", () => {
    for (const m of ["Supabase AI gateway is unavailable", "groq 429", "PGRST301: JWT expired", "Request failed (503)", "HTTP 500", "TypeError: x is not a function", "new row violates row-level security policy", "Gemini review failed (429)", "Unexpected token < in JSON"]) expect(plainMessage(m), m).toBe(BUSY);
    expect(plainMessage(new Error("Failed to fetch"))).toBe(NO_CONNECTION);
    expect(plainMessage("")).toBe(BUSY);
  });
  it("keeps sentences written for people", () => {
    for (const m of ["This paper is already on the site.", "Please sign in to add papers.", "KES 500 is the price for a month.", "That file is over 40 MB. Please upload a smaller one.", "The code has expired. Ask for a new one."]) expect(plainMessage(m)).toBe(m);
  });
});

describe("uploads", () => {
  it("reads pages side by side but keeps their order", async () => {
    let now = 0, most = 0;
    const out = await inParallel(7, 3, async (n) => { most = Math.max(most, ++now); await new Promise((r) => setTimeout(r, 8 - n)); now--; return n; });
    expect(out).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(most).toBe(3);
    expect([readerCount(1), readerCount(4), readerCount(16)]).toEqual([1, 2, 4]);
  });
  it("fills the circle, then turns it until the questions are ready", () => {
    const job = { id: "a", name: "a.pdf", size: 1, university: "", fraction: 0.5, stage: "", addedAt: 0 };
    expect(progressOf({ ...job, state: "working" }).value).toBeCloseTo(0.35);
    expect(progressOf({ ...job, state: "uploaded", pages: { token: "t", sent: 5, total: 10 } }).value).toBeCloseTo(0.845);
    expect(progressOf({ ...job, state: "uploaded" }).value).toBeNull();
  });
});

describe("the medical reader's daily allowance", () => {
  const env = { GEMINI_API_KEYS: "k1,k2,k3,k4,k5,k6" };
  const at = (h: number) => Date.UTC(2026, 11, 28, h);
  it("opens to scheduled work little by little and never touches the students' share", () => {
    const counts = [8, 14, 20, 26, 31].map((h) => geminiKeysFor(env, "workflow", at(h)).length);
    expect(counts).toEqual([1, 2, 3, 4, 4]);
    expect(geminiKeysFor(env, "workflow", at(31))).not.toContain("k1");
    expect(geminiKeysFor(env, "user", at(8))).toHaveLength(6);
  });
  it("rests a spent day until the refill and a spent minute for a minute", () => {
    expect(sinceGeminiRefill(at(8))).toBe(0);
    expect(geminiRestMs("GenerateRequestsPerDayPerProjectPerModel", at(20))).toBe(12 * 3_600_000 + 60_000);
    expect(geminiRestMs("GenerateRequestsPerMinutePerProject", at(20))).toBe(60_000);
  });
});

it("draws a different share picture for each kind of page", () => {
  const kinds = ["MCQs", "Flashcards", "Exam", "Past papers", "Essays", "Notes", "Topic", "Anki", "Upload", "Health news", "Books", "App"];
  expect(new Set(kinds.map((k) => lookFor(k).art)).size).toBe(kinds.length);
});
