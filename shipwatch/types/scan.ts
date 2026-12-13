export type Platform = "Lovable" | "Bolt" | "Replit" | "v0" | "Other";
export type Severity = "high" | "medium" | "low" | "info";

export interface ScanRequest {
  url: string;
  platform: Platform;
}

export interface ScanFinding {
  id: string;
  severity: Severity;
  title: string;
  evidence: string;
  whyItMatters: string;
  nextStep: string;
  fixPrompt: string;
}

export interface ScanReport {
  id: string;
  url: string;
  finalUrl: string;
  createdAt: string;
  pagesChecked: number;
  findings: ScanFinding[];
  limitations: string[];
}

export interface ApiError {
  error: string;
}

const severities: Severity[] = ["high", "medium", "low", "info"];

function isString(value: unknown): value is string {
  return typeof value === "string";
}

export function isScanReport(value: unknown): value is ScanReport {
  if (!value || typeof value !== "object") return false;

  const report = value as Record<string, unknown>;
  if (
    !isString(report.id) ||
    !report.id.trim() ||
    !isString(report.url) ||
    !isString(report.finalUrl) ||
    !isString(report.createdAt) ||
    !Number.isInteger(report.pagesChecked) ||
    (report.pagesChecked as number) < 0 ||
    !Array.isArray(report.findings) ||
    !Array.isArray(report.limitations) ||
    !report.limitations.every(isString)
  ) {
    return false;
  }

  return report.findings.every((item: unknown) => {
    if (!item || typeof item !== "object") return false;
    const finding = item as Record<string, unknown>;
    return (
      isString(finding.id) &&
      isString(finding.title) &&
      isString(finding.evidence) &&
      isString(finding.whyItMatters) &&
      isString(finding.nextStep) &&
      isString(finding.fixPrompt) &&
      isString(finding.severity) &&
      severities.includes(finding.severity as Severity)
    );
  });
}
