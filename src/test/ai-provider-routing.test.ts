import { describe, expect, it } from "vitest";
import fs from "node:fs";

const maintenance = fs.readFileSync("api/_lib/topicMaintenance.js", "utf8");
const exams = fs.readFileSync("api/_lib/generateExam.js", "utf8");

describe("medical content provider separation", () => {
  it("uses Groq for topic-maintenance drafts and reserves Gemini for independent checks", () => {
    expect(maintenance).toContain("askGroqModel");
    expect(maintenance).not.toContain("askModel(");
    expect(maintenance).toContain("checkContent(");
  });

  it("uses Groq for weekly exam drafts and retains Gemini as the independent examiner", () => {
    expect(exams).toContain("askGroqModel");
    expect(exams).not.toContain("askModel(");
    expect(exams).toContain("askGeminiModel");
    expect(exams).toContain("reviewEssayPaper");
  });
});
