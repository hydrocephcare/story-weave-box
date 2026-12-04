import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

describe("OmpathStudy publishing automation coverage", () => {
  it("runs weekly exams for all six academic years", () => {
    const workflow = read(".github/workflows/weekly-exams.yml");
    expect(workflow).toContain('cron: "0 5 * * 1"');
    expect(workflow).toContain("YEARS=(1 2 3 4 5 6)");
    expect(workflow).toContain("[1-6]");
    expect(workflow).not.toContain("071ae441-f79f-4205-b44f-ec618c9d0fc0");
  });

  it("allows weekly exam generation to resolve Years 5 and 6 from reviewed article and MCQ sources", () => {
    const generator = read("api/_lib/generateExam.js");
    expect(generator).toContain("year <= 6");
    expect(generator).toContain("group.articles.length >= 1 && group.banks.length >= 1");
    const workflow = read(".github/workflows/weekly-exams.yml");
    expect(workflow).toContain("eligible_count");
    expect(workflow).toContain("unit_count");
    expect(workflow).toContain("covered_count");
    expect(generator).toContain("already_covered: alreadyCovered");
  });

  it("generates up to 20 year-adapted study guides across all six academic years", () => {
    const workflow = read(".github/workflows/topics-daily.yml");
    const maintenance = read("api/_lib/topicMaintenance.js");
    const generator = read("scripts/topics/generate-year-unit-notes.mjs");
    expect(workflow).toContain("scripts/topics/generate-year-unit-notes.mjs");
    expect(workflow).toContain("default: \"20\"");
    expect(workflow).toContain("YEAR_UNITS: \${{ inputs.year_units || '20' }}");
    expect(workflow).toContain("timeout-minutes: 120");
    expect(generator).toContain("Math.min(20");
    expect(maintenance).toContain('task === "year-unit-note"');
    expect(maintenance).toContain("ay.year_number BETWEEN 1 AND 6");
    expect(maintenance).toContain("FOUNDATIONAL YEARS");
    expect(maintenance).toContain("TRANSITIONAL YEAR");
    expect(maintenance).toContain("CORE CLINICAL YEAR");
    expect(maintenance).toContain("ADVANCED CLINICAL YEARS");
    expect(maintenance).toContain('task === "year-coverage"');
    expect(workflow).toContain("scripts/topics/check-year-coverage.mjs");
  });

  it("sources daily games from the unit catalogue and rotates through Years 1–6", () => {
    const maintenance = read("api/_lib/topicMaintenance.js");
    const daily = read("scripts/zone/daily.mjs");
    expect(maintenance).toContain("FROM public.units u JOIN public.academic_years ay");
    expect(daily).toContain('[["quiz", 1], ["quiz", 2], ["case", 3], ["case", 4], ["drug", 5], ["drug", 6]]');
  });

  it("waits for Cloudflare production before running all publishing workflows once", () => {
    const release = read(".github/workflows/one-time-content-pipeline.yml");
    expect(release).toContain('Cloudflare Pages: ompathstudy-main');
    expect(release).toContain('createWorkflowDispatch');
    expect(release).toContain('topics-daily.yml');
    expect(release).toContain('zone-daily.yml');
    expect(release).toContain('weekly-exams.yml');
    expect(release).toContain('blogs-polish.yml');
  });

  it("includes published articles, MCQs, flashcards and weekly exams in the live sitemap", () => {
    const sitemap = read("api/generate-sitemap.ts");
    expect(sitemap).toContain('fetchAllPublished(sql, "mcq_sets"');
    expect(sitemap).toContain('fetchAllPublished(sql, "flashcard_sets"');
    expect(sitemap).toContain('fetchAllPublished(sql, "essays"');
    expect(sitemap).toContain('const years = new Set<number>([1, 2, 3, 4, 5, 6])');
    expect(sitemap).toContain('const examPath = `/exams/${m.slug}`');
    expect(sitemap).toContain('["/games", "0.8", "daily"]');
    expect(read("src/App.tsx")).toContain('path="/games"');
  });

  it("keeps provider credentials out of tracked documentation", () => {
    const readme = read("README.md");
    expect(readme).not.toMatch(/AIza[0-9A-Za-z_-]{30,}/);
  });

  it("routes the scheduled blog queue and restricts manual repair to paid access", () => {
    const dispatcher = read("api/neon-functions.js");
    const queue = read("api/_lib/blogPolishQueue.js");
    const repair = read("api/_lib/blogPolish.js");
    const page = read("src/pages/BlogPost.tsx");
    expect(dispatcher).toContain('if (name === "blog-polish-queue") return blogPolishQueue(req, res);');
    expect(queue).toContain("isTrustedBlogWorkflow");
    expect(repair).toContain("public.access_grants");
    expect(repair).toContain('feature: workflow ? "" : "ai_page_fix"');
    expect(page).toContain("Fix page");
    expect(page).toContain("access.hasPass || isAdmin");
    expect(read("neon/migrations/20261130140000_add_pro_page_fix_entitlement.sql")).toContain("ai_page_fix");
  });
});
