// Writes one article and has it checked: draft, mend what the rules find, medical review, one correction, second review. Used by the news desk and the questions desk.
import { maintenanceRequest } from "../topics/maintenance-client.mjs";

/** Resolves to the finished report. Sets job.ready while a report that passed every rule waits for the medical reader. `accept` may refuse a review. */
export async function writeReport(job, { accept = () => {}, request = maintenanceRequest } = {}) {
  const { sources } = job, base = { title: job.title, kind: job.kind, section: job.section, ...(job.audience ? { audience: job.audience } : {}), sources };
  let { report, problems } = job.report ? { report: job.report, problems: [] } : await request("news-draft", base);
  // Missing parts are written on their own; anything else is corrected in the text.
  const short = (list) => list.some((p) => /words; at least|headed sections|section headed|"For medical students"/.test(p));
  let reworded = 0;
  const step = () => problems.some((p) => /^Too close/.test(p)) ? request("news-reword", { report, sources, last: ++reworded > 1 })
    : short(problems) && report.body ? request("news-grow", { kind: job.kind, report, sources })
    : request("news-draft", { ...base, ...(report.body ? { report, issues: problems } : {}) });
  const mend = async () => {
    for (let round = 0; problems.length && round < 5; round++) ({ report, problems } = await step());
    if (problems.length) throw new Error(`held: ${problems.join(" ")}`);
  };
  await mend();
  job.report = report; job.ready = true;
  let review = await request("news-check", { report, sources });
  job.ready = false;
  accept(review);
  if (review.issues.length) {
    ({ report, problems } = await request("news-draft", { ...base, report, issues: review.issues }));
    await mend();
    review = await request("news-check", { report, sources });
    if (review.issues.length) throw new Error(`held: ${review.issues[0]}`);
  }
  return report;
}
