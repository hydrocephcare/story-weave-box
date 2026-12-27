import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock3, RefreshCw, Sparkles } from "lucide-react";
import { getSetting } from "@/lib/appSettings";
import { PAGE_TEMPLATES, PAGE_TEMPLATE_AUDIT_VERSION, templateReportSettingKey, templateAuditStorageKey, type PageTemplateAudit } from "@/lib/pageQuality";
import { Button } from "@/components/ui/button";

interface Report {
  version: string;
  reviewedAt: string;
  template: string;
  status: string;
  summary: string;
  findings: Array<{ severity: string; area: string; issue: string; recommendation: string }>;
}

export default function PageTemplateQualityAdmin() {
  const [reports, setReports] = useState<Record<string, Report | null>>({});
  const [localAudits, setLocalAudits] = useState<Record<string, PageTemplateAudit | null>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const values = await Promise.all(PAGE_TEMPLATES.map(async (template) => {
      try {
        const raw = await getSetting(templateReportSettingKey(template));
        const parsed = raw ? JSON.parse(raw) as Report : null;
        return [template.id, parsed?.version === PAGE_TEMPLATE_AUDIT_VERSION ? parsed : null] as const;
      } catch { return [template.id, null] as const; }
    }));
    setReports(Object.fromEntries(values));
    const local: Record<string, PageTemplateAudit | null> = {};
    for (const template of PAGE_TEMPLATES) {
      try { const raw = localStorage.getItem(templateAuditStorageKey(template)); local[template.id] = raw ? JSON.parse(raw) as PageTemplateAudit : null; }
      catch { local[template.id] = null; }
    }
    setLocalAudits(local);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const onUpdate = () => { void load(); };
    window.addEventListener("ompath:template-quality-updated", onUpdate);
    return () => window.removeEventListener("ompath:template-quality-updated", onUpdate);
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-border bg-card p-4">
        <div>
          <h2 className="font-serif text-xl font-bold text-foreground">Page-template quality assistant</h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
            Checks reusable page layouts, not individual articles. A lightweight structural scan runs after the page is idle and is cached by template version. The AI review runs once per template version when an administrator first opens that page type; its report is shared across the site.
          </p>
          <p className="mt-2 text-xs text-muted-foreground">Current template audit version: {PAGE_TEMPLATE_AUDIT_VERSION}. No AI request runs for ordinary student visits or for every article.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
      </div>
      {loading ? <div className="py-8 text-center text-sm text-muted-foreground">Loading template reports…</div> : (
        <div className="grid gap-3 md:grid-cols-2">
          {PAGE_TEMPLATES.map((template) => {
            const report = reports[template.id];
            return (
              <section key={template.id} className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div><h3 className="font-semibold text-foreground">{template.label}</h3><p className="mt-1 text-xs text-muted-foreground">{template.pattern}</p></div>
                  {report ? (report.status === "healthy" ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <AlertTriangle className="h-5 w-5 text-amber-600" />) : <Clock3 className="h-5 w-5 text-muted-foreground" />}
                </div>
                {report ? <>
                  <p className="mt-3 text-sm leading-6">{report.summary}</p>
                  <p className="mt-2 text-xs text-muted-foreground">AI review: {new Date(report.reviewedAt).toLocaleString()}</p>
                  {report.findings?.length ? <ul className="mt-3 space-y-3">{report.findings.map((finding, index) => (
                    <li key={index} className="border-t border-border pt-2 text-sm">
                      <p className="font-semibold">{finding.severity.toUpperCase()} · {finding.area}</p>
                      <p className="mt-1 text-muted-foreground">{finding.issue}</p>
                      <p className="mt-1">{finding.recommendation}</p>
                    </li>
                  ))}</ul> : <p className="mt-3 text-sm text-emerald-700 dark:text-emerald-400">No template-level issues identified.</p>}
                </> : <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><Sparkles className="h-4 w-4" />Pending. Open a page using this template while signed in as an administrator to run its one-time review.</p>}
                {localAudits[template.id] && <div className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground"><p className="font-semibold text-foreground">Local background checks ({localAudits[template.id]!.viewport.mode} sample)</p><p className="mt-1">Question numbering: {localAudits[template.id]!.questionNumbers.count} detected · {localAudits[template.id]!.questionNumbers.duplicates.length} duplicate · {localAudits[template.id]!.questionNumbers.gaps.length} missing</p><p>Layout: {localAudits[template.id]!.horizontalOverflow ? "horizontal overflow detected" : "no horizontal overflow"} · {localAudits[template.id]!.imagesMissingAlt} images without alt text · {localAudits[template.id]!.unlabeledButtons} unlabeled buttons</p></div>}
              </section>
            );
          })}
        </div>
      )}
      <div className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
        AI reports are recommendations, not automatic code edits. Approved fixes are applied to the shared template so every page using it benefits. This avoids per-article token costs and prevents unreviewed AI changes from breaking production.
      </div>
    </div>
  );
}
