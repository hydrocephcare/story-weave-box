// The jobs that write with AI share the same free allowances and the same database, so they take turns. Before a job starts writing it waits until every
// AI job that started earlier has finished. It never waits longer than --most=<minutes>, and a fault here never stops the job.
import { pathToFileURL } from "node:url";

export const WRITERS = ["topics-daily.yml", "blogs-polish.yml", "questions-desk.yml", "weekly-exams.yml", "zone-daily.yml", "fair-questions.yml"];
/** The AI jobs that started before this one and are still running. */
export const ahead = (runs, id) => (runs ?? []).filter((r) => r.status === "in_progress" && Number(r.id) < Number(id) && WRITERS.some((w) => String(r.path).split("@")[0].endsWith(`/${w}`)));

export async function waitTurn({ id, most, list, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), say = console.log }) {
  for (let minute = 0; ; minute += 2) {
    let before; try { before = ahead(await list(), id); } catch (e) { say(`The list of running jobs could not be read (${e.message}); going on.`); return minute; }
    if (!before.length) { say(minute ? `Waited ${minute} minutes for its turn.` : "No other AI job is running."); return minute; }
    if (minute >= most) { say(`Still running after ${most} minutes: ${before.map((r) => r.name).join(", ")}. Going on.`); return minute; }
    if (!minute) say(`Waiting for: ${before.map((r) => r.name).join(", ")}.`);
    await sleep(120_000);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: id, GH_TOKEN: token } = process.env;
  await waitTurn({ id, most: Number(process.argv.find((a) => a.startsWith("--most="))?.slice(7)) || 40, list: async () => {
    const r = await fetch(`https://api.github.com/repos/${repo}/actions/runs?status=in_progress&per_page=60`, { headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "wait-turn" }, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`); return (await r.json()).workflow_runs;
  } });
}
