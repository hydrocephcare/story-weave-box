import { describe, expect, it } from "vitest";
import handler from "../../api/og-meta";
import { ANKI_FAQ } from "@/lib/ankiFaq";

const page = async (path: string) => {
  const response = await handler(new Request(`https://www.ompathstudy.com/api/og-meta?path=${encodeURIComponent(path)}`, {
    headers: { "user-agent": "Googlebot/2.1", host: "www.ompathstudy.com" },
  }));
  return { status: response.status, html: await response.text() };
};

describe("crawler pages for the Anki app", () => {
  it.each([
    ["/anki-card-maker", "Anki Card Maker: turn lectures into Anki flashcards"],
    ["/anki-for-medical-students", "Anki for medical students: how to make flashcards from lectures fast"],
    ["/anki-card-maker/blog", "I got tired of making Anki cards by hand, so I built a tool that does it"],
    ["/exam-revision", "Exam revision by CAT: past papers, MCQs and essays in one place"],
    ["/contribute", "Add a past paper: share exam papers, unlock premium free"],
  ])("gives %s its own title and canonical", async (path, title) => {
    const { status, html } = await page(path);
    expect(status).toBe(200);
    expect(html).toContain(`<title>${title}</title>`);
    expect(html).toContain(`<link rel="canonical" href="https://www.ompathstudy.com${path}" />`);
    expect(html).not.toContain("noindex");
    const schema = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(() => JSON.parse(schema![1])).not.toThrow();
  });

  it("sends the app details and questions", async () => {
    const { html } = await page("/anki-card-maker");
    expect(html).toContain("SoftwareApplication");
    expect(html).toContain(ANKI_FAQ[0].q);
  });
});
