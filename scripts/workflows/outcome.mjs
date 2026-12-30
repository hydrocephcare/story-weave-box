// How a scheduled content stage ends. A stage may only fail the run for a real fault
// (bad sign-in, broken request, crash). Two things are normal and must not turn the run red:
//   deferred: the AI providers are out of quota or too slow, so the item waits for the next run
//   held:     the independent review refused the draft, so nothing was published
import fs from "node:fs";

const BUSY = /AI_BUSY|quota|rate.?limit|\b429\b|\b408\b|\b50[234]\b|\b52\d\b|busy|timed? ?out|timeout|aborted|provider_unavailable|providers? (?:is|are|stayed) |No working Groq or Gemini|temporarily unavailable|gateway (?:is )?unavailable|daily_cap|already_generating|\bconflict\b/i;
const HELD = /\bheld\b|review_or_structure|structure_check_failed|independent_review_failed|deep_note_validation_failed|did not pass|did not meet|do(?:es)? not meet|too few (?:valid|usable)|not validated|thin topic page|summary not acceptable|(?:full|complete) topic page (?:needs|requires)|completeness gate/i;

/** "deferred", "held" or "failed" for an error or a message. */
export function classify(error) {
  const text = String(error?.message || error || "");
  if (/HTTP 40[0134]\b|identity|OIDC/i.test(text)) return "failed";
  if (HELD.test(text)) return "held";
  return BUSY.test(text) ? "deferred" : "failed";
}

/** Counts results, prints one line, tells GitHub the state and sets the exit code. */
export function stage(name) {
  const n = { done: 0, held: 0, deferred: 0, failed: 0 };
  return {
    counts: n,
    done() { n.done++; },
    miss(error) { const kind = classify(error); n[kind]++; return kind; },
    finish() {
      const state = n.failed ? "failure" : n.deferred && !n.done ? "deferred" : "success";
      const line = `${name}: ${n.done} done, ${n.held} held by review, ${n.deferred} waiting for AI capacity, ${n.failed} failed.`;
      console.log(line);
      if (process.env.GITHUB_ACTIONS === "true") {
        if (n.failed) console.log(`::error title=${name}::${line}`);
        else if (n.deferred) console.log(`::warning title=${name}::${line}`);
        if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- ${line}\n`);
        if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `state=${state}\n`);
      }
      if (n.failed) process.exitCode = 1;
      return state;
    },
  };
}
