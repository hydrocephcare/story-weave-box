import { createHash } from 'node:crypto';
import { inspectFile, inspectLinks, parseHomepage, type CheckCoverage, type FindingId, type Observation } from './checks';
import { safeFetch } from './fetcher';
import { buildFixPrompt } from './fixPrompts';
import { ScanError, type ApiErrorCode } from './urlSafety';

export type { ApiErrorCode } from './urlSafety';
export interface ApiError { code: ApiErrorCode; message: string }
export interface ScanRequest { url: string; platform: string; ownershipConfirmed: boolean }
export interface Finding extends Observation { fixPrompt: string }
// Coverage describes execution, not whether the website passed. Older reports
// without coverage must not be interpreted as having completed every check.
export interface ScanCoverage {
  version: 1;
  checks: Record<FindingId, CheckCoverage>;
  links: { attempted: number; responses: number; sampleHash: string | null };
}
export interface ScanReport {
  url: string;
  finalUrl: string;
  status: number;
  redirectChain: string[];
  scannedAt: string;
  elapsedMs: number;
  pagesChecked: number;
  coverage: ScanCoverage;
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
    const { issues, links, htmlCoverage, successful } = parseHomepage(page);
    const [robots, sitemap] = await Promise.all([
      inspectFile(page.finalUrl, 'robots.txt', signal),
      inspectFile(page.finalUrl, 'sitemap.xml', signal),
    ]);
    const restricted = robots.issues.some(issue => issue.id === 'robots-disallow');
    const sample = restricted ? [] : links;
    const { issues: broken, responses } = await inspectLinks(sample, signal);
    signal.throwIfAborted();
    const coverage: ScanCoverage = {
      version: 1,
      checks: {
        'homepage-status': 'complete', 'redirect-chain': 'complete',
        'missing-title': htmlCoverage, 'missing-description': htmlCoverage,
        'missing-canonical': htmlCoverage, 'external-canonical': htmlCoverage,
        'missing-viewport': htmlCoverage, 'preview-reference': htmlCoverage,
        'thin-html': htmlCoverage === 'complete' ? 'complete' : 'skipped',
        noindex: !successful ? 'skipped' : htmlCoverage === 'complete' ? 'complete' : 'partial',
        'robots-unreachable': robots.reachability, 'robots-disallow': robots.rules,
        'sitemap-unreachable': sitemap.reachability,
        'broken-links': !sample.length ? 'skipped' : responses === sample.length && htmlCoverage === 'complete'
          ? 'complete' : 'partial',
      },
      // Compare samples without persisting a second list of navigation URLs.
      links: { attempted: sample.length, responses, sampleHash: sample.length
        ? createHash('sha256').update(JSON.stringify([...sample].sort())).digest('hex') : null },
    };
    const findings = [...issues, ...robots.issues, ...sitemap.issues, ...broken]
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
    else if (htmlCoverage === 'skipped') limitations.push('No HTML document was available; skipped HTML and link checks.');
    else if (restricted) limitations.push('Skipped link checks because robots.txt disallows the root for all agents.');
    else if (!sample.length) limitations.push('No eligible same-site links were found in the HTML read.');
    if (page.status === 206) limitations.push('The server returned only part of the homepage.');
    if (robots.rules === 'partial') limitations.push('Only part of robots.txt was read.');
    if (page.truncated) limitations.push('The homepage reached the 2 MiB read limit; results may be incomplete.');
    return {
      url: request.url, finalUrl: page.finalUrl, status: page.status, redirectChain: page.redirectChain,
      scannedAt: new Date().toISOString(), elapsedMs: Date.now() - start,
      pagesChecked: 1 + sample.length, coverage, findings, limitations,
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
