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
