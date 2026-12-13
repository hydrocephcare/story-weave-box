import type { ScanFinding, ScanReport, Severity } from "@/types/scan";

export function makeFinding(id: string, severity: Severity, title: string): ScanFinding {
  return {
    id,
    severity,
    title,
    evidence: "evidence",
    whyItMatters: "why",
    nextStep: "next",
    fixPrompt: `fix ${title}`,
  };
}

export function makeReport(overrides: Partial<ScanReport> = {}): ScanReport {
  return {
    id: "r1",
    url: "https://demo.test/",
    finalUrl: "https://demo.test/",
    createdAt: "2026-12-13T09:00:00.000Z",
    pagesChecked: 2,
    limitations: ["Basic checks only."],
    findings: [makeFinding("f1", "high", "Missing page title")],
    ...overrides,
  };
}

/** Installs an in-memory localStorage on a fake window for storage tests. */
export function installMemoryStorage(): Storage {
  const data = new Map<string, string>();
  const storage = {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => (data.has(key) ? data.get(key)! : null),
    key: (index: number) => Array.from(data.keys())[index] ?? null,
    removeItem: (key: string) => void data.delete(key),
    setItem: (key: string, value: string) => void data.set(key, String(value)),
  } as Storage;
  // Object.keys(storage) is used to find progress keys, so mirror entries as own properties.
  const proxy = new Proxy(storage, {
    ownKeys: () => Array.from(data.keys()),
    getOwnPropertyDescriptor: (_target, key) =>
      typeof key === "string" && data.has(key) ? { enumerable: true, configurable: true, value: data.get(key) } : undefined,
  });
  (globalThis as unknown as { window: { localStorage: Storage } }).window = { localStorage: proxy };
  return proxy;
}
