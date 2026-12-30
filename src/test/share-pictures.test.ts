import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { SUBJECT_PICS, registerUrl, screenFor, subjectPicture, wantsSubject } from "@/lib/sharePictures.js";
import { REPORT_TOPICS, reportHeadline } from "@/lib/reportTopics.js";
import { tidyCaption } from "@/components/OwnFigure";

describe("real pictures on share cards", () => {
  it("has a screen in the site for every kind of page", () => {
    const kinds = ["Anki", "MCQs", "Flashcards", "Exam", "Exams", "Past papers", "Full Examination Paper", "Upload", "Written questions", "Clinical", "Pharmacology", "Books", "Games", "Friend Zone", "Research", "App", "Health news", "Health questions", "Student stories", "Timetable", "Course outline", "Topic", "Notes", "Revision", "Home", "Ompath Study", ""];
    for (const kind of kinds) expect(fs.existsSync(`public${screenFor(kind).file}`), kind).toBe(true);
    expect(screenFor("Anki")).toEqual({ file: "/share/anki.jpg", frame: "laptop" });
    expect(screenFor("Past papers").file).toBe("/share/papers.jpg");
    expect(screenFor("Flashcards").file).toBe("/share/flashcards.jpg");
    expect(screenFor("Ompath Study", "Privacy").file).toBe("/share/home.jpg");
  });
  it("has every subject photo", () => {
    for (const [, name] of SUBJECT_PICS) expect(fs.existsSync(`public/unit-img/${name}.jpg`), name as string).toBe(true);
    expect(subjectPicture("Year 4 Surgery")).toBe("surgery");
    expect(subjectPicture("digital skills")).toBe("");
    expect(wantsSubject("Past papers")).toBe(false);
  });
  it("reads the picture register", () => {
    expect(registerUrl("C:8/8b/Heart_Model.png")).toBe("https://upload.wikimedia.org/wikipedia/commons/thumb/8/8b/Heart_Model.png/500px-Heart_Model.png");
    expect(registerUrl("C:1/1b/A.svg")).toMatch(/500px-A\.svg\.png$/);
    expect(registerUrl("")).toBe("");
  });
});

describe("topics laid out like news", () => {
  it("names only the parts the page has", () => {
    expect(reportHeadline("Malaria", ["Causes, most likely first", "How it presents", "Management", "Follow-up and prevention"])).toBe("Malaria: causes, symptoms, treatment and prevention");
    expect(reportHeadline("Malaria", ["Definition"])).toBe("Malaria");
    expect(REPORT_TOPICS.has("measles")).toBe(true);
    expect(REPORT_TOPICS.has("heart")).toBe(false);
  });
  it("tidies archive captions", () => {
    expect(tidyCaption("Title: X Description: Life Cycle of the Malaria Parasite See also http://a.b/c.aspx.")).toBe("Life Cycle of the Malaria Parasite");
    expect(tidyCaption("Heart model")).toBe("Heart model");
  });
});
