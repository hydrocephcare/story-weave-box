import { checkFile, checkLinks, parseHomepage, type Observation } from './checks';
import { safeFetch } from './fetcher';
import { buildFixPrompt } from './fixPrompts';
import { ScanError, type ApiErrorCode } from './urlSafety';

export type { ApiErrorCode } from './urlSafety';
export interface ApiError { code: ApiErrorCode; message: string }
export interface ScanRequest { url: string; platform: string; ownershipConfirmed: boolean }
export interface Finding extends Observation { fixPrompt: string }
export interface ScanReport {
  url: string;
  finalUrl: string;
  status: number;
  redirectChain: string[];
  scannedAt: string;
  elapsedMs: number;
  pagesChecked: number;
  findings: Finding[];
  limitations: string[];
}

const rank = { high: 0, medium: 1, low: 2, info: 3 };

export async function runScan(request: ScanRequest, caller?: AbortSignal): Promise<ScanReport> {
  const start = Date.now();
  // Bound the entire scan, including redirects and all five link batches.
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), 60_000);
  const signal = caller ? AbortSignal.any([caller, deadline.signal]) : deadline.signal;
  try {
    if (request.ownershipConfirmed !== true) {
      throw new ScanError('OWNERSHIP_REQUIRED', 'Confirm that you own or manage this site.');
    }
    signal.throwIfAborted();
    const page = await safeFetch(request.url, 'html', signal);
    signal.throwIfAborted();
    const { issues, links, html, successful } = parseHomepage(page);
    const [robots, sitemap, broken] = await Promise.all([
      checkFile(page.finalUrl, 'robots.txt', signal),
      checkFile(page.finalUrl, 'sitemap.xml', signal),
      checkLinks(links, signal),
    ]);
    signal.throwIfAborted();
    const findings = [...issues, ...robots, ...sitemap, ...broken]
      .sort((a, b) => rank[a.severity] - rank[b.severity])
      .map(issue => ({ ...issue, fixPrompt: buildFixPrompt(issue.id, request.platform, issue.evidenceDetails) }));
    const limitations = [
      'Does not test forms, login, checkout or payments',
      'Does not test database permissions or security vulnerabilities',
      'Only checked the homepage and up to 15 links',
      'Reads raw HTML; does not click or run the page like a visitor',
      'Link checks use response status only. Failed requests may reflect bot blocking or timeouts.',
      'Only checks default robots and sitemap locations, not full rules or XML validity.',
    ];
    if (!successful) limitations.push('Homepage did not return a successful response; skipped metadata and link checks.');
    else if (!html) limitations.push('The homepage was not served as HTML; skipped HTML and link checks.');
    if (page.truncated) limitations.push('The homepage reached the 2 MiB read limit; results may be incomplete.');
    return {
      url: request.url, finalUrl: page.finalUrl, status: page.status, redirectChain: page.redirectChain,
      scannedAt: new Date().toISOString(), elapsedMs: Date.now() - start,
      pagesChecked: 1 + links.length, findings, limitations,
    };
  } catch (error) {
    if (signal.aborted) throw new ScanError('TIMEOUT', 'The scan timed out or was cancelled.');
    if (error instanceof ScanError) throw error;
    throw new ScanError('SCAN_FAILED', 'The scan could not be completed.');
  } finally {
    clearTimeout(timer);
    deadline.abort();
  }
}
