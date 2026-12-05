import { describe, expect, it } from "vitest";
import { createCrawlerFallbackHtml } from "../../functions/_lib/crawlerFallback";

describe("path-specific crawler fallback HTML", () => {
  const shell = '<!doctype html><html><head><title>OmpathStudy</title><meta name="description" content="Home"><link rel="canonical" href="https://www.ompathstudy.com/"></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>';

  it("keeps an article URL self-canonical with a path-specific title and description", () => {
    const html = createCrawlerFallbackHtml(shell, "/blog/bronchial-asthma-internal-medicine-y4", "https://www.ompathstudy.com/blog/bronchial-asthma-internal-medicine-y4?ref=home");
    expect(html).toContain("<title>Bronchial Asthma Internal Medicine Y4 | OmpathStudy</title>");
    expect(html).toContain('rel="canonical" href="https://www.ompathstudy.com/blog/bronchial-asthma-internal-medicine-y4"');
    expect(html).not.toContain('rel="canonical" href="https://www.ompathstudy.com/"');
    expect(html).toContain("medical study note on OmpathStudy");
  });

  it("provides useful no-JavaScript body content while preserving the SPA root", () => {
    const html = createCrawlerFallbackHtml(shell, "/mcqs/principles-of-surgery", "https://www.ompathstudy.com/mcqs/principles-of-surgery");
    expect(html).toContain('<div id="root"><main id="ompath-crawler-fallback">');
    expect(html).toContain("<h1>Principles Of Surgery</h1>");
    expect(html).toContain("assessment papers, MCQ practice and flashcards");
    expect(html).toContain('<script type="module" src="/src/main.tsx"></script>');
  });

  it("escapes URL-derived title text before inserting it into HTML", () => {
    const html = createCrawlerFallbackHtml(shell, "/blog/%3Cscript%3Ealert%281%29%3C%2Fscript%3E", "https://www.ompathstudy.com/");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
