import type { ScanReport } from "@/types/scan";
import { isScanReport } from "@/types/scan";
import { clearFixedFindings } from "@/lib/progress";

const STORAGE_KEY = "shipwatch.reports";
const MAX_REPORTS = 20;

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function listReports(): ScanReport[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isScanReport).slice(0, MAX_REPORTS);
  } catch {
    return [];
  }
}

export function saveReport(report: ScanReport): boolean {
  const storage = getStorage();
  if (!storage || !isScanReport(report)) return false;
  try {
    const reports = listReports().filter((item) => item.id !== report.id);
    storage.setItem(STORAGE_KEY, JSON.stringify([report, ...reports].slice(0, MAX_REPORTS)));
    return true;
  } catch {
    return false;
  }
}

export function getReport(id: string): ScanReport | null {
  if (!id) return null;
  return listReports().find((report) => report.id === id) ?? null;
}

export function deleteReport(id: string): boolean {
  const storage = getStorage();
  if (!storage || !id) return false;
  try {
    const reports = listReports();
    const remaining = reports.filter((report) => report.id !== id);
    storage.setItem(STORAGE_KEY, JSON.stringify(remaining));
    clearFixedFindings(id);
    return remaining.length !== reports.length;
  } catch {
    return false;
  }
}

export function deleteAllReports(): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.removeItem(STORAGE_KEY);
    clearFixedFindings();
    return true;
  } catch {
    return false;
  }
}
