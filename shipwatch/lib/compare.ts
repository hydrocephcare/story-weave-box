import type { ScanFinding, ScanReport } from "@/types/scan";

/** A site is treated as the same when hostname (without www) and path match. */
export function siteKey(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const path = parsed.pathname.replace(/\/+$/, "") || "/";
    return `${host}${path}`;
  } catch {
    return url.trim().toLowerCase();
  }
}

/**
 * Finding IDs are generated per scan, so findings are matched across scans by
 * severity and normalised title. This is a best-effort comparison only.
 */
function findingKey(finding: ScanFinding): string {
  return `${finding.severity}|${finding.title.trim().toLowerCase().replace(/\s+/g, " ")}`;
}

export interface ReportComparison {
  previous: ScanReport;
  newFindings: ScanFinding[];
  resolvedFindings: ScanFinding[];
  unchangedCount: number;
}

export function findPreviousReport(current: ScanReport, reports: ScanReport[]): ScanReport | null {
  const key = siteKey(current.url);
  const currentTime = Date.parse(current.createdAt);
  const candidates = reports
    .filter((report) => report.id !== current.id && siteKey(report.url) === key)
    .filter((report) => Number.isNaN(currentTime) || Date.parse(report.createdAt) < currentTime)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return candidates[0] ?? null;
}

export function compareReports(current: ScanReport, previous: ScanReport): ReportComparison {
  const previousKeys = new Set(previous.findings.map(findingKey));
  const currentKeys = new Set(current.findings.map(findingKey));
  const newFindings = current.findings.filter((finding) => !previousKeys.has(findingKey(finding)));
  const resolvedFindings = previous.findings.filter((finding) => !currentKeys.has(findingKey(finding)));
  return {
    previous,
    newFindings,
    resolvedFindings,
    unchangedCount: current.findings.length - newFindings.length,
  };
}
