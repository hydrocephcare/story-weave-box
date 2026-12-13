import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { resolve4, resolve6 } from 'node:dns/promises';
import { get } from 'node:https';
import { beforeEach, expect, it, vi } from 'vitest';
import { isSameSite, validateAndResolveUrl } from './urlSafety';
import { safeFetch } from './fetcher';

vi.mock('node:dns/promises', () => ({ resolve4: vi.fn(), resolve6: vi.fn() }));
vi.mock('node:https', () => ({ get: vi.fn() }));
const a = resolve4 as unknown as ReturnType<typeof vi.fn>;
const aaaa = resolve6 as unknown as ReturnType<typeof vi.fn>;
const request = get as unknown as ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.resetAllMocks();
  a.mockResolvedValue(['93.184.216.34']);
  aaaa.mockResolvedValue(['2606:4700:4700::1111']);
});

it.each(['localhost', 'foo.localhost.', '127.1', '0x7f000001', '0.0.0.0', '10.0.0.2', '172.16.1.1',
  '192.168.1.9', '100.64.0.1', '169.254.169.254', '224.0.0.1', '240.0.0.1', '192.0.2.1',
  '[::]', '[::1]', '[fc00::1]', '[fe80::1]', '[ff02::1]', '[::ffff:8.8.8.8]', '[2001:db8::1]', '[64:ff9b::1]'])('blocks %s', async host => {
    await expect(validateAndResolveUrl(host)).rejects.toMatchObject({ code: 'BLOCKED_URL' });
  });
it.each(['https://u:p@example.com', 'http://example.com:8080', 'ftp://example.com', 'file:///etc', ''])('rejects %s', async url => {
    await expect(validateAndResolveUrl(url)).rejects.toMatchObject({ code: 'INVALID_URL' });
  });
it('defaults to HTTPS, resolves both families and compares exact hosts', async () => {
  const { url, addresses } = await validateAndResolveUrl('example.com:443/a#top');
  expect(url.href).toBe('https://example.com/a');
  expect(addresses).toHaveLength(2);
  expect(isSameSite(url, 'http://example.com/')).toBe(true);
  expect(isSameSite(url, 'https://other.example.com/')).toBe(false);
});
it('rejects any blocked DNS answer even after a public answer', async () => {
  aaaa.mockResolvedValue(['2606:4700:4700::1111', 'fd00::1']);
  await expect(validateAndResolveUrl('example.com')).rejects.toMatchObject({ code: 'BLOCKED_URL' });
});
function reply(statusCode: number, headers: Record<string, string>, chunks: Buffer[] = []) {
  request.mockImplementationOnce((_, callback) => {
    callback(Object.assign(Readable.from(chunks), { statusCode, headers }));
    return new EventEmitter();
  });
}
it('pins the socket address and blocks private redirects before a second GET', async () => {
  reply(302, { location: 'http://169.254.169.254/' });
  await expect(safeFetch('example.com')).rejects.toMatchObject({ code: 'BLOCKED_URL' });
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0][0]).toMatchObject({ hostname: '93.184.216.34', servername: 'example.com',
    headers: { Host: 'example.com' }, agent: false });
});
it('rechecks DNS even for a relative redirect', async () => {
  a.mockResolvedValueOnce(['93.184.216.34']).mockResolvedValueOnce(['10.0.0.1']);
  reply(301, { location: '/next' });
  await expect(safeFetch('example.com')).rejects.toMatchObject({ code: 'BLOCKED_URL' });
  expect(request).toHaveBeenCalledTimes(1);
});
it('limits HTML and skips binary content', async () => {
  reply(200, { 'content-type': 'text/html' }, [Buffer.alloc(3 * 1024 * 1024)]);
  expect((await safeFetch('example.com')).body.length).toBe(2 * 1024 * 1024);
  reply(200, { 'content-type': 'image/png' }, [Buffer.from('binary')]);
  expect((await safeFetch('example.com')).body).toBe('');
});
it('does not follow a homepage redirect into an account action', async () => {
  reply(302, { location: '/logout' });
  await expect(safeFetch('example.com')).rejects.toMatchObject({ code: 'BLOCKED_URL' });
  expect(request).toHaveBeenCalledTimes(1);
});
it('stops after five redirects', async () => {
  for (let i = 0; i < 6; i++) reply(302, { location: `/next${i}` });
  await expect(safeFetch('example.com')).rejects.toMatchObject({ code: 'FETCH_FAILED' });
  expect(request).toHaveBeenCalledTimes(6);
});

it('does not open a socket when DNS finishes after cancellation', async () => {
  const controller = new AbortController();
  let finish!: (ips: string[]) => void;
  a.mockReturnValueOnce(new Promise<string[]>(resolve => { finish = resolve; }));
  const pending = safeFetch('example.com', 'html', controller.signal);
  controller.abort();
  await expect(pending).rejects.toMatchObject({ code: 'TIMEOUT' });
  finish(['93.184.216.34']);
  await new Promise(resolve => setImmediate(resolve));
  expect(request).not.toHaveBeenCalled();
});

it('aborts a stalled HTTP request at eight seconds', async () => {
  vi.useFakeTimers();
  try {
    request.mockReturnValueOnce(new EventEmitter());
    const pending = expect(safeFetch('example.com')).rejects.toMatchObject({ code: 'TIMEOUT' });
    await vi.advanceTimersByTimeAsync(7999);
    const signal = request.mock.calls[0][0].signal;
    expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(signal.aborted).toBe(true);
  } finally { vi.useRealTimers(); }
});

it('exercises the POST handler through DNS, redirects, HTML and auxiliary GETs', async () => {
  const { POST } = await import('../../app/api/scan/route');
  reply(301, { location: '/home', 'set-cookie': 'session=private' });
  reply(200, { 'content-type': 'text/html; charset=utf-8' }, [Buffer.from('<a href="/docs">Docs</a>')]);
  reply(200, { 'content-type': 'text/plain' }, [Buffer.from('User-agent: *\nAllow: /')]);
  reply(200, { 'content-type': 'application/xml' });
  reply(404, { 'content-type': 'text/html' });
  const response = await POST(new Request('http://localhost/api/scan', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer private', cookie: 'id=private' },
    body: JSON.stringify({ url: 'example.com', platform: 'Lovable', ownershipConfirmed: true }),
  }));
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  const report = await response.json();
  expect(report).toMatchObject({ pagesChecked: 2, finalUrl: 'https://example.com/home', redirectChain: ['https://example.com/'] });
  expect(report.findings).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: 'broken-links' }),
  ]));
  expect(report.coverage.checks['broken-links']).toBe('complete');
  expect(report.coverage.links).toMatchObject({ attempted: 1, responses: 1 });
  expect(request.mock.calls.map(([options]) => options.path)).toEqual(['/', '/home', '/robots.txt', '/sitemap.xml', '/docs']);
  for (const [options] of request.mock.calls) {
    expect(options.headers).toEqual({ Host: 'example.com', 'Accept-Encoding': 'identity',
      'User-Agent': 'ShipWatchBot/1.0 (+read-only site check)' });
  }
});
