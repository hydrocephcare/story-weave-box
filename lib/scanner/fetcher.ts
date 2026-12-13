// Connect directly to a validated IP per hop, never resolving again (DNS rebinding).
// IP filtering cannot guarantee public routing in every hosting network. Do NOT deploy
// publicly until outbound network policy also blocks internal and metadata services.
import * as http from 'node:http';
import * as https from 'node:https';
import { isIP } from 'node:net';
import { isPublicPage, isSameSite, ScanError, validateAndResolveUrl } from './urlSafety';

const limit = 2 * 1024 * 1024;
const redirects = new Set([301, 302, 303, 307, 308]);
export interface FetchResult {
  status: number;
  finalUrl: string;
  headers: http.IncomingHttpHeaders;
  body: string;
  redirectChain: string[];
  elapsedMs: number;
  truncated: boolean;
}

type Mode = 'html' | 'robots' | 'status';

async function hop(input: string | URL, mode: Mode, signal: AbortSignal) {
  const { url, addresses } = await validateAndResolveUrl(input);
  signal.throwIfAborted();
  if (!isPublicPage(url)) throw new ScanError('BLOCKED_URL', 'Only public page paths without queries are allowed.');
  const secure = url.protocol === 'https:';
  const name = url.hostname.replace(/^\[|\]$/g, '');
  const res = await new Promise<http.IncomingMessage>((resolve, reject) => {
    (secure ? https : http).get({
      hostname: addresses[0], port: Number(url.port) || (secure ? 443 : 80),
      path: url.pathname + url.search, agent: false, signal,
      servername: isIP(name) ? '' : name,
      headers: { Host: url.host, 'User-Agent': 'ShipWatchBot/1.0 (+read-only site check)',
        'Accept-Encoding': 'identity' },
    }, resolve).on('error', reject);
  });
  const status = res.statusCode ?? 0;
  const headers = res.headers;
  const type = headers['content-type']?.split(';')[0].trim().toLowerCase();
  const read = mode === 'html' ? type === 'text/html' || type === 'application/xhtml+xml'
    : mode === 'robots' && type === 'text/plain';
  const chunks: Buffer[] = [];
  let size = 0;
  let truncated = false;
  try {
    if (read && !redirects.has(status)) {
      if (headers['content-encoding'] && headers['content-encoding'] !== 'identity') {
        throw new ScanError('FETCH_FAILED', 'Unsupported response encoding.');
      }
      for await (const chunk of res) {
        chunks.push(chunk.subarray(0, limit - size));
        size += chunk.length;
        if (size >= limit) { truncated = true; break; }
      }
    }
  } finally { res.destroy(); }
  return { status, headers, body: Buffer.concat(chunks).toString('utf8'), truncated, finalUrl: url.href };
}

export async function safeFetch(input: string | URL, mode: Mode = 'html', scanSignal?: AbortSignal): Promise<FetchResult> {
  const start = Date.now();
  const original = input;
  const redirectChain: string[] = [];
  for (;;) {
    const controller = new AbortController();
    const signal = scanSignal ? AbortSignal.any([scanSignal, controller.signal]) : controller.signal;
    const timer = setTimeout(() => controller.abort(), 8000);
    let onAbort: (() => void) | undefined;
    try {
      signal.throwIfAborted();
      // DNS lookups can outlive the request. Return promptly and let hop's
      // post-resolution abort check prevent a late socket connection.
      const interrupted = new Promise<never>((_, reject) => {
        onAbort = () => reject(signal.reason);
        signal.addEventListener('abort', onAbort, { once: true });
      });
      const result = await Promise.race([hop(input, mode, signal), interrupted]);
      if (!redirects.has(result.status) || !result.headers.location) {
        return { ...result, redirectChain, elapsedMs: Date.now() - start };
      }
      if (redirectChain.length >= 5) throw new ScanError('FETCH_FAILED', 'Too many redirects.');
      redirectChain.push(result.finalUrl);
      input = new URL(result.headers.location, result.finalUrl);
      // Do not let a sampled link or crawler file expand the scan to another host.
      if (mode !== 'html' && !isSameSite(original, input)) {
        throw new ScanError('BLOCKED_URL', 'Off-site resource redirect.');
      }
      if (!['http:', 'https:'].includes(input.protocol)) throw new ScanError('INVALID_URL', 'Unsupported redirect.');
    } catch (error) {
      if (signal.aborted) throw new ScanError('TIMEOUT', 'The site request timed out or was cancelled.');
      if (error instanceof ScanError) throw error;
      throw new ScanError('FETCH_FAILED', 'Could not read the site.');
    } finally {
      clearTimeout(timer);
      if (onAbort) signal.removeEventListener('abort', onAbort);
    }
  }
}
