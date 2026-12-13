import { isIP } from 'node:net';
import { allowScan } from '../../../lib/rateLimit';
import { runScan, type ApiError, type ApiErrorCode } from '../../../lib/scanner';
import { ScanError } from '../../../lib/scanner/urlSafety';

export const runtime = 'nodejs';
export const maxDuration = 90;
const maxBodyBytes = 16 * 1024;
const headers = { 'Cache-Control': 'no-store' };

// The transport may omit Content-Length (e.g. chunked uploads). Bound the
// actual bytes before parsing JSON, including multi-byte UTF-8 characters.
async function readBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const bytes = new Uint8Array(maxBodyBytes);
  let size = 0;
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]);
  signal.addEventListener('abort', cancel, { once: true });
  try {
    if (signal.aborted) return null;
    for (;;) {
      const { done, value } = await reader.read();
      if (signal.aborted) return null;
      if (done) break;
      if (size + value.byteLength > maxBodyBytes) {
        cancel();
        return null;
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)));
  } catch {
    return null;
  } finally {
    signal.removeEventListener('abort', cancel);
    reader.releaseLock();
  }
}

const statuses: Record<ApiErrorCode, number> = {
  INVALID_URL: 400, INVALID_REQUEST: 400, BLOCKED_URL: 403, OWNERSHIP_REQUIRED: 403,
  RATE_LIMITED: 429, TIMEOUT: 504, FETCH_FAILED: 502, SCAN_FAILED: 500,
};
function failure(code: ApiErrorCode, message: string) {
  return Response.json({ code, message } satisfies ApiError, { status: statuses[code], headers });
}

function clientIp(request: Request) {
  // Only enable behind an ingress that overwrites X-Real-IP. Otherwise share a
  // conservative fallback bucket rather than trusting client-supplied headers.
  const ip = process.env.SCAN_TRUST_PROXY === '1' ? request.headers.get('x-real-ip') : null;
  if (!ip || !isIP(ip) || ip.includes('%')) return 'unknown';
  return isIP(ip) === 6 ? new URL(`http://[${ip}]`).hostname : ip;
}

export async function POST(request: Request) {
  try {
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')
        || Number(request.headers.get('content-length')) > maxBodyBytes) {
      return failure('INVALID_REQUEST', 'Send a small JSON request.');
    }
    const body = await readBody(request);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return failure('INVALID_REQUEST', 'Expected a JSON object of at most 16 KiB.');
    }
    if (!('ownershipConfirmed' in body) || body.ownershipConfirmed !== true) {
      return failure('OWNERSHIP_REQUIRED', 'Confirm that you own or manage this site.');
    }
    if (!('url' in body) || typeof body.url !== 'string' || !body.url.trim() || body.url.length > 4096
        || !('platform' in body) || typeof body.platform !== 'string'
        || !/^[\p{L}\p{N}][\p{L}\p{N} ._+()-]{0,63}$/u.test(body.platform.trim())) {
      return failure('INVALID_REQUEST', 'Provide a URL and a builder platform name.');
    }
    if (!allowScan(clientIp(request))) return failure('RATE_LIMITED', 'Scan limit reached. Try again later.');
    const report = await runScan({
      url: body.url.trim(), platform: body.platform.trim(), ownershipConfirmed: true,
    }, request.signal);
    return Response.json(report, { headers });
  } catch (error) {
    if (error instanceof ScanError) return failure(error.code, error.message);
    return failure('SCAN_FAILED', 'Unable to complete the scan.');
  }
}
