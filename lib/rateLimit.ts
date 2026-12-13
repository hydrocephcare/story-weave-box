// Per process only: resets on restart and is not enough for public production.
// Use a shared atomic store and a trusted ingress IP identity before scaling.
const hour = 60 * 60 * 1000;
const maxClients = 10_000;
const maxActive = 4;
const maxPerClient = 2;
const history = new Map<string, number[]>();
const active = new Map<string, number>();
let totalActive = 0;
let nextCleanup = 0;

// Returns zero when a request was admitted, otherwise seconds until retry.
function takeQuota(ip: string, now: number): number {
  const cutoff = now - hour;
  if (now >= nextCleanup) {
    for (const [key, times] of history) {
      if (times[times.length - 1] <= cutoff) history.delete(key);
    }
    nextCleanup = now + 60_000;
  }
  // Never evict a live quota just to make room for a new identity.
  if (!history.has(ip) && history.size >= maxClients) return 60;
  const recent = (history.get(ip) ?? []).filter(time => time > cutoff);
  if (recent.length >= 10) return Math.ceil((recent[0] - cutoff) / 1000);
  history.set(ip, [...recent, now]);
  return 0;
}

export function allowScan(ip: string, now = Date.now()): boolean {
  return takeQuota(ip, now) === 0;
}

type Admission = { allowed: true; release: () => void }
  | { allowed: false; retryAfter: number; message: string };

// Check and reserve synchronously. Busy requests never consume hourly quota
// or queue work that might outlive the HTTP request.
export function acquireScan(ip: string): Admission {
  const count = active.get(ip) ?? 0;
  if (totalActive >= maxActive || count >= maxPerClient) {
    return { allowed: false, retryAfter: 5, message: 'Scanner busy. Try again shortly.' };
  }
  const retryAfter = takeQuota(ip, Date.now());
  if (retryAfter) {
    return { allowed: false, retryAfter, message: 'Scan limit reached. Try again later.' };
  }
  totalActive++;
  active.set(ip, count + 1);
  let released = false;
  return {
    allowed: true,
    release() {
      if (released) return;
      released = true;
      totalActive--;
      const remaining = (active.get(ip) ?? 1) - 1;
      if (remaining) active.set(ip, remaining);
      else active.delete(ip);
    },
  };
}
