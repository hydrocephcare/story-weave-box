import { describe, expect, it } from "vitest";
import fs from "node:fs";

const reviewRoute = fs.readFileSync("api/_lib/blogPolish.js", "utf8");
const reviewClient = fs.readFileSync("src/lib/blogPolish.ts", "utf8");
const aiGateway = fs.readFileSync("supabase/functions/ompath-ai/index.ts", "utf8");
const dataClient = fs.readFileSync("src/integrations/supabase/client.ts", "utf8");

describe("article storage boundary", () => {
  it("writes revised article bodies to Neon articles and snapshots only to the private Neon schema", () => {
    expect(reviewRoute).toContain("UPDATE public.articles");
    expect(reviewRoute).toContain("content=$1");
    expect(reviewRoute).toContain("INSERT INTO app_private.article_versions");
    expect(reviewRoute).toContain("getPolishSql");
  });

  it("keeps review metadata free of article bodies", () => {
    expect(reviewRoute).toContain("description=COALESCE($3,description), content=NULL");
    expect(reviewRoute).not.toContain("description=COALESCE($3,description), content=$4");
    expect(reviewClient).not.toContain('select("title,description,content');
    expect(reviewClient).toContain("content: null");
  });

  it("uses Supabase as a stateless AI gateway and Neon for persistent topic data", () => {
    expect(aiGateway).toContain("Stateless technical AI gateway only");
    expect(aiGateway).toContain("NEON_DATA_API_URL");
    expect(aiGateway).toContain("DATA_API_URL+\"/topic_pages");
    expect(aiGateway).not.toContain('supabase.from("articles")');
    expect(aiGateway).not.toContain("storage.from(");
    expect(dataClient).toContain("@neondatabase/neon-js");
    expect(dataClient).toContain("This is not a Supabase database client");
    expect(dataClient).toContain("Never persist article bodies, drafts or article versions in Supabase DB or Storage.");
  });
});
