import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migration = fs.readFileSync(
  path.join(root, "neon/migrations/20261129235500_grant_topic_pages_authenticated_select.sql"),
  "utf8",
);

describe("published topic read grant migration", () => {
  it("restores only the authenticated SELECT table grant", () => {
    expect(migration).toContain("GRANT SELECT ON TABLE public.topic_pages TO authenticated");
    expect(migration).not.toMatch(/GRANT\s+(?:INSERT|UPDATE|DELETE|ALL)\b/i);
    expect(migration).not.toMatch(/DISABLE ROW LEVEL SECURITY/i);
  });
});
