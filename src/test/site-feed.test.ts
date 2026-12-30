import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { FEED, HUB, siteFeed } from "../../functions/_lib/siteFeed.js";

describe("the feed that Google is told about", () => {
  const xml = siteFeed([
    { path: "/topic/asthma", title: "Asthma", summary: "Lungs & airways <b>narrow</b>", at: "2026-12-28T10:00:00Z" },
    { path: "/news/new-clinic", title: "New clinic", summary: "", at: "2026-12-30T10:00:00Z" },
    { path: "/topic/asthma", title: "Asthma again", at: "2026-12-27T10:00:00Z" },
    { path: "/topic/no-date", title: "No date", at: null },
    { path: "/topic/bad path", title: "Bad", at: "2026-12-30T10:00:00Z" },
  ]);
  it("lists new pages newest first, each address once, only with a known date", () => {
    expect([...xml.matchAll(/<entry>.*?<id>([^<]+)/g)].map((m) => m[1])).toEqual(["https://www.ompathstudy.com/news/new-clinic", "https://www.ompathstudy.com/topic/asthma"]);
    expect(xml).toContain("<updated>2026-12-30T10:00:00.000Z</updated>\n<author>");
  });
  it("is valid XML and names the hub and itself", () => {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    expect(doc.querySelector("parsererror")).toBeNull();
    expect(xml).toContain(`rel="hub" href="${HUB}"`);
    expect(xml).toContain(`rel="self" type="application/atom+xml" href="${FEED}"`);
    expect(xml).toContain("Lungs &amp; airways narrow");
  });
  it("is in robots.txt, and Google is told after each news round and every day", () => {
    expect(fs.readFileSync("api/_lib/sitemap-index.js", "utf8")).toContain("Sitemap: https://www.ompathstudy.com/feed.xml");
    for (const f of ["news-desk", "indexnow"]) expect(fs.readFileSync(`.github/workflows/${f}.yml`, "utf8")).toContain("scripts/google-notify.mjs");
  });
});
