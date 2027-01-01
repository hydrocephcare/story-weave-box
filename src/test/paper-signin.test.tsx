import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { paperTask, readAnswers } from "../../api/_lib/paperDesk.js";

const SLUG = "bit4105-advanced-business-data-structures-and-algorithms-main-exam-2019-2020";
const who = vi.hoisted(() => ({ user: null as { id: string } | null }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: who.user, loading: false }) }));
vi.mock("@/lib/answersPaywall", () => ({ usePaywall: () => ({ enabled: false }), isPaid: () => false, markPaid: () => undefined }));
vi.mock("@/lib/dentalAnswers", () => ({ loadSeo: async () => null, loadAnswers: async () => new Proxy({}, { get: (_t, k) => (typeof k === "string" && k !== "then" ? "- A point that answers the question" : undefined), has: () => true }) }));
import DentalPaperPage from "@/pages/dental/DentalPaperPage";

const open = async () => {
  render(<HelmetProvider><MemoryRouter initialEntries={[`/it/papers/${SLUG}`]}><Routes><Route path="/it/papers/:slug" element={<DentalPaperPage />} /></Routes></MemoryRouter></HelmetProvider>);
  await screen.findAllByText("Show answer", undefined, { timeout: 8000 });
};
const next = () => fireEvent.click(screen.getAllByText("Show answer")[0]);

describe("answers of a past paper", () => {
  beforeEach(() => { who.user = null; }); afterEach(cleanup);
  it("opens three for a guest, then asks them to sign in and come back", async () => {
    await open(); next(); next(); next(); expect(screen.queryByRole("dialog")).toBeNull(); expect(screen.getAllByText("Hide answer")).toHaveLength(3);
    next(); expect(screen.getByRole("dialog").textContent).toContain("Sign in to see every answer");
    expect(screen.getByText("Sign in or create an account").getAttribute("href")).toContain(encodeURIComponent(`/it/papers/${SLUG}`)); expect(screen.getAllByText("Hide answer")).toHaveLength(3);
    fireEvent.click(screen.getByText("Not now")); fireEvent.click(screen.getByText("Read with answers")); expect(screen.getByRole("dialog")).toBeTruthy();
  });
  it("opens all of them for a signed-in reader", async () => {
    who.user = { id: "u" }; await open(); for (let i = 0; i < 5; i++) next();
    expect(screen.queryByRole("dialog")).toBeNull(); expect(screen.getAllByText("Hide answer")).toHaveLength(5);
  });
});

describe("the answers still to be written", () => {
  const good = "- The first point, with a reason that helps.\n- The second point, with an example.";
  it("keeps each answer with its own question and drops the empty ones", () => {
    expect(readAnswers(`### 1\n${good}\n\n### 3\n${good}\n### 2\nno`, 3)).toEqual([good, null, good]);
  });
  it("saves what was written and moves the rest to the back of the line", async () => {
    const ran: string[] = [], rows = [{ slug: "a", qkey: "1", unit: "U", marks: 2, question: "What is a stack in computing?" }, { slug: "a", qkey: "2", unit: "U", marks: null, question: "What is a queue in computing?" }];
    const db = () => (async (s: TemplateStringsArray) => { const q = s.join("?"); ran.push(q); return q.includes("count(*)") ? [{ n: 9 }] : q.startsWith("SELECT") ? rows : []; }) as never;
    expect((await paperTask("paper-answers", {}, { db, env: {}, write: async () => `### 1\n${good}` }))!.data).toEqual({ asked: 2, saved: 1, left: 8 });
    expect(ran.filter((q) => q.includes("SET answer"))).toHaveLength(1); expect(ran.filter((q) => q.includes("SET seen_at"))).toHaveLength(1);
  });
});
