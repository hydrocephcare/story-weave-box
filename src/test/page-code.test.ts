import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { PAGE_CODE, filesFor } from "../../scripts/vite/pageCode.mjs";

describe("page code asked for at once", () => {
  it("names pages that exist and that the app loads", () => {
    const app = fs.readFileSync("src/App.tsx", "utf8");
    for (const [, modules] of PAGE_CODE as [string, string[]][]) for (const m of modules) {
      expect(fs.existsSync(m), m).toBe(true);
      expect(app, m).toContain(`import("./pages/${m.split("/").pop()!.replace(".tsx", "")}")`);
    }
  });
  it("lists a page's files without those the main script already brings", () => {
    const chunk = (fileName: string, imports: string[], extra = {}) => ({ type: "chunk", fileName, imports, ...extra });
    const bundle = {
      "main.js": chunk("main.js", ["react.js"], { isEntry: true }), "react.js": chunk("react.js", []),
      "news.js": chunk("news.js", ["react.js", "card.js"], { facadeModuleId: "C:\\site\\src\\pages\\News.tsx" }), "card.js": chunk("card.js", ["news.js"]),
    };
    expect(filesFor(bundle, ["src/pages/News.tsx"])).toEqual(["news.js", "card.js"]);
    expect(filesFor(bundle, ["src/pages/Gone.tsx"])).toEqual([]);
  });
});
