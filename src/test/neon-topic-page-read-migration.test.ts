import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migration = fs.readFileSync(
  path.join(root, "neon/migrations/20261129235500_grant_topic_pages_authenticated_select.sql"),
  "utf8",
);


const deepMigration = fs.readFileSync(
  path.join(root, "neon/migrations/20261129235000_harden_save_topic_deep.sql"),
  "utf8",
);

describe("deep-note persistence security migration", () => {
  it("requires independently reviewed content and limits execution to the trusted service role", () => {
    expect(deepMigration).toContain("reviewStatus");
    expect(deepMigration).toContain("reviewModel");
    expect(deepMigration).toContain("reviewedAt");
    expect(deepMigration).toContain("GRANT EXECUTE ON FUNCTION public.save_topic_deep");
    expect(deepMigration).toContain("TO service_role");
    expect(deepMigration).toContain("FROM PUBLIC, anonymous, authenticated");
    expect(deepMigration).toContain("www[.]");
    expect(deepMigration).toContain("$function$;");
  });
});


const readinessMigration = fs.readFileSync(
  path.join(root, "neon/migrations/20261130002000_match_existing_deep_readiness.sql"),
  "utf8",
);


const freshnessMigration = fs.readFileSync(
  path.join(root, "neon/migrations/20261130003000_match_existing_deep_freshness.sql"),
  "utf8",
);

describe("deep-note freshness migration", () => {
  it("allows stale reviewed notes to be regenerated instead of treating them as current", () => {
    expect(freshnessMigration).toContain("AT TIME ZONE 'UTC'");
    expect(freshnessMigration).toContain("existing.content->'deep'->>'checked'");
    expect(freshnessMigration).toContain("ELSE false END");
    expect(freshnessMigration).toContain("length((existing.content->'deep')::text) <= 90000");
    expect(freshnessMigration).toContain("www[.]");
  });
});

describe("deep-note RPC readiness parity migration", () => {
  it("requires all generated sections and rejects partial notes as already complete", () => {
    expect(readinessMigration).toContain("^[0-9]{4}-[0-9]{2}-[0-9]{2}$");
    expect(readinessMigration).toContain("NOT BETWEEN 12 AND 20");
    expect(readinessMigration).toContain("NOT BETWEEN 12 AND 14");
    expect(readinessMigration).toContain("existing.content->'deep'->'mistakes'");
    expect(readinessMigration).toContain("TO service_role");
  });
});

describe("published topic read grant migration", () => {
  it("restores only the authenticated SELECT table grant", () => {
    expect(migration).toContain("GRANT SELECT ON TABLE public.topic_pages TO authenticated");
    expect(migration).not.toMatch(/GRANT\s+(?:INSERT|UPDATE|DELETE|ALL)\b/i);
    expect(migration).not.toMatch(/DISABLE ROW LEVEL SECURITY/i);
  });
});
