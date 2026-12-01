import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { getSetting, saveSetting } from "@/lib/store";
import { supabase } from "@/integrations/supabase/client";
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
    const existing = await getSetting(settingKey);
    if (existing) {
      const report = JSON.parse(existing);
      if (report?.version === PAGE_TEMPLATE_AUDIT_VERSION) return;
    }
    const lockKey = `ompath:template-ai-lock:${template.id}:${PAGE_TEMPLATE_AUDIT_VERSION}`;
    const lockedAt = Number(localStorage.getItem(lockKey) || 0);
    if (Date.now() - lockedAt < 6 * 60 * 60 * 1000) return;
    localStorage.setItem(lockKey, String(Date.now()));

    const [legacyKey, keyPoolRaw] = await Promise.all([
      getSetting("gemini_api_key"),
      getSetting("gemini_api_keys"),
    ]);
    let keyPool: string[] = [];
    try {
      const parsed = JSON.parse(keyPoolRaw || "[]");
      if (Array.isArray(parsed)) keyPool = parsed.filter((key) => typeof key === "string" && key.trim());
    } catch { /* no key pool configured */ }
    if (!legacyKey && keyPool.length === 0) return;

    const { data, error } = await supabase.functions.invoke("generate-content", {
      body: {
        type: "page-template-review",
        notes: JSON.stringify({
          template: { id: template.id, label: template.label, routePattern: template.pattern, version: PAGE_TEMPLATE_AUDIT_VERSION },
          audit,
          instruction: "Review this reusable page template only. Do not review or infer the quality of the individual article, note, paper, or MCQ set currently displayed.",
        }),
        geminiKey: legacyKey,
        geminiKeys: keyPool,
      },
    });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    await saveSetting(settingKey, JSON.stringify({
      version: PAGE_TEMPLATE_AUDIT_VERSION,
      reviewedAt: new Date().toISOString(),
      template: template.label,
      ...data,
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
