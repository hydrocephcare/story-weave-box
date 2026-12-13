import { beforeEach, expect, it, vi } from 'vitest';
import { safeFetch, type FetchResult } from './fetcher';
import { checkFile, checkLinks, parseHomepage } from './checks';
import { runScan } from './index';
import { POST } from '../../app/api/scan/route';
import { allowScan } from '../rateLimit';

vi.mock('./fetcher', () => ({ safeFetch: vi.fn() }));
const fetchMock = vi.mocked(safeFetch);
beforeEach(() => { fetchMock.mockReset(); });
const good = `<title>Our store</title><meta name="description" content="About the store">
  <meta name="viewport" content="width=device-width"><link rel="canonical" href="/">`;
const page: FetchResult = {
  finalUrl: 'https://site.vercel.app/', status: 200, headers: { 'content-type': 'text/html' },
  body: good, redirectChain: [], elapsedMs: 1, truncated: false,
};
const ids = (body: string) => parseHomepage({ ...page, body }).issues.map(issue => issue.id);
it('accepts a good page and its own preview domain', () => {
  expect(ids(good + page.finalUrl)).toEqual([]);
});
it('flags homepage errors and three redirects', () => {
  expect(parseHomepage({ ...page, status: 503, redirectChain: ['a','b','c'] }).issues.map(i => i.id))
    .toEqual(['homepage-status','redirect-chain']);
});
it('detects empty and absent metadata', () => {
  expect(ids('<title>  </title>')).toEqual(['missing-title','missing-description','missing-viewport','missing-canonical']);
  expect(ids('')).toContain('missing-title');
});
it('compares canonical host and checks both noindex sources', () => {
  expect(ids(good.replace('href="/"', 'href="https://other.example/"'))).toEqual(['external-canonical']);
  expect(ids(good + '<meta name="Robots" content="follow,NOINDEX">')).toEqual(['noindex']);
  expect(parseHomepage({ ...page, headers: { 'x-robots-tag': 'noindex' } }).issues[0].id).toBe('noindex');
});
it('requires both thin text and app shell signals', () => {
  const shell = good + '<div id="root"></div><script src="bundle.js"></script>';
  expect(ids(shell)).toEqual(['thin-html']);
  expect(ids(shell + 'x'.repeat(200))).toEqual([]);
  expect(ids(good + '<div id="app"></div>')).toEqual([]);
});
it.each(['localhost', '127.0.0.1', 'demo.lovableproject.com', 'x.webcontainer.io', 'other.vercel.app', 'test.stackblitz.io'])('shows possible preview evidence for %s', host => {
    const { issues } = parseHomepage({ ...page, body: good + `<a href="https://${host}/">demo</a>` });
    expect(issues[0]).toMatchObject({ id: 'preview-reference', severity: 'medium', evidenceDetails: expect.stringContaining(host) });
  });
it('distinguishes wildcard disallow from specific bot rules', async () => {
  for (const agent of ['*', 'other']) {
    fetchMock.mockResolvedValueOnce({ ...page, headers: { 'content-type': 'text/plain' },
      body: `User-agent: *\nAllow: /\nUser-agent: ${agent}\nDisallow: / # comment` });
    expect(await checkFile(page.finalUrl, 'robots.txt')).toHaveLength(agent === '*' ? 1 : 0);
  }
});
it('reports unavailable files and accepts XML', async () => {
  fetchMock.mockRejectedValueOnce(new Error()).mockResolvedValueOnce({ ...page, status: 404 })
    .mockResolvedValueOnce({ ...page, headers: { 'content-type': 'application/xml' } });
  expect((await checkFile(page.finalUrl, 'robots.txt'))[0].id).toBe('robots-unreachable');
  expect((await checkFile(page.finalUrl, 'sitemap.xml'))[0].id).toBe('sitemap-unreachable');
  expect(await checkFile(page.finalUrl, 'sitemap.xml')).toEqual([]);
});
it('deduplicates, excludes external and action links, limits sampling and concurrency', async () => {
  const paths = ['/login','/checkout','https://other.example/','#top','/0#one', ...Array.from({ length: 20 }, (_, i) => `/${i}`)];
  const { links } = parseHomepage({ ...page, body: paths.map(path => `<a href="${path}">link</a>`).join('') });
  expect(links).toEqual(Array.from({ length: 15 }, (_, i) => page.finalUrl + i));
  let active = 0, peak = 0;
  fetchMock.mockImplementation(async url => {
    peak = Math.max(peak, ++active);
    await Promise.resolve();
    active--;
    if (url === links[2]) throw new Error('failed');
    return { ...page, status: url === links[1] ? 404 : 200 };
  });
  const [issue] = await checkLinks(links);
  expect(peak).toBe(3);
  expect(issue.evidenceDetails).toContain('/1: HTTP 404');
  expect(issue.evidenceDetails).toContain('/2: request failed');
});
it('sorts findings, counts sampled pages and includes builder and evidence', async () => {
  fetchMock.mockResolvedValueOnce({ ...page, status: 200, body: '<meta name="robots" content="noindex"><a href="/about">About</a>' }).mockResolvedValue(page);
  const report = await runScan({ url: page.finalUrl, platform: 'Lovable', ownershipConfirmed: true });
  expect(report.pagesChecked).toBe(2);
  expect(report.findings[0].severity).toBe('high');
  for (const issue of report.findings) {
    expect(issue.fixPrompt).toContain('Lovable');
    expect(issue.fixPrompt).toContain(issue.evidenceDetails);
    expect(issue.fixPrompt).toContain('do not change unrelated pages');
  }
});
it('enforces the rolling window per IP', () => {
  for (let i = 0; i < 10; i++) expect(allowScan('first', i)).toBe(true);
  expect(allowScan('first', 10)).toBe(false);
  expect(allowScan('second', 10)).toBe(true);
  expect(allowScan('first', 3600000)).toBe(true);
});
it('requires ownership and never echoes unexpected errors', async () => {
  const post = (ownershipConfirmed: boolean) => POST(new Request('http://localhost/api/scan', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url: page.finalUrl, platform: 'Lovable', ownershipConfirmed }),
  }));
  expect(await (await post(false)).json()).toMatchObject({ code: 'OWNERSHIP_REQUIRED' });
  expect(fetchMock).not.toHaveBeenCalled();
  fetchMock.mockRejectedValueOnce(new Error('secret'));
  const response = await post(true);
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain('secret');
});

