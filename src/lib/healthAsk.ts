import { readSigns, SIGNS, signOf } from "@/health/signs.js";
import { shortName } from "@/health/signPages.js";
import { listOf } from "@/health/think.js";

type Cause = { name: string; what: string; clue: string; tests: string; plan: string };
async function assist(body: Record<string, unknown>): Promise<string> {
  const r = await fetch("/api/story-assist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(40_000) });
  const data = (await r.json().catch(() => ({}))) as { text?: string; error?: string; message?: string };
  if (!r.ok || !data.text) throw new Error(r.status === 429 ? "Many people are asking right now. Please try again in a little while." : "No answer came back. Please try again in a moment.");
  return data.text;
}
/** A free question about the result. Only the symptoms, our own text about the causes and the question are sent: no name, no place, nothing that says who asks. */
export function askAbout(question: string, asked: { yes: string[]; no: string[] }, causes: Cause[]) {
  const facts = causes.slice(0, 6).map((c) => `${c.name}: ${c.what} ${c.clue} Tests: ${c.tests} Treatment: ${c.plan}`).join("\n");
  return assist({ mode: "health", question: question.slice(0, 300), text: `Has: ${listOf(asked.yes.map(shortName))}. ${asked.no.length ? `Does not have: ${listOf(asked.no.map(shortName))}.` : ""}\n${facts}`.slice(0, 5000) });
}
/** Words our own reader did not understand are turned into symptoms it knows. An empty list when that fails too. */
export async function understand(text: string): Promise<string[]> {
  try {
    const list = (SIGNS as unknown as { id: string }[]).map((s) => `${s.id}=${shortName(s.id)}`).join("; ");
    const got = await assist({ mode: "signs", question: text.slice(0, 300), text: list });
    return got.split(/[^a-z]+/).filter((id) => signOf[id]).slice(0, 8);
  } catch { return []; }
}
export { readSigns };
