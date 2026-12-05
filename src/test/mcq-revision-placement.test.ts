import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("article MCQ revision placement", () => {
  it("does not render the revision action inside an individual answer option", () => {
    const option = fs.readFileSync("src/components/ArticleMcqOption.tsx", "utf8");
    expect(option).not.toContain("TopicRevisionAction");
    expect(option).not.toContain("lastOptionLabel");
  });

  it("renders topic revision after the MCQ answer/explanation block", () => {
    const post = fs.readFileSync("src/pages/BlogPost.tsx", "utf8");
    const start = post.indexOf("function McqAnswerBlock(");
    const end = post.indexOf("\nfunction ", start + 10);
    const block = post.slice(start, end > start ? end : undefined);
    expect(block).toContain("<TopicRevisionAction");
    expect(block).toContain("question={questionText}");
    expect(block).toContain("correctAnswer={locked ? undefined : answerLine}");
  });

  it("passes the active question context to each MCQ answer block", () => {
    const post = fs.readFileSync("src/pages/BlogPost.tsx", "utf8");
    expect(post).toContain("questionText={currentQuestionText} category={category} topic={currentTopic}");
  });
});
