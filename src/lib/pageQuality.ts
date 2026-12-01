export const PAGE_TEMPLATE_AUDIT_VERSION = "2026-12-01.1";

export interface PageTemplate {
  id: string;
  label: string;
  pattern: string;
}

export const PAGE_TEMPLATES: PageTemplate[] = [
  { id: "home", label: "Homepage", pattern: "/" },
  { id: "article", label: "Blog article", pattern: "/blog/:slug" },
  { id: "notes", label: "Study note", pattern: "/notes/:slug" },
  { id: "mcq", label: "MCQ practice bank", pattern: "/mcqs/:slug" },
  { id: "essay", label: "Essay / SAQ / LAQ study page", pattern: "/essays/:slug" },
  { id: "full-paper", label: "Full examination paper", pattern: "/papers/:slug" },
  { id: "flashcards", label: "Flashcard study page", pattern: "/flashcards/:slug" },
  { id: "exam", label: "Timed examination", pattern: "/exams/:slug" },
  { id: "topic", label: "Topic page", pattern: "/topic/:slug" },
  { id: "paper-index", label: "Past papers index", pattern: "/papers" },
];

export function getPageTemplate(pathname: string): PageTemplate | null {
  const path = pathname.replace(/\\/+$/, "") || "/";
  if (path === "/") return PAGE_TEMPLATES[0];
  if (path === "/papers") return PAGE_TEMPLATES.find((x) => x.id === "paper-index")!;
  const rules: Array<[RegExp, string]> = [
    [/^\\/blog\\/[^/]+$/, "article"],
    [/^\\/notes\\/[^/]+$/, "notes"],
    [/^\\/mcqs\\/[^/]+$/, "mcq"],
    [/^\\/essays\\/[^/]+$/, "essay"],
    [/^\\/papers\\/[^/]+$/, "full-paper"],
    [/^\\/flashcards\\/[^/]+$/, "flashcards"],
    [/^\\/exams\\/[^/]+(?:\\/start)?$/, "exam"],
    [/^\\/topic\\/[^/]+$/, "topic"],
  ];
  const match = rules.find(([pattern]) => pattern.test(path));
  return match ? PAGE_TEMPLATES.find((x) => x.id === match[1]) || null : null;
}

export interface PageTemplateAudit {
  templateId: string;
  templateLabel: string;
  version: string;
  checkedAt: string;
  viewport: { width: number; height: number; mode: "mobile" | "desktop" };
  headings: Array<{ level: number; text: string }>;
  headingSkips: string[];
  h1Count: number;
  imageCount: number;
  imagesMissingAlt: number;
  brokenImages: number;
  unlabeledLinks: number;
  unlabeledButtons: number;
  duplicateIds: number;
  horizontalOverflow: boolean;
  responsiveClassCount: number;
  questionNumbers: { count: number; duplicates: number[]; gaps: number[] };
}

export function collectPageTemplateAudit(template: PageTemplate): PageTemplateAudit {
  const root = document.querySelector("main") || document.body;
  const headingNodes = [...root.querySelectorAll("h1,h2,h3,h4,h5,h6")];
  const headings = headingNodes.slice(0, 40).map((node) => ({
    level: Number(node.tagName.slice(1)),
    text: (node.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 100),
  }));
  const headingSkips: string[] = [];
  for (let i = 1; i < headings.length; i++) {
    if (headings[i].level > headings[i - 1].level + 1) {
      headingSkips.push(`H${headings[i - 1].level} to H${headings[i].level}`);
    }
  }
  const images = [...root.querySelectorAll("img")];
  const links = [...root.querySelectorAll("a")];
  const buttons = [...root.querySelectorAll("button")];
  const idCounts = new Map<string, number>();
  root.querySelectorAll("[id]").forEach((node) => {
    const id = node.id;
    idCounts.set(id, (idCounts.get(id) || 0) + 1);
  });
  const text = (root.textContent || "").slice(0, 30000);
  const numbers = [...text.matchAll(/\\b(?:Question|Q)\\s*#?\\s*(\\d{1,3})\\b/gi)].map((m) => Number(m[1]));
  const duplicates = numbers.filter((n, i) => numbers.indexOf(n) !== i);
  const unique = [...new Set(numbers)];
  const gaps: number[] = [];
  if (unique.length >= 3) {
    for (let i = 1; i < unique.length; i++) {
      if (unique[i] > unique[i - 1] + 1) gaps.push(...Array.from({ length: Math.min(10, unique[i] - unique[i - 1] - 1) }, (_, j) => unique[i - 1] + j + 1));
    }
  }
  const viewportWidth = window.innerWidth;
  const responsiveClassCount = [...root.querySelectorAll("[class]")].reduce((count, node) => {
    const classes = typeof node.className === "string" ? node.className : "";
    return count + (/(?:^|\\s)(?:sm|md|lg|xl|2xl):/.test(classes) ? 1 : 0);
  }, 0);
  return {
    templateId: template.id,
    templateLabel: template.label,
    version: PAGE_TEMPLATE_AUDIT_VERSION,
    checkedAt: new Date().toISOString(),
    viewport: { width: viewportWidth, height: window.innerHeight, mode: viewportWidth < 768 ? "mobile" : "desktop" },
    headings,
    headingSkips: [...new Set(headingSkips)],
    h1Count: root.querySelectorAll("h1").length,
    imageCount: images.length,
    imagesMissingAlt: images.filter((img) => !img.hasAttribute("alt")).length,
    brokenImages: images.filter((img) => img.complete && img.naturalWidth === 0 && Boolean(img.src)).length,
    unlabeledLinks: links.filter((a) => !((a.textContent || "").trim() || a.getAttribute("aria-label") || a.title)).length,
    unlabeledButtons: buttons.filter((b) => !((b.textContent || "").trim() || b.getAttribute("aria-label") || b.title)).length,
    duplicateIds: [...idCounts.values()].filter((n) => n > 1).length,
    horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 3,
    responsiveClassCount,
    questionNumbers: { count: numbers.length, duplicates: [...new Set(duplicates)], gaps: [...new Set(gaps)] },
  };
}

export function templateAuditStorageKey(template: PageTemplate) {
  return `ompath:template-audit:${template.id}:${PAGE_TEMPLATE_AUDIT_VERSION}`;
}

export function templateReportSettingKey(template: PageTemplate) {
  return `page_template_quality_${template.id}`;
}
