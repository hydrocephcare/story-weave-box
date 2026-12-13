import { createServer } from 'node:http';
import { once } from 'node:events';
import handler from '../../api/scan';
import { beforeEach, expect, it, vi } from 'vitest';
import { safeFetch, type FetchResult } from './fetcher';
import { checkFile, checkLinks, parseHomepage } from './checks';
import { runScan } from './index';
import { POST } from '../../app/api/scan/route';
import { acquireScan, allowScan } from '../rateLimit';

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
    .mockResolvedValueOnce({ ...page, headers: { 'content-type': 'text/plain' } })
    .mockResolvedValueOnce({ ...page, headers: { 'content-type': 'application/xml' } });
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
    expect(Number(rejected.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await post('::ffff:192.0.2.18')).status).toBe(429);
    expect(await rejected.json()).toMatchObject({ code: 'RATE_LIMITED' });
    expect(fetchMock).toHaveBeenCalledTimes(before);
    expect((await post('192.0.2.19')).status).toBe(200);
  } finally { vi.unstubAllEnvs(); }
});

it('limits active scans per process and client without charging busy attempts', () => {
  const slots = ['alpha', 'alpha', 'beta', 'gamma'].map(ip => acquireScan(ip));
  try {
    expect(slots.every(slot => slot.allowed)).toBe(true);
    expect(acquireScan('delta')).toMatchObject({ allowed: false, retryAfter: 5 });
    const last = slots[3];
    if (last.allowed) last.release();
    for (let i = 0; i < 12; i++) expect(acquireScan('alpha').allowed).toBe(false);
  } finally {
    for (const slot of slots) if (slot.allowed) slot.release();
  }
  for (let i = 0; i < 8; i++) expect(allowScan('alpha')).toBe(true);
  expect(allowScan('alpha')).toBe(false);
});

it('rounds the remaining rolling window up to whole seconds', () => {
  vi.useFakeTimers();
  try {
    const now = Date.now();
    for (let i = 0; i < 10; i++) allowScan('rolling', now + i);
    vi.setSystemTime(now + 3_598_999);
    expect(acquireScan('rolling')).toMatchObject({ allowed: false, retryAfter: 2 });
    vi.setSystemTime(now + 3_600_000);
    const slot = acquireScan('rolling');
    expect(slot.allowed).toBe(true);
    if (slot.allowed) slot.release();
  } finally { vi.useRealTimers(); }
});

it('rejects excess concurrent POSTs before fetching and releases slots after failures', async () => {
  vi.stubEnv('SCAN_TRUST_PROXY', '1');
  const post = () => POST(new Request('http://localhost/api/scan', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': '192.0.2.123' }, body: scanBody,
  }));
  let fail!: (error: Error) => void;
  const pending = new Promise<FetchResult>((_, reject) => { fail = reject; });
  fetchMock.mockReturnValue(pending);
  const first = post(), second = post();
  try {
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const busy = await post();
    expect(busy.status).toBe(429);
    expect(busy.headers.get('retry-after')).toBe('5');
    expect(await busy.json()).toMatchObject({ code: 'RATE_LIMITED' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    fail(new Error('offline'));
    expect((await first).status).toBe(500);
    expect((await second).status).toBe(500);
    fetchMock.mockResolvedValue(page);
    expect((await post()).status).toBe(200);
  } finally {
    fail(new Error('cleanup'));
    await Promise.all([first, second]);
    vi.unstubAllEnvs();
  }
});

it('keeps sensitive URL parts and nearby HTML out of evidence and builder prompts', async () => {
  const body = good.replace('href="/"', 'href="https://other.example/secret-path?key=secret-key"')
    + '<meta name="robots" content="noindex, secret-instruction">'
    + '<script src="https://secret-user:secret-pass@demo.vercel.app/?token=secret-token"></script>';
  fetchMock.mockResolvedValueOnce({ ...page, body, headers: { ...page.headers, 'x-robots-tag': 'none, secret-header' } })
    .mockResolvedValue({ ...page, headers: { 'content-type': 'text/html; note=secret-param' } });
  const report = await runScan({ url: page.finalUrl, platform: 'Lovable', ownershipConfirmed: true });
  const output = JSON.stringify(report.findings);
  expect(output).not.toContain('secret');
  for (const expected of ['demo.vercel.app', 'other.example', 'noindex', 'X-Robots-Tag: none']) {
    expect(output).toContain(expected);
  }
});

it.each(['https://user:pass@example.com/', 'javascript:alert(1)', 'data:text/plain,test'])('rejects unusable canonical %s', href => {
  expect(ids(good.replace('href="/"', `href="${href}"`))).toEqual(['missing-canonical']);
});

async function withAdapter(test: (endpoint: string) => Promise<void>) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No TCP listener');
    await test(`http://127.0.0.1:${address.port}/api/scan`);
  } finally {
    server.close();
    server.closeAllConnections();
    vi.unstubAllEnvs();
  }
}

it('leaves the Node endpoint off by default and only accepts POST', () => withAdapter(async endpoint => {
  vi.stubEnv('SCAN_ENABLED', undefined);
  const disabled = await fetch(endpoint, { method: 'POST', body: scanBody });
  expect(disabled.status).toBe(503);
  expect(await disabled.json()).toMatchObject({ code: 'SCAN_FAILED' });
  const get = await fetch(endpoint);
  expect(get.status).toBe(405);
  expect(get.headers.get('allow')).toBe('POST');
  expect(fetchMock).not.toHaveBeenCalled();
}));

