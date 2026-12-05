import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("note-based essay workflow", () => {
  it("writes to Neon only after the independent review helper returns", () => {
    const maintenance = fs.readFileSync("api/_lib/topicMaintenance.js", "utf8");
    expect(maintenance).toContain('task === "note-essays"');
    expect(maintenance).toContain("Invalid study-note ID.");
    expect(maintenance).toContain("generateReviewedNoteEssays(article, aiEnv, fetch)");
    expect(maintenance).toContain("NOT EXISTS (SELECT 1 FROM public.essays e WHERE e.article_id=a.id");
    expect(maintenance).toContain("'%exam paper%'");
    expect(maintenance).not.toContain("'%exam%'");
    expect(maintenance).toContain("INSERT INTO public.essays");
    expect(maintenance).toContain("reviewed: true");
  });

  it("exposes the essay mode in the maintenance runner and daily workflow", () => {
    const runner = fs.readFileSync("scripts/topics/generate-note-banks.mjs", "utf8");
    const workflow = fs.readFileSync(".github/workflows/topics-daily.yml", "utf8");
    expect(runner).toContain('"note-essays"');
    expect(runner).toContain("NOTE_ESSAY_COUNT");
    expect(workflow).toContain("NOTE_ESSAY_COUNT");
    expect(workflow).toContain("generate-note-banks.mjs essays");
    expect(workflow).toContain("NOTE_ESSAYS");
  });
});
