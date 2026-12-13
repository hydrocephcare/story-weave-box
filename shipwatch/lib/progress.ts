const PREFIX = "shipwatch.fixed.";

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Returns the finding IDs the visitor has marked as fixed for one report. */
export function getFixedFindings(reportId: string): string[] {
  const storage = getStorage();
  if (!storage || !reportId) return [];
  try {
    const parsed: unknown = JSON.parse(storage.getItem(PREFIX + reportId) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export function setFixedFindings(reportId: string, findingIds: string[]): boolean {
  const storage = getStorage();
  if (!storage || !reportId) return false;
  try {
    if (findingIds.length === 0) storage.removeItem(PREFIX + reportId);
    else storage.setItem(PREFIX + reportId, JSON.stringify(Array.from(new Set(findingIds))));
    return true;
  } catch {
    return false;
  }
}

export function clearFixedFindings(reportId?: string): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    if (reportId) {
      storage.removeItem(PREFIX + reportId);
      return;
    }
    Object.keys(storage)
      .filter((key) => key.startsWith(PREFIX))
      .forEach((key) => storage.removeItem(key));
  } catch {
    // Ignore storage failures; progress is a convenience only.
  }
}
