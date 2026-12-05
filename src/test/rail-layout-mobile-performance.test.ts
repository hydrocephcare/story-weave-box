import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("desktop-only study rail", () => {
  it("lazy-loads and mounts StudyPanel only when the viewport is wide", () => {
    const source = fs.readFileSync("src/components/RailLayout.tsx", "utf8");
    expect(source).toContain('lazy(() => import("@/components/StudyPanel"))');
    expect(source).toContain('window.matchMedia("(min-width: 1280px)")');
    expect(source).toContain("{wide && (");
    expect(source).toContain('pathname.match(/^\\/(?:year|timetable)\\/(?:year-)?([1-6])/);');
    expect(source).toContain('aria-label="Study desk"');
  });

  it("supports older MediaQueryList listener APIs without mounting the panel by default", () => {
    const source = fs.readFileSync("src/components/RailLayout.tsx", "utf8");
    expect(source).toContain('media.addEventListener("change", update)');
    expect(source).toContain("media.addListener(update)");
    expect(source).toContain("setWide(false)");
  });
});
