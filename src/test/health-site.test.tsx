import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { ReactElement } from "react";

const story = (i: number, category = "Health news") => ({ id: `${category}${i}`, slug: `s-${i}`, title: `Story number ${i}`, category, created_at: "2026-12-30T08:00:00Z", cover_image_url: i === 2 ? "https://x.test/1.jpg" : `https://x.test/${i}.jpg`, meta_description: `Summary ${i}`, reading_time_minutes: 4, info: { section: category === "Health news" ? "world" : "question", group: "what", about: "asthma", event: "", updated: "", key: [], sources: [], pictures: [], topics: [] } });
vi.mock("@/lib/news", async (real) => ({ ...(await real() as object), useNews: (n = 9, c = "Health news") => Array.from({ length: Math.min(n, 9) }, (_, i) => story(i + 1, c)) }));

import HealthHub from "@/pages/health/HealthHub";
import { findHealth, findPages } from "@/lib/healthFind";
import Symptoms, { SymptomPage } from "@/pages/health/Symptoms";
import Conditions, { ConditionPage } from "@/pages/health/Conditions";
import CoursePapers from "@/pages/CoursePapers";
import FirstAid from "@/pages/health/FirstAid";
import Medicines, { MedicinePage } from "@/pages/health/Medicines";
import HealthCalculators from "@/pages/health/HealthCalculators";
import LabResults, { placeOnBar } from "@/pages/health/LabResults";
import Vaccines from "@/pages/health/Vaccines";
import Outbreaks from "@/pages/health/Outbreaks";
import VisitPlan from "@/pages/health/VisitPlan";
import Wellbeing from "@/pages/health/Wellbeing";
import GetHelp from "@/pages/health/GetHelp";
import HowWeWrite from "@/pages/health/HowWeWrite";
import Questions from "@/pages/Questions";
import CoursesHome from "@/pages/CoursesHome";
import HomeNews from "@/components/HomeNews";
import { HealthFooter, HealthHeader } from "@/components/health/HealthFrame";
import { CoursesFooter, CoursesHeader } from "@/components/CoursesFrame";
import { setCountry } from "@/health/country";

const show = (page: ReactElement, at: string | { pathname: string; state: unknown } = "/x", path = "*") => render(<MemoryRouter initialEntries={[at]}><Routes><Route path={path} element={page} /></Routes></MemoryRouter>);
beforeEach(() => { window.scrollTo = vi.fn() as never; Element.prototype.scrollIntoView = vi.fn(); vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ value: [{ Title: "Cholera - Chad", PublicationDate: new Date().toISOString(), UrlName: "x" }], results: [] }), { status: 200 }))); act(() => setCountry("GB")); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const PAGES: [string, ReactElement][] = [["HealthHub", <HealthHub />], ["Symptoms", <Symptoms />], ["Conditions", <Conditions />], ["FirstAid", <FirstAid />], ["Medicines", <Medicines />], ["HealthCalculators", <HealthCalculators />], ["LabResults", <LabResults />], ["Vaccines", <Vaccines />], ["Outbreaks", <Outbreaks />], ["VisitPlan", <VisitPlan />], ["Wellbeing", <Wellbeing />], ["GetHelp", <GetHelp />], ["HowWeWrite", <HowWeWrite />], ["Questions", <Questions />], ["CoursesHome", <CoursesHome />]];

