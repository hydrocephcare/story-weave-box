import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("full topic-page search navigation", () => {
  it("marks explicit full-page links as exempt from the quick-read panel", () => {
    const search = fs.readFileSync("src/pages/GlobalSearch.tsx", "utf8");
    const peek = fs.readFileSync("src/components/TopicPeek.tsx", "utf8");

    expect(search).toContain("function VisualTopicSearchResult");
    expect(search).toContain("<Link data-no-peek to={topicPath(item.s)}");
    expect(search).toContain('import { useWebMedia } from "@/lib/webMedia";');
    expect(search).toContain("to={topicPath(targetTopic.s)}");
    expect(search).toContain("matchTopicIndex(deferredQuery, topicIndex, 3)");
    expect(search).toContain("matchTopicIndex(candidate, topicIndex, 3)");
    expect(search).not.toContain("slugFromName(parsed.topic)");
    expect(search).toContain("matchedTopic={topicHits[0] ?? null}");
    expect(search).toContain("findExactTopicMatch(intent.topic, topicIndex)");
    expect(search).toContain("const targetTopic = exactQueryTopic ?? (!intent.notMedical ? matchedTopic ?? aiValidatedTopic : null)");
    expect(search).not.toContain('Read about “{q.trim().slice(0, 50)}”');
    expect(search).toContain('data-no-peek={h.href.startsWith("/topic/") ? "" : undefined}');
    expect(peek).toContain('a.closest("nav, header, footer, [data-no-peek]")');
    const aiHost = fs.readFileSync("src/components/ai/OmpathAIHost.tsx", "utf8");
    expect(aiHost).toContain("Find the matching topic page");
    expect(aiHost).not.toContain("navigate(`/topic/${slug}`)");
  });
});
