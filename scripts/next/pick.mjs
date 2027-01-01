// Chooses what the OmpathPulse desk reads. No network here, so all of it is tested with saved examples.
import { BLOCKED, linkKey } from "../../api/_lib/nextDesk.js";
// pages that are always there (registers, licences, committees), and things of an earlier year
const STANDING = /\b(search registers?|registers? of|indexing|licen[sc]e|licensing|registration (?:of|department|&)|internship documents|awards? committee|accredited|strike|donate blood|upcoming events|events (?:&|library|congresses)|community outreach|undergraduate training|return.to.work|welcomes|hosts|strengthens)\b/i;
/** Every year in the words is over. */
export const past = (text, year = new Date().getFullYear()) => { const y = [...String(text).matchAll(/\b20[12]\d\b/g)].map((m) => Number(m[0])); return y.length > 0 && Math.max(...y) < year; };
const plain = (s) => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;|&#8217;|&rsquo;/g, "'").replace(/&nbsp;|&#160;/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();
const HEALTH = /\b(health|medic|nurs|pharma|clinic|hospital|disease|biomed|epidemi|cancer|surg|doctor|dent(?:al|ist)|laborator|nutrition|physio|radiolog|midwi|malaria|hiv|tubercul|vaccin|mental|life sciences?|biolog|bioethic|genom|patient|who\b|one health|obstet|gyna?ecolog|paediatr|pediatr|anaesth|anesth|ophthalm|psychiat|orthop|cardio|oncolog|scientific congress|scientific conference)/i;
/** Words of something that is open now, and words of a story about something that already happened. */
const OPEN = /\b(call for (?:abstracts?|applications?|papers|proposals|nominations|entries|submissions)|apply (?:now|by|for|to)|applications? (?:are |is |now )*open|(?:registration|abstract submission) (?:is |now )*open|deadline|vacanc(?:y|ies)|early.?bird|fully.funded)\b/i;
const STORY = /^why\b|\b(sensiti[sz]es|commissions|puts|spotlight|celebrates?|launche[sd]|urges?|concludes?|graduates \d+|trains \d+|partners? call|calls (?:on|for) (?!abstracts?|applications?|papers|proposals|nominations|entries|submissions)|calls? for action|belongs|signs?|donates?|media release|dates to be confirmed|gets new|hands over|marks|joins)\b/i;
const CALL = /\b(call|appl(?:y|ication)|conference|congress|symposium|summit|hackathon|scholarship|fellowship|bursar|internship|vacanc|locum|recruit|competition|essay|award|prize|grant|exchange|elective|workshop|training|course|webinar|abstract|registration|register|volunteer|camp\b|outreach|event|studentship|mentorship)/i;
const FOR_ALL = /\b(students?|undergraduate|youth|young|women|graduates?|masters?|ph\.?d|scholarships?|fully.funded|ai\b|artificial intelligence|climate|leadership|research)/i;
const NOT = /\b(winners?|awarded|congratulat|results|shortlist|tender|supply of|procurement|obituar|how to (?:write|get)|best \d+|top \d+|\d+ (?:best|top|fully)|closed|past papers|admission list|fee structure|timetable|login|privacy|cookie|architect|agricultur|journalis|film|music|fashion|football|oil and gas|petroleum|accounting|law students)\b/i;

/** The links of a page with their words. */
export function linksOf(html, base) {
  const out = new Map();
  for (const m of String(html).replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, " ").matchAll(/<a\b[^>]*?href\s*=\s*["']([^"'#]+)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let url; try { url = new URL(m[1].replace(/&amp;/g, "&").trim(), base); } catch { continue; }
    if (!/^https?:$/.test(url.protocol) || /\.(?:jpe?g|png|gif|svg|webp|zip|docx?)$/i.test(url.pathname) || /(?:facebook|twitter|x|instagram|linkedin|pinterest|whatsapp|t|telegram|youtube)\.(?:com|me)$/i.test(url.hostname)) continue;
    const text = plain(m[2]).slice(0, 160), old = out.get(url.href); if (!old || text.length > old.text.length) out.set(url.href, { url: url.href, text });
  }
  return [...out.values()];
}
/** New calls on an organiser's page. */
export function callsOn(html, source) {
  return linksOf(html, source.url).filter((l) => l.text.length > 14 && CALL.test(l.text) && !/\.pdf$/i.test(new URL(l.url).pathname) && linkKey(l.url) !== linkKey(source.url)).map((l) => ({ title: l.text, url: l.url, text: "", time: 0, source: source.id, name: source.name, official: source.official === true, country: source.country }));
}
export function worth(i) {
  const t = `${i.title} ${i.text.slice(0, 400)}`; let n = 0;
  if (HEALTH.test(i.title)) n += 40; else if (HEALTH.test(t)) n += 18;
  if (i.official) n += 14;
  if (i.country === "KE" || /\bkenya|nairobi|east africa/i.test(t)) n += 22; else if (/\bafrica/i.test(t)) n += 8;
  if (FOR_ALL.test(i.title)) n += 10;
  if (i.title.includes(String(new Date().getFullYear())) || i.title.includes(String(new Date().getFullYear() + 1))) n += 16;
  if (OPEN.test(t)) n += 22;
  if (STORY.test(i.title)) n -= 70;
  return n;
}
/** What to read now, most useful first, at most `most` in all and three from one site, so that one busy site never fills the day. */
export function choose(items, known, { now = Date.now(), days = 12, most = 14, least = 26 } = {}) {
  const have = new Set(known), seen = new Set(), from = new Map();
  return items.filter((i) => { const k = linkKey(i.url); if (!k || have.has(k) || seen.has(k) || BLOCKED.test(k)) return false; seen.add(k); return CALL.test(i.title) && !NOT.test(i.title) && !STANDING.test(i.title) && !past(`${i.title} ${i.url}`, new Date(now).getFullYear()) && (!i.time || now - i.time < days * 86_400_000); })
    .map((i) => ({ ...i, score: worth(i) })).filter((i) => i.score >= least).sort((a, b) => b.score - a.score || b.time - a.time)
    .filter((i) => { const n = (from.get(i.source) ?? 0) + 1; from.set(i.source, n); return n <= 3; }).slice(0, most);
}
/** The organiser's page behind an article of a site that collects calls. */
export function officialLink(links, articleUrl) {
  const host = (u) => new URL(u).hostname.replace(/^www\./, ""), own = host(articleUrl);
  return links.find((l) => host(l.url) !== own && !BLOCKED.test(l.url) && /\b(official|apply|application|visit|website|register|more information|webpage|click here)\b/i.test(l.text)) ?? null;
}
export const saysClosed = (text) => /\b(?:(?<!abstract |abstracts )(?:applications?|registration|submissions?|call|entries|nominations?) (?:is |are |has |have )?(?:now )?(?:been )?closed|(?:has|have) been (?:cancell?ed|postponed)|no longer accepting)\b/i.test(text);
