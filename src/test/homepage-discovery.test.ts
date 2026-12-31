import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("homepage study-tool discovery", () => {
  it("keeps the home page for study, with the other tools one step away in the menu and the footer", () => {
    const home = fs.readFileSync("src/pages/Index.tsx", "utf8"), rest = fs.readFileSync("src/components/Navbar.tsx", "utf8") + fs.readFileSync("src/components/SiteFooter.tsx", "utf8") + fs.readFileSync("src/components/HomeLatest.tsx", "utf8");
    for (const path of ["/blog", "/mcqs", "/papers", "/exams", "/topics", "/clinical"]) expect(home).toContain(`["${path}"`);
    for (const path of ["/games", "/contests", "/new-notes", "/recent", "/stories"]) expect(rest).toContain(`"${path}"`);
    for (const gone of ["HomeHealth", "HomeQuestions", "ContestPromo", "FriendZoneTeaser"]) expect(home).not.toContain(gone);
    expect(home).toContain("<HomeNews />");
  });

  it("keeps every promoted tool connected to a real application route", () => {
    const app = fs.readFileSync("src/App.tsx", "utf8");
    expect(app).toContain('path="/games"');
    expect(app).toContain('path="/contests"');
    expect(app).toContain('path="/new-notes"');
    expect(app).toContain('path="/recent"');
    expect(app).toContain('path="/stories"');
  });
});
