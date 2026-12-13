import type { IncomingMessage, ServerResponse } from 'node:http';
import { PassThrough, Readable } from 'node:stream';
import { POST } from '../app/api/scan/route';
import type { ApiError } from '../lib/scanner';

// Leave disabled on public hosts until egress restrictions and abuse controls
// are in place. The local development script only listens on loopback.
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  function fail(status: number, code: ApiError['code'], message: string) {
    res.statusCode = status;
    res.end(JSON.stringify({ code, message }));
  }
  if (req.url?.split('?')[0] !== '/api/scan') return fail(404, 'INVALID_REQUEST', 'Unknown endpoint.');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return fail(405, 'INVALID_REQUEST', 'Use POST for this endpoint.');
  }
  if (process.env.SCAN_ENABLED !== '1') return fail(503, 'SCAN_FAILED', 'Scanning is disabled.');

  const controller = new AbortController();
  const cancel = () => controller.abort();
  req.once('aborted', cancel);
  res.once('close', cancel);
  // Isolate cancellation of an oversized body from the socket used for the 400 response.
  const stream = new PassThrough();
  try {
    const headers = new Headers();
    for (const name of ['content-type', 'content-length', 'x-real-ip']) {
      const value = req.headers[name];
      if (typeof value === 'string') headers.set(name, value);
    }
    req.pipe(stream);
    const init: RequestInit & { duplex: 'half' } = {
      method: 'POST', headers, signal: controller.signal, duplex: 'half',
      body: Readable.toWeb(stream) as ReadableStream<Uint8Array>,
    };
    const response = await POST(new Request('http://localhost/api/scan', init));
    if (res.destroyed) return;
    res.statusCode = response.status;
    response.headers.forEach((value, key) => res.setHeader(key, value));
    res.end(await response.text());
  } catch {
    if (!res.destroyed && !res.headersSent) fail(500, 'SCAN_FAILED', 'Unable to complete the scan.');
  } finally {
    req.off('aborted', cancel);
    res.off('close', cancel);
    req.unpipe(stream);
    stream.destroy();
    req.resume();
  }
}