it('serves the report through Node and preserves rate-limit headers', () => withAdapter(async endpoint => {
  vi.stubEnv('SCAN_ENABLED', '1');
  vi.stubEnv('SCAN_TRUST_PROXY', '1');
  fetchMock.mockResolvedValue(page);
  const post = () => fetch(endpoint, { method: 'POST', body: scanBody,
    headers: { 'content-type': 'application/json', 'x-real-ip': '192.0.2.138' } });
  const response = await post();
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await response.json()).toMatchObject({ finalUrl: page.finalUrl, pagesChecked: 1 });
  for (let i = 0; i < 9; i++) expect(allowScan('192.0.2.138')).toBe(true);
  const rejected = await post();
  expect(rejected.status).toBe(429);
  expect(Number(rejected.headers.get('retry-after'))).toBeGreaterThan(0);
}));

it('returns JSON instead of resetting the connection for an oversized chunked upload', () => withAdapter(async endpoint => {
  vi.stubEnv('SCAN_ENABLED', '1');
  const response = await fetch(endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json' }, duplex: 'half',
    body: new ReadableStream({ start(controller) {
      controller.enqueue(new Uint8Array(16_385));
      controller.close();
    } }),
  } as RequestInit);
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ code: 'INVALID_REQUEST' });
  expect(fetchMock).not.toHaveBeenCalled();
}));

const scan = () => runScan({ url: page.finalUrl, platform: 'Lovable', ownershipConfirmed: true });
const robotsPage = { ...page, headers: { 'content-type': 'text/plain' }, body: 'User-agent: *\nAllow: /' };
const sitemapPage = { ...page, headers: { 'content-type': 'application/xml' }, body: '' };

it('does not request sampled links when robots.txt disallows the root', async () => {
  fetchMock.mockResolvedValueOnce({ ...page, body: good + '<a href="/docs">Docs</a>' })
    .mockResolvedValueOnce({ ...robotsPage, body: 'User-agent: *\nDisallow: /' })
    .mockResolvedValueOnce(sitemapPage);
  const report = await scan();
  expect(report.pagesChecked).toBe(1);
  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(report.findings.map(issue => issue.id)).toEqual(['robots-disallow']);
  expect(report.coverage.checks['broken-links']).toBe('skipped');
  expect(report.coverage.links).toEqual({ attempted: 0, responses: 0, sampleHash: null });
});

it.each([206, 200])('does not infer missing metadata or thin content from partial HTML (%i)', async status => {
  fetchMock.mockResolvedValueOnce({ ...page, status, truncated: status === 200,
    body: '<meta name="robots" content="noindex"><div id="root"></div><script src="bundle.js"></script>' })
    .mockResolvedValueOnce(robotsPage).mockResolvedValueOnce(sitemapPage);
  const report = await scan();
  expect(report.findings.map(issue => issue.id)).toEqual(['noindex']);
  expect(report.coverage.checks).toMatchObject({ 'missing-title': 'partial', 'thin-html': 'skipped', noindex: 'partial' });
});

it('reports header-only indexing checks separately from skipped HTML checks', async () => {
  fetchMock.mockResolvedValueOnce({ ...page, headers: { 'content-type': 'application/pdf', 'x-robots-tag': 'noindex' } })
    .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(sitemapPage);
  const report = await scan();
  expect(report.coverage.checks).toMatchObject({ 'missing-title': 'skipped', noindex: 'partial',
    'robots-disallow': 'skipped', 'robots-unreachable': 'partial', 'sitemap-unreachable': 'complete' });
  expect(report.findings.map(issue => issue.id)).toContain('noindex');
});

it('distinguishes network failures from completed links and fingerprints the sample independent of order', async () => {
  async function sample(paths: string[], offline = false) {
    const body = good + paths.map(path => `<a href="/${path}">Link</a>`).join('');
    fetchMock.mockResolvedValueOnce({ ...page, body }).mockResolvedValueOnce(robotsPage).mockResolvedValueOnce(sitemapPage);
    if (offline) fetchMock.mockRejectedValueOnce(new Error('offline'));
    fetchMock.mockResolvedValue(page);
    return (await scan()).coverage;
  }
  const first = await sample(['one', 'two'], true);
  const second = await sample(['two', 'one']);
  const changed = await sample(['one', 'three']);
  expect(first.checks['broken-links']).toBe('partial');
  expect(first.links).toMatchObject({ attempted: 2, responses: 1 });
  expect(second.checks['broken-links']).toBe('complete');
  expect(second.links.sampleHash).toMatch(/^[a-f0-9]{64}$/);
  expect(first.links.sampleHash).toBe(second.links.sampleHash);
  expect(changed.links.sampleHash).not.toBe(second.links.sampleHash);
});

it.each(['text/html', 'text/plain', 'image/png'])('does not confirm %s as a sitemap', async type => {
  fetchMock.mockResolvedValueOnce({ ...page, headers: { 'content-type': type } });
  expect((await checkFile(page.finalUrl, 'sitemap.xml'))[0].id).toBe('sitemap-unreachable');
});
