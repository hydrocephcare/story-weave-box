// Per process only: resets on restart and is not enough for public production.
// Use a shared atomic store and a trusted ingress IP identity before scaling.
const history = new Map<string, number[]>();
const hour = 60 * 60 * 1000;
let nextCleanup = 0;

export function allowScan(ip: string, now = Date.now()): boolean {
  const cutoff = now - hour;
  if (now >= nextCleanup) {
    for (const [key, times] of history) {
      if (times[times.length - 1] <= cutoff) history.delete(key);
    }
    nextCleanup = now + 60_000;
  }
  const recent = (history.get(ip) ?? []).filter(time => time > cutoff);
  if (recent.length >= 10) return false;
  history.set(ip, [...recent, now]);
  return true;
}
