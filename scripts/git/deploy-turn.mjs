// Every commit on main builds the whole site, and the free plan allows 500 builds a month. The daily jobs save many times a day, so most of their commits tell
// Cloudflare to wait; the first one saved ten hours after the last build takes everything before it along. News, questions and opportunities live in the
// database and are not delayed by this.
export const WAIT = "[CF-Pages-Skip]";
export const HOURS = 10;

/** The message for a daily job's commit. `log` is the history of main, newest first: "<unix seconds> <whole message>", each ended by a zero byte.
 * Cloudflare skips a commit that has the marker anywhere, also in the notes that a merge copies from its branch. */
export function deployMessage(message, log, now = Date.now()) {
  const built = String(log ?? "").split("\0").map((l) => /^(\d{9,}) ([\s\S]*)$/.exec(l.trim())).find((m) => m && !m[2].toLowerCase().includes(WAIT.toLowerCase()));
  return built && now - Number(built[1]) * 1000 < HOURS * 3_600_000 ? `${WAIT} ${message}` : message;
}