it('does not scan an error template as the homepage', async () => {
  fetchMock.mockResolvedValueOnce({ ...page, status: 503, body: '<a href="/fallback">Fallback</a>' })
    .mockResolvedValue({ ...page, headers: { 'content-type': 'text/plain' } });
  const report = await runScan({ url: page.finalUrl, platform: 'Lovable', ownershipConfirmed: true });
  expect(report.findings.map(issue => issue.id)).toEqual(['homepage-status']);
  expect(report.pagesChecked).toBe(1);
  expect(report.limitations.join(' ')).toContain('skipped metadata and link checks');
});

const scanBody = JSON.stringify({ url: page.finalUrl, platform: 'Lovable', ownershipConfirmed: true });
function scanPost(body: string, signal?: AbortSignal) {
  return POST(new Request('http://localhost/api/scan', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body, signal,
  }));
}

it('rejects oversized chunked JSON without a Content-Length and cancels the stream', async () => {
  const cancel = vi.fn();
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(scanBody));
      controller.enqueue(new Uint8Array(16384).fill(32));
    }, cancel,
  });
  const response = await POST(new Request('http://localhost/api/scan', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body, duplex: 'half',
  } as RequestInit));
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ code: 'INVALID_REQUEST' });
  expect(cancel).toHaveBeenCalledOnce();
  expect(fetchMock).not.toHaveBeenCalled();
});

it('stops sampling links on client cancellation instead of reporting broken links', async () => {
  const caller = new AbortController();
  const links = Array.from({ length: 15 }, (_, i) => `<a href="/p${i}">Page</a>`).join('');
  fetchMock.mockResolvedValueOnce({ ...page, body: links }).mockImplementation(async (url, mode, signal) => {
    if (String(url).endsWith('/p0')) caller.abort();
    signal?.throwIfAborted();
    return page;
  });
  const response = await scanPost(scanBody, caller.signal);
  expect(response.status).toBe(504);
  expect(await response.json()).toMatchObject({ code: 'TIMEOUT' });
  expect(fetchMock).toHaveBeenCalledTimes(4);
});

it('bounds the whole scan even if individual requests keep succeeding', async () => {
  vi.useFakeTimers();
  try {
    const links = Array.from({ length: 15 }, (_, i) => `<a href="/p${i}">Page</a>`).join('');
    fetchMock.mockImplementation(async (_url, _mode, signal) => {
      // Each logical fetch could include several individually successful redirect hops.
      await new Promise(resolve => setTimeout(resolve, 15_000));
      signal?.throwIfAborted();
      return { ...page, body: links };
    });
    const response = scanPost(scanBody);
    await vi.advanceTimersByTimeAsync(60_000);
    expect((await response).status).toBe(504);
    expect(fetchMock.mock.calls.length).toBeLessThan(18);
  } finally { vi.useRealTimers(); }
});

it('enforces ten scans per trusted client and does not fetch on the eleventh', async () => {
  vi.stubEnv('SCAN_TRUST_PROXY', '1');
  try {
    fetchMock.mockResolvedValue(page);
    const post = (ip: string) => POST(new Request('http://localhost/api/scan', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': ip }, body: scanBody,
    }));
    for (let i = 0; i < 10; i++) expect((await post('192.0.2.18')).status).toBe(200);
    const before = fetchMock.mock.calls.length;
    const rejected = await post('192.0.2.18');
    expect(rejected.status).toBe(429);
    expect(await rejected.json()).toMatchObject({ code: 'RATE_LIMITED' });
    expect(fetchMock).toHaveBeenCalledTimes(before);
    expect((await post('192.0.2.19')).status).toBe(200);
  } finally { vi.unstubAllEnvs(); }
});
