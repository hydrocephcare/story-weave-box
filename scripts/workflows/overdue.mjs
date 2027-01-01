// GitHub skips timed runs on busy days. The news desk runs all day, so it also looks whether another daily job missed its time and starts it once.
// Every job keeps its own daily limit and waits for its turn (wait-turn.mjs), so a late start never makes two writers work at once.
import { pathToFileURL } from "node:url";

/** The times (UTC) of the jobs that matter every day, and the smaller amounts a replacement run asks for. */
export const DAILY = {
  "questions-desk.yml": { at: ["05:00", "08:40", "12:50", "17:50"], inputs: { what: "answer" } },
  "topics-daily.yml": { at: ["02:00", "10:00", "15:00", "20:00"], inputs: { count: "50", review: "3", check: "5", mcqs: "8", flashcards: "1", year_units: "1" } },
  "next-desk.yml": { at: ["04:10", "13:40"], inputs: { what: "run" } },
  "blogs-polish.yml": { at: ["06:30", "14:00", "19:10"], inputs: { count: "40" } },
};
const MINUTE = 60_000, LATE = 75 * MINUTE, TOO_OLD = 300 * MINUTE;

/** The latest time that passed 75 minutes to five hours ago without any run since. Null when nothing was missed. */
export function missed(at, runs, now = Date.now()) {
  const day = new Date(now).toISOString().slice(0, 10), today = at.map((t) => Date.parse(`${day}T${t}:00Z`));
  const slot = Math.max(...[...today, ...today.map((t) => t - 86_400_000)].filter((t) => t <= now - LATE));
  if (now - slot > TOO_OLD) return null;
  if ((runs ?? []).some((r) => r.status !== "completed" || Date.parse(r.created_at) >= slot)) return null;
  return slot;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_REPOSITORY: repo, GH_TOKEN: token } = process.env;
  const call = (path, body) => fetch(`https://api.github.com/repos/${repo}/actions/workflows/${path}`, { method: body ? "POST" : "GET", body: body && JSON.stringify(body), headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "overdue" }, signal: AbortSignal.timeout(20_000) });
  for (const [file, job] of Object.entries(DAILY)) {
    try {
      const r = await call(`${file}/runs?per_page=10`); if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const slot = missed(job.at, (await r.json()).workflow_runs);
      if (!slot) { console.log(`${file}: on time.`); continue; }
      const start = await call(`${file}/dispatches`, { ref: "main", inputs: job.inputs });
      console.log(`${file}: missed ${new Date(slot).toISOString().slice(11, 16)} UTC, ${start.ok ? "started now" : `could not start (HTTP ${start.status})`}.`);
    } catch (e) { console.log(`${file}: could not be checked (${e.message}).`); }
  }
}
