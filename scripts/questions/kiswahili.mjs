// Puts the oldest answers that have no Kiswahili version into Kiswahili, a few a day, after the answers of the day are written.
import fs from "node:fs";
import { maintenanceRequest } from "../topics/maintenance-client.mjs";
import { stage } from "../workflows/outcome.mjs";

const MOST = Number(process.env.KISWAHILI_PER_RUN || 2), DAY_LIMIT = Number(process.env.KISWAHILI_PER_DAY || 6);
const note = (line) => { console.log(line); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + "\n"); };

/** One answer: every part translated, the faulty ones again, then read by the second model. Resolves to the lines. */
export async function translate(slug, request = maintenanceRequest) {
  const lines = {}, problems = {};
  for (let from = 0; from !== null;) { const r = await request("news-sw-draft", { slug, from }); Object.assign(lines, r.lines); Object.assign(problems, r.problems); from = r.next; }
  for (let round = 0; round < 3 && Object.keys(problems).length; round++) {
    const only = Object.keys(problems).map(Number), r = await request("news-sw-draft", { slug, only, why: problems });
    for (const i of only) if (r.lines[i] !== undefined) { lines[i] = r.lines[i]; if (r.problems[i]) problems[i] = r.problems[i]; else delete problems[i]; }
  }
  const left = Object.entries(problems);
  if (left.length) throw new Error(`held: part ${left[0][0]}: ${left[0][1]}`);
  // read, corrected, and read again until a reading finds almost nothing: only then is it good enough to publish
  let last = "";
  for (let reading = 0; reading < 3; reading++) {
    let changed = 0, read = 0; const unsure = [];
    for (let from = 0; from !== null;) {
      const r = await request("news-sw-check", { slug, from, lines });
      for (const [i, t] of Object.entries(r.better)) if (t !== lines[i]) { lines[i] = t; changed++; }
      unsure.push(...r.unsure); read += r.read; from = r.next;
    }
    if (!unsure.length && changed <= Math.max(1, read * 0.12)) return lines;
    last = unsure.length ? `${unsure.length} parts could not be corrected.` : `${changed} of ${read} parts were still wrong at reading ${reading + 1}.`;
  }
  throw new Error(`held: ${last}`);
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("questions/kiswahili.mjs")) {
  const run = stage("Kiswahili answers"), { waiting, done, today } = await maintenanceRequest("news-sw-list");
  note(`${done} answers are in Kiswahili, ${today} from the last 24 hours. ${waiting.length} are waiting.`);
  const room = Math.max(0, Math.min(MOST, DAY_LIMIT - today));
  let saved = 0;
  // the start moves with the hour, so one answer that cannot be translated does not stand in the way of the others
  const turn = waiting.length > 6 ? Math.floor(Date.now() / 3_600_000) % 3 : 0;
  for (const a of waiting.slice(turn, turn + room + 2)) {
    if (saved >= room) break;
    try {
      const r = await maintenanceRequest("news-sw-save", { slug: a.slug, lines: await translate(a.slug) });
      run.done(); if (r.saved) saved++;
      note(r.saved ? `Published https://www.ompathstudy.com/maswali/${r.slug}` : `Skipped: ${r.skipped}`);
    } catch (error) { const kind = run.miss(error); note(`Not published in Kiswahili, ${a.title}: ${String(error.message).slice(0, 220)} [${kind}]`); if (kind === "deferred") break; }
  }
  run.finish();
}
