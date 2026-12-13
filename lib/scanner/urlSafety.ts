import { resolve4, resolve6 } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';

export type ApiErrorCode = 'INVALID_URL' | 'BLOCKED_URL' | 'FETCH_FAILED' | 'TIMEOUT'
  | 'INVALID_REQUEST' | 'OWNERSHIP_REQUIRED' | 'RATE_LIMITED' | 'SCAN_FAILED';

export class ScanError extends Error {
  constructor(readonly code: ApiErrorCode, message: string) {
    super(message);
    this.name = 'ScanError';
  }
}

function invalid(): never {
  throw new ScanError('INVALID_URL', 'Enter a valid public HTTP or HTTPS URL.');
}
function blocked(): never {
  throw new ScanError('BLOCKED_URL', 'This destination is not allowed.');
}

const denied = new BlockList();
for (const range of [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16',
  '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24', '192.31.196.0/24',
  '192.52.193.0/24', '192.88.99.0/24', '192.168.0.0/16', '192.175.48.0/24',
  '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4',
  '168.63.129.16/32', // Azure platform virtual IP
  '2001::/23', '2001:db8::/32', '2002::/16', '3fff::/20', '2620:4f:8000::/48',
]) {
  const [ip, prefix] = range.split('/');
  denied.addSubnet(ip, Number(prefix), isIP(ip) === 6 ? 'ipv6' : 'ipv4');
}
const globalV6 = new BlockList();
// Allow only global unicast, excluding mapped IPv4, NAT64, local and multicast space.
globalV6.addSubnet('2000::', 3, 'ipv6');

function hostname(url: URL) {
  return url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
}

export function isSameSite(a: string | URL, b: string | URL): boolean {
  return hostname(new URL(a)) === hostname(new URL(b));
}

async function records(query: Promise<string[]>) {
  try { return await query; }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENODATA') return [];
    return invalid(); // Fail closed even if the other address family succeeded.
  }
}

// Conservative heuristic, not a way to prove that a route is public or side-effect free.
export function isPublicPage(url: URL): boolean {
  if (url.search || /%|;/.test(url.pathname)) return false;
  const sensitive = /\b(?:admin|api|private|internal|auth|account|dashboard|login|logout|sign-?in|sign-?out|checkout|cart|payments?|delete|remove|unsubscribe|reset|token)\b/i;
  return !sensitive.test(url.pathname) && !/(?:^|\/)\./.test(url.pathname);
}

export async function validateAndResolveUrl(input: string | URL) {
  const raw = String(input).trim();
  if (!raw || raw.length > 4096 || /[\s\\\p{Cc}]/u.test(raw)) invalid();
  if (/^[a-z][\w+.-]*:\/\//i.test(raw) && !/^https?:\/\//i.test(raw)) invalid();
  const value = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  const authority = value.split('/')[2]?.split(/[?#]/)[0];
  if (!authority || authority.includes('@') || authority.endsWith(':')) invalid();
  let url: URL;
  try { url = new URL(value); } catch { return invalid(); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
      || !['', '80', '443'].includes(url.port)) invalid();
  url.hash = '';
  const host = hostname(url);
  if (!isIP(host) && (!host.includes('.') || /(?:^|\.)(localhost|local|internal|lan|home|arpa|onion)$/.test(host))) blocked();
  const addresses = isIP(host) ? [host] : (await Promise.all([
    records(resolve4(host)), records(resolve6(host)),
  ])).flat();
  if (!addresses.length) invalid();
  for (const ip of addresses) {
    const family = isIP(ip);
    if (!family || (family === 6 && !globalV6.check(ip, 'ipv6'))
        || denied.check(ip, family === 6 ? 'ipv6' : 'ipv4')) blocked();
  }
  return { url, addresses };
}
