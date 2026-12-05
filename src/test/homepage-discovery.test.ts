import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("homepage study-tool discovery", () => {
  it("surfaces secondary learning tools and recent content from the homepage", () => {
    const home = fs.readFileSync("src/pages/Index.tsx", "utf8");
    for (const path of ["/games", "/contests", "/new-notes", "/recent", "/stories"]) {
      expect(home).toContain(`to: "${path}"`);
    }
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
