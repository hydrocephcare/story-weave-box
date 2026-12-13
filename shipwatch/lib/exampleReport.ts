import type { ScanReport } from "@/types/scan";

export const exampleReport: ScanReport = {
  id: "example",
  url: "https://example-site.test",
  finalUrl: "https://example-site.test/",
  createdAt: "2026-12-13T09:00:00.000Z",
  pagesChecked: 3,
  limitations: [
    "This sample is illustrative and is not the result of a live scan.",
    "A basic page check cannot confirm that every user journey works as intended.",
  ],
  findings: [
    {
      id: "example-1",
      severity: "high",
      title: "Example: important page has no clear page title",
      evidence: "Example evidence: <title> is empty on /pricing.",
      whyItMatters: "A useful page title helps visitors and search engines understand what a page is about.",
      nextStep: "Add a unique, descriptive title that explains the page's purpose.",
      fixPrompt: "Review the pricing page and add a concise, unique HTML title that clearly describes the page and brand. Do not change the page layout or pricing content.",
    },
    {
      id: "example-2",
      severity: "medium",
      title: "Example: an image is missing alternative text",
      evidence: "Example evidence: an image element has an empty alt attribute on /.",
      whyItMatters: "Alternative text helps people using screen readers understand meaningful images.",
      nextStep: "Add concise alt text to meaningful images. Keep decorative images marked as decorative.",
      fixPrompt: "Inspect images on the homepage. Add concise, accurate alternative text to meaningful images and use empty alt text for purely decorative images. Do not invent image descriptions.",
    },
    {
      id: "example-3",
      severity: "low",
      title: "Example: page description could be clearer",
      evidence: "Example evidence: the meta description is not present on /about.",
      whyItMatters: "A clear description can help people understand a page before opening it from search results.",
      nextStep: "Write a short description that accurately summarises the page.",
      fixPrompt: "Write and add a unique meta description for the About page. Accurately summarise the existing page content in plain language and avoid keyword stuffing.",
    },
  ],
};
