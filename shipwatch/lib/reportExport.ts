import type { ScanReport, Severity } from "@/types/scan";

const severityOrder: Record<Severity, number> = { high: 0, medium: 1, low: 2, info: 3 };

export function sortFindings(report: ScanReport) {
  return [...report.findings].sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
}

/** Builds a plain Markdown summary of a report that can be shared or kept offline. */
export function reportToMarkdown(report: ScanReport, options: { isExample?: boolean } = {}): string {
  const lines: string[] = [];
  lines.push(`# ShipWatch report: ${report.url}`, "");
  if (options.isExample) {
    lines.push("> EXAMPLE DATA: this report is illustrative and was not produced by a live scan.", "");
  }
  lines.push(`- Final URL: ${report.finalUrl}`);
  lines.push(`- Checked: ${new Date(report.createdAt).toISOString()}`);
  lines.push(`- Pages checked: ${report.pagesChecked}`);
  lines.push(`- Findings: ${report.findings.length}`, "");

  const findings = sortFindings(report);
  lines.push("## Findings", "");
  if (findings.length === 0) {
    lines.push("No findings were returned. This does not mean the site is error-free.", "");
  }
  findings.forEach((finding, index) => {
    lines.push(`### ${index + 1}. [${finding.severity.toUpperCase()}] ${finding.title}`, "");
    lines.push("**Evidence**", "", "```", finding.evidence, "```", "");
    lines.push(`**Why it matters:** ${finding.whyItMatters}`, "");
    lines.push(`**Next step:** ${finding.nextStep}`, "");
    lines.push("**Prompt to fix this**", "", "```", finding.fixPrompt, "```", "");
  });

  lines.push("## What this check did not test", "");
  report.limitations.forEach((item) => lines.push(`- ${item}`));
  lines.push("- ShipWatch does not test forms, login, checkout, databases or security. It does not change your site.", "");
  return lines.join("\n");
}

export function reportFileName(report: ScanReport): string {
  let host = "site";
  try {
    host = new URL(report.url).hostname.replace(/[^a-z0-9.-]/gi, "-");
  } catch {
    // Keep the generic name when the stored URL cannot be parsed.
  }
  const date = Number.isNaN(Date.parse(report.createdAt)) ? "report" : report.createdAt.slice(0, 10);
  return `shipwatch-${host}-${date}.md`;
}

export function downloadTextFile(fileName: string, text: string): boolean {
  try {
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(href), 1000);
    return true;
  } catch {
    return false;
  }
}
