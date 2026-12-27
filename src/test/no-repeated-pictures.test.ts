import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { photosOnce } from "@/components/UnitTile";

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));

describe("a picture is never repeated", () => {
  it("no two unit pictures are the same file", () => {
    const seen = new Map<string, string>(), copies: string[] = [];
    for (const f of files("public/unit-img")) {
      const hash = createHash("md5").update(readFileSync(f)).digest("hex");
      if (seen.has(hash)) copies.push(`${f} is a copy of ${seen.get(hash)}`); else seen.set(hash, f);
    }
    expect(copies).toEqual([]);
  });
  it("a page of units uses each picture once, and the rest show an icon", () => {
    const photos = photosOnce(["General Pathology", "Cardiovascular Pathology", "Surgery", "General Surgery"]);
    expect([...photos.keys()]).toEqual(["General Pathology", "Surgery"]);
  });
  it("pages do not name a unit picture directly", () => {
    const direct = files("src/pages").filter((f) => f.endsWith(".tsx") && readFileSync(f, "utf8").includes("/unit-img/"));
    expect(direct).toEqual([]);
  });
});