describe("the health site for the whole world", () => {
  it.each(PAGES)("%s has one main heading, in English, and no other country's numbers", async (name, page) => {
    show(page); await act(async () => { await Promise.resolve(); });
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    document.querySelectorAll("select").forEach((s) => s.remove()); const text = document.body.textContent!; expect(text).not.toMatch(/Kiswahili|Lugha/);
    if (!["HowWeWrite", "CoursesHome", "Questions", "Outbreaks"].includes(name)) expect(text).not.toMatch(/Kenya|Befrienders|\b1199\b/);
  });
  it("shows the numbers of the reader's country", () => {
    show(<GetHelp />); expect(document.querySelector('a[href="tel:116123"]')).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Your country"), { target: { value: "KE" } });
    expect(document.querySelector('a[href="tel:999"]')).toBeTruthy(); expect(document.querySelector('a[href="tel:1195"]')).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Your country"), { target: { value: "US" } });
    expect(document.querySelector('a[href="tel:911"]')).toBeTruthy(); expect(document.body.textContent).not.toContain("Kenya Master");
  });
  it("finds symptoms, medicines, tests and answers", () => {
    expect(findHealth("fever")[0]).toMatchObject({ to: "/symptoms/fever", kind: "Symptom" }); expect(findHealth("warf")[0]).toMatchObject({ to: "/medicines/warfarin" }); expect(findHealth("x")).toEqual([]);
    expect(findHealth("story number", [story(3, "Health questions") as never])).toHaveLength(1);
  });
  it("sends a danger sign straight to hospital, and a clear answer home", () => {
    show(<Symptoms />, { pathname: "/symptoms", state: { ids: ["fever", "neck"] } }); expect(document.body.textContent).toMatch(/Go to hospital now|emergency/i); expect(document.body.textContent).toContain("Meningitis");
    cleanup(); show(<Symptoms />, { pathname: "/symptoms", state: { ids: ["runny", "sneeze"] } }); expect(document.body.textContent).toMatch(/cold/i);
  });
  it("explains a symptom and a condition with question headings, and points to the study notes", () => {
    show(<SymptomPage />, "/symptoms/fever", "/symptoms/:slug"); expect(screen.getAllByRole("heading", { level: 2 }).filter((h) => h.textContent!.endsWith("?")).length).toBeGreaterThan(4);
    cleanup(); show(<ConditionPage />, "/conditions/lupus", "/conditions/:slug"); expect(document.querySelector('a[href*="/topic/"]')).toBeTruthy();
  });
  it("gives every health course its page, with an empty shelf that asks for papers", async () => {
    show(<CoursePapers />, "/course/nursing", "/course/:course"); await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Nursing"); expect(document.querySelector('a[href="/contribute?course=nursing"]')).toBeTruthy();
  });
  it("asks one mood question at a time and offers help at once", () => {
    show(<Wellbeing />); fireEvent.click(screen.getAllByRole("button")[0]);
    for (let i = 0; i < 9; i++) fireEvent.click(screen.getByText("Nearly every day"));
    expect(document.body.textContent).toContain("of 27"); expect(screen.getByRole("alert").textContent).toContain("Samaritans");
  });
  it("opens one calculator and gives the answer", () => {
    show(<HealthCalculators />, "/health-calculators#pressure"); const [a, b] = screen.getAllByRole("spinbutton");
    fireEvent.change(a, { target: { value: "185" } }); fireEvent.change(b, { target: { value: "100" } }); expect(document.body.textContent).toContain("Dangerously high");
  });
  it("puts a result at the right place on its bar", () => {
    expect(placeOnBar(5, [4, 6])).toBe(50); expect(placeOnBar(2, [4, 6])).toBeLessThan(30); expect(placeOnBar(12, [4, 6])).toBeGreaterThan(70); expect(placeOnBar(3, [0, 5])).toBeGreaterThan(30); expect(placeOnBar(100, [60, 999])).toBeLessThanOrEqual(70); expect(placeOnBar(200, [60, 999])).toBe(70);
    show(<LabResults />, "/lab-results?test=hb"); fireEvent.change(screen.getByLabelText("Your number"), { target: { value: "6" } }); expect(document.body.textContent).toContain("See a doctor today");
  });
  it("uses the WHO vaccine schedule, and the national one in Kenya", () => {
    show(<Vaccines />); expect(document.body.textContent).toContain("The schedule WHO recommends"); fireEvent.change(screen.getByLabelText("Country"), { target: { value: "KE" } });
    expect(document.body.textContent).toContain("Kenya's national schedule"); fireEvent.change(screen.getByLabelText("Date of birth"), { target: { value: new Date().toLocaleDateString("en-CA") } }); expect(document.body.textContent).toContain("Next visit");
  });
  it("shows a medicine with what it must not be taken with", async () => {
    show(<MedicinePage />, "/medicines/warfarin", "/medicines/:slug"); await act(async () => { await Promise.resolve(); });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/warfarin/i); expect(document.body.textContent).toContain("What should not be taken with warfarin?");
  });
  it("has a header and a footer that lead to every tool and back to the study site", () => {
    show(<><HealthHeader /><HealthFooter /></>); for (const p of ["/symptoms", "/conditions", "/news", "/questions", "/medicines", "/first-aid", "/outbreaks", "/get-help", "/courses", "/maswali"]) expect(document.querySelector(`a[href="${p}"]`), p).toBeTruthy();
    expect(document.querySelector('a[href="https://www.ompathstudy.com/"]')).toBeTruthy(); cleanup(); show(<><CoursesHeader /><CoursesFooter /></>, "/it/papers"); expect(document.querySelector('[aria-current="page"]')!.textContent).toBe("IT");
  });
});

describe("the news on the home page", () => {
  it("shows six stories with six different pictures and moves on by itself", () => {
    vi.useFakeTimers(); show(<HomeNews />); const now = () => document.querySelector('[aria-roledescription="slide"][aria-hidden="false"]')!.textContent;
    const pictures = () => [...document.querySelectorAll("img")].map((i) => i.getAttribute("src"));
    // six slides, but only the one on show and the next have fetched their picture
    expect(document.querySelectorAll('[aria-roledescription="slide"]')).toHaveLength(6); expect(pictures()).toHaveLength(2);
    expect(now()).toContain("Story number 1"); act(() => { vi.advanceTimersByTime(7100); }); expect(now()).toContain("Story number 3");
    fireEvent.click(screen.getByLabelText("Next story")); expect(now()).toContain("Story number 4"); act(() => { vi.advanceTimersByTime(20000); }); expect(now()).toContain("Story number 4");
    for (let i = 0; i < 6; i++) fireEvent.click(screen.getByLabelText("Next story"));
    expect(pictures()).toHaveLength(6); expect(new Set(pictures()).size).toBe(6);
  });
});
