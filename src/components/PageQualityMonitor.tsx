import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import {
  collectPageTemplateAudit,
  getPageTemplate,
  templateAuditStorageKey,
  templateReportSettingKey,
  type PageTemplate,
  type PageTemplateAudit,
  PAGE_TEMPLATE_AUDIT_VERSION,
} from "@/lib/pageQuality";

async function reviewTemplateOnce(template: PageTemplate, audit: PageTemplateAudit) {
  const settingKey = templateReportSettingKey(template);
  try {
    const { getSetting, saveSetting } = await import("@/lib/store");
    const existing = await getSetting(settingKey);
    if (existing) {
      const report = JSON.parse(existing);
      if (report?.version === PAGE_TEMPLATE_AUDIT_VERSION) return;
    }
    const lockKey = `ompath:template-ai-lock:${template.id}:${PAGE_TEMPLATE_AUDIT_VERSION}`;
    const lockedAt = Number(localStorage.getItem(lockKey) || 0);
    if (Date.now() - lockedAt < 6 * 60 * 60 * 1000) return;
    localStorage.setItem(lockKey, String(Date.now()));

    const prompt = `You are OmpathStudy's reusable page-template quality reviewer. Review ONLY the shared template structure, responsive behaviour and accessibility evidence below. Do not assess any individual article, MCQ set, essay, note or examination content.
Return ONLY valid JSON:
{"status":"healthy"|"needs_attention","summary":"...","findings":[{"severity":"critical"|"warning"|"suggestion","area":"numbering"|"layout"|"responsive"|"accessibility"|"semantics"|"performance","issue":"...","recommendation":"..."}]}
Rules:
- Use only supplied evidence; never invent a defect.
- Focus on reusable structure, visual layout, heading hierarchy, image accessibility, control labels, duplicate IDs, horizontal overflow and responsive implementation.
- Do not recommend AI or large scripts on every page view.
- Maximum 5 concise findings. Do not infer clinical or editorial errors from template data.
- If evidence is insufficient, say so rather than guessing.

TEMPLATE: ${template.label} (${template.pattern})
AUDIT VERSION: ${PAGE_TEMPLATE_AUDIT_VERSION}
STRUCTURAL EVIDENCE:
${JSON.stringify({
      viewport: audit.viewport,
      headingLevels: audit.headings.map((heading) => heading.level),
      headingSkips: audit.headingSkips,
      h1Count: audit.h1Count,
      imageCount: audit.imageCount,
      imagesMissingAlt: audit.imagesMissingAlt,
      brokenImages: audit.brokenImages,
      unlabeledLinks: audit.unlabeledLinks,
      unlabeledButtons: audit.unlabeledButtons,
      duplicateIds: audit.duplicateIds,
      horizontalOverflow: audit.horizontalOverflow,
      responsiveClassCount: audit.responsiveClassCount,
      questionNumbering: { count: audit.questionNumbers.count, duplicateNumbers: audit.questionNumbers.duplicates, missingNumbers: audit.questionNumbers.gaps },
    })}`;
    const { reviewPageTemplate } = await import("@/lib/ompathAi");
    const raw = await reviewPageTemplate(prompt);
    const jsonStart = raw.indexOf("{");
    const jsonEnd = raw.lastIndexOf("}");
    if (jsonStart < 0 || jsonEnd <= jsonStart) throw new Error("Page-template review returned invalid JSON");
    const data = JSON.parse(raw.slice(jsonStart, jsonEnd + 1));
    if (!Array.isArray(data.findings)) throw new Error("Page-template review did not include findings");
    const report = {
      status: data.status === "healthy" ? "healthy" : "needs_attention",
      summary: String(data.summary || "Template review completed").slice(0, 500),
      findings: data.findings.slice(0, 5).map((finding: any) => ({
        severity: ["critical", "warning", "suggestion"].includes(finding?.severity) ? finding.severity : "suggestion",
        area: String(finding?.area || "layout").slice(0, 40),
        issue: String(finding?.issue || "").slice(0, 300),
        recommendation: String(finding?.recommendation || "").slice(0, 400),
      })),
    };
    await saveSetting(settingKey, JSON.stringify({
      version: PAGE_TEMPLATE_AUDIT_VERSION,
      reviewedAt: new Date().toISOString(),
      template: template.label,
      ...report,
      evidence: audit,
    }));
    window.dispatchEvent(new CustomEvent("ompath:template-quality-updated", { detail: { templateId: template.id } }));
  } catch (error) {
    console.warn("[ompath] template review deferred:", error instanceof Error ? error.message : String(error));
  }
}

/**
 * A tiny, idle-time template monitor. The DOM audit is cached per template version
 * and never blocks rendering. Only an authenticated admin can trigger the one-time
 * AI review; its report is stored centrally in app_settings for every visitor.
 */
export default function PageQualityMonitor() {
  const { pathname } = useLocation();
  const { isAdmin, loading } = useAuth();

  useEffect(() => {
    const template = getPageTemplate(pathname);
    if (!template) return;
    let cancelled = false;
    let idleId: number | undefined;
    let timerId: number | undefined;
    const run = () => {
      if (cancelled) return;
      let audit: PageTemplateAudit | null = null;
      const key = templateAuditStorageKey(template);
      try {
        const cached = localStorage.getItem(key);
        if (cached) audit = JSON.parse(cached) as PageTemplateAudit;
      } catch { /* storage may be unavailable */ }
      if (!audit) {
        try {
          audit = collectPageTemplateAudit(template);
          localStorage.setItem(key, JSON.stringify(audit));
          window.dispatchEvent(new CustomEvent("ompath:template-quality-local", { detail: audit }));
        } catch (error) {
          console.warn("[ompath] local template audit skipped:", error);
        }
      }
      if (!loading && isAdmin && audit) void reviewTemplateOnce(template, audit);
    };
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (idleWindow.requestIdleCallback) idleId = idleWindow.requestIdleCallback(run, { timeout: 8000 });
    else timerId = window.setTimeout(run, 1800);
    return () => {
      cancelled = true;
      if (idleId !== undefined) idleWindow.cancelIdleCallback?.(idleId);
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [pathname, isAdmin, loading]);

  return null;
}
