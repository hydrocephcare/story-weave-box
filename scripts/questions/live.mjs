// What people ask right now. Four free public lists are read before each round:
//   WHO Disease Outbreak News and the epidemic updates of ECDC say which outbreaks are going on,
//   the day's most read Wikipedia articles say which illness is suddenly on everybody's mind,
//   the suggestions of Google's search field (for Kenya) give the wording that patients, students and clinicians really type.
// The reading is at the end; everything above it works without a network and is tested with saved examples.
import { plainName } from "../topics/wanted.mjs";

const DAY = 86_400_000;
/** "Ebola disease caused by Bundibugyo virus- Democratic Republic of the Congo" is about ebola. */
export function outbreakName(title) {
  return plainName(String(title).replace(/&#0?39;/g, "'").replace(/^(?:epidemiological )?update\b[^:]*:\s*/i, "").replace(/\([^)]*\)/g, " ").split(/\s*[-\u2013\u2014:]\s*(?=[A-Z])|\s+-\s*|:|,/)[0]
    .replace(/\b(?:caused by|in|associated with|worldwide|multi-?country|outbreaks?|overview|cases? of|imported|spread of|infection|situation|update|ongoing|global|clade)\b.*$/i, " ")).replace(/ (?:virus )?disease$/, "").trim();
}
export const readWho = (json, now = Date.now()) => (json?.value ?? []).filter((x) => now - Date.parse(x.PublicationDate) < 45 * DAY).map((x) => ({ title: String(x.Title), url: `https://www.who.int/emergencies/disease-outbreak-news/item/${x.UrlName}`, weight: now - Date.parse(x.PublicationDate) < 15 * DAY ? 1.6 : 1.1 }));
export const readEcdc = (xml, now = Date.now()) => [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, x]) => ({ title: /<title>([\s\S]*?)<\/title>/.exec(x)?.[1] ?? "", at: Date.parse(/<pubDate>([\s\S]*?)<\/pubDate>/.exec(x)?.[1] ?? "") })).filter((x) => now - x.at < 45 * DAY).map(({ title }) => ({ title, weight: 0.9 }));
/** The day's 1,000 most read articles, as plain names with their place. */
export const readTopArticles = (json) => new Map((json?.items?.[0]?.articles ?? []).map((a) => [plainName(String(a.article).replace(/_/g, " ").replace(/\([^)]*\)/g, "")), a.rank]));

/** Words that stand in every second headline and name no illness of their own. */
const TOO_WIDE = new Set("fever pain cancer cough infection stress headache allergy bleeding injury burns shock poisoning disease virus death pregnancy weight loss childbirth".split(" "));
/** Names of places and people keep their capital in a sentence: "nipah virus" is written "Nipah virus". */
export const properName = (name) => name.replace(/\b(ebola|nipah|marburg|lassa|zika|hendra|andes|middle east|rift valley|west nile|crimean congo|japanese|oropouche|guillain|barre)\b/gi, (w) => w.replace(/\b[a-z]/g, (c) => c.toUpperCase())).replace(/^influenza a\b/, "influenza A");
/** Illnesses that are in the news now: Map(plain name, { weight, url }). `names` are the subjects we can write about; an outbreak WHO names counts even if we have no page of it. */
export function currentIllnesses({ who = [], ecdc = [], top = new Map(), headlines = [], names = [] }) {
  const out = new Map(), known = [...new Set(names.map(plainName))].filter((n) => n.length > 3 && !TOO_WIDE.has(n));
  const add = (n, weight, url = "") => { const had = out.get(n); out.set(n, { weight: Math.min(2.6, (had?.weight ?? 0) + weight), url: had?.url || url }); };
  for (const x of [...who, ...ecdc]) {
    const t = ` ${plainName(x.title)} `, own = outbreakName(x.title), hits = known.filter((n) => t.includes(` ${n} `)).sort((a, b) => b.length - a.length);
    if (hits.length) add(hits[0], x.weight, x.url); else if (own.length > 3 && own.split(" ").length <= 5 && !/^who\b|diseases$|^[a-z]+ [a-z]$/.test(own)) add(own, x.weight, x.url);
  }
  for (const n of known) if (top.has(n)) add(n, 1.5);
  const said = new Map(); for (const h of headlines) { const t = ` ${plainName(h)} `; for (const n of known) if (t.includes(` ${n} `)) said.set(n, (said.get(n) ?? 0) + 1); }
  for (const [n, c] of said) add(n, Math.min(1.2, 0.5 + 0.25 * c));
  return out;
}

// Not questions for a health page: files, other sites, jokes, other places, and anything that asks how to harm.
const NO = /\b(pdf|ppt|slideshare|ncbi|statpearls|quizlet|reddit|quora|youtube|wikipedia|webmd|medscape|geeky|osmosis|amboss|uptodate|images?|pictures?|photos?|video|meme|joke|song|movie|series|game|crossword|hindi|urdu|tamil|tagalog|marathi|bengali|near me|price|cost|buy|for sale|jobs?|salary|dogs?|cats?|horses?|cattle|goats?|poultry|chickens?|pigs?|fake|suicide|kill|overdose|poison someone|abort\w*|mcqs?|icd|code|nursing care plan|essay|assignment|celebrit\w*|stroke order|in japanese|kanji|spell\w*|pronounce\w*|meaning of name|trump|20\d\d)\b/i;
const START = /^(what|why|how|can|could|is|are|does|do|when|who|which|should|will)\b/;
const MEDIC = /\b(managed|pathophysiology|classified|classification|diagnosed|first-line|differential|investigations?|mechanism|complications|staging|criteria|interpret\w*|histology|aetiology|prognosis|pathogenesis|difference between)\b/i;

/** One line of Google's suggestions as { q, group }, or null when it is not a question we answer. `name` is the illness it must be about, as written in a sentence. */
export function suggestionToQuestion(line, name) {
  const t = String(line).toLowerCase().replace(/[?.!]+$/, "").replace(/\s+/g, " ").trim(), n = name.toLowerCase(), k = plainName(name);
  if (!/^[a-z0-9 ,'()\-/]+$/.test(t) || t.length > 80 || NO.test(t) || !` ${plainName(t)} `.includes(` ${k} `)) return null;
  const put = (s) => { let x = s.replace(/\s+/g, " ").trim(); const at = x.toLowerCase().indexOf(n); if (at >= 0) x = x.slice(0, at) + name + x.slice(at + n.length); x = x.replace(/\b(hiv|aids|drc|covid|mers|sars|tb|dna|rna|ecg|copd|dvt|uti|pcos|ards|dka|aki|ckd|who)\b/gi, (w) => w.toUpperCase()).replace(/\bi\b/g, "I"); return x[0].toUpperCase() + x.slice(1) + "?"; };
  const made = (q) => { const text = put(q); return { q: text, group: MEDIC.test(text) ? "medics" : /symptom|sign|feel|look like/i.test(text) ? "signs" : /treat|cure|medicine|drug|remed|get rid|relie/i.test(text) ? "treat" : /prevent|avoid|vaccin/i.test(text) ? "prevent" : "what" }; };
  const words = t.split(" ").length;
  let m;
  if (/^how to\b/.test(t)) return (m = /^how to (prevent|treat|manage|diagnose|cure|reduce|avoid|stop|control|test for|check for|recognise|recognize|relieve|get rid of) (.+)$/.exec(t)) ? made(`how do you ${m[1]} ${m[2]}`) : null;
  if (START.test(t)) return words >= 4 ? made(t) : null;
  const be = (x) => (/s$/.test(x) && !/(?:ss|is|us|mumps|measles|rabies|scabies|diabetes|herpes|shingles|tetanus|rickets)$/.test(x) ? "are" : "is");
  if ((m = /^differen(?:ce|ces|tiate|tiation) (?:between|of) (.+?) (?:and|from) (.+?)(?: table| chart)?$/.exec(t)) || (m = /^(.+?) (?:vs|versus) (.+?)(?: table| chart)?$/.exec(t))) return m[1] !== m[2] && !/\b(?:vs|versus)\b/.test(m[2]) ? made(`what is the difference between ${m[1]} and ${m[2]}`) : null;
  if ((m = /^(?:medical |nursing |clinical )?management of (.+)$/.exec(t))) { const [, a, rest = ""] = /^(.*?)( (?:in|during|with|after) .+)?$/.exec(m[1]); return made(`how ${be(a)} ${a} managed${rest}`); }
  if ((m = /^(?:diagnosis of (.+)|(.+) diagnosis)$/.exec(t))) return made(`how ${be(m[1] ?? m[2])} ${m[1] ?? m[2]} diagnosed`);
  if ((m = /^(pathophysiology|pathogenesis|classification|prognosis|aetiology|differential diagnosis) of (.+)$/.exec(t)) || ((m = /^(.+) (pathophysiology|pathogenesis|classification|prognosis|differential diagnosis)$/.exec(t)) && (m = [m[0], m[2], m[1]]))) return made(`what is the ${m[1]} of ${m[2]}`);
  if ((m = /^(complications|investigations|causes|symptoms|signs and symptoms|risk factors|side effects) (?:of|for) (.+)$/.exec(t)) || ((m = /^(.+) (complications|investigations|causes|symptoms|risk factors)$/.exec(t)) && (m = [m[0], m[2], m[1]]))) return made(m[1] === "investigations" ? `what investigations are done for ${m[2]}` : `what are the ${m[1]} of ${m[2]}`);
  if ((m = /^first[ -]line (?:treatment|drug|management) (?:for|of) (.+)$/.exec(t))) return made(`what is the first-line treatment for ${m[1]}`);
  if ((m = /^(.+) in (pregnancy|children|adults|newborns|infants)$/.exec(t)) && plainName(m[1]) === k) return made(`what are the signs of ${m[1]} in ${m[2]}`);
  return null;
}
/** What is typed into the search field for one illness: as a patient, then as a student or clinician. */
export const seedsFor = (name) => [name, `why is ${name}`, `can ${name}`, `how to ${name}`, `management of ${name}`, `difference between ${name} and`, `${name} diagnosis`, `pathophysiology of ${name}`];
/** Which subjects are looked up this time: all that are in the news, then a few of the most read, others each round. */
export function subjectsNow(hot, popular, now = Date.now(), most = 14) {
  const first = [...hot].sort((a, b) => b[1].weight - a[1].weight).map(([n]) => n).slice(0, 8), rest = popular.filter((n) => !first.includes(plainName(n))), room = most - first.length;
  const at = rest.length ? (Math.floor(now / (4 * 3_600_000)) * room) % rest.length : 0;
  return [...first, ...rest.slice(at, at + room), ...rest.slice(0, Math.max(0, at + room - rest.length))].slice(0, most);
}

const UA = { "user-agent": "Mozilla/5.0 (compatible; HealthQuestions/1.0)" };
const ask = async (url) => { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); };
const quiet = (p, fallback) => p.catch(() => fallback);
const dayPath = (n) => new Date(Date.now() - n * DAY).toISOString().slice(0, 10).replace(/-/g, "/");

export async function readLive() {
  const [who, ecdc, top] = await Promise.all([
    quiet(ask("https://www.who.int/api/news/diseaseoutbreaknews?$orderby=PublicationDate%20desc&$top=15&$select=Title,PublicationDate,UrlName").then((t) => readWho(JSON.parse(t))), []),
    quiet(ask("https://www.ecdc.europa.eu/en/taxonomy/term/1310/feed").then((t) => readEcdc(t)), []),
    quiet(ask(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/${dayPath(1)}`).catch(() => ask(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/${dayPath(2)}`)).then((t) => readTopArticles(JSON.parse(t))), new Map()),
  ]);
  return { who, ecdc, top };
}
/** The questions Google suggests for these subjects: [{ q, group, about, place }]. Slow on purpose, and it stops at the first refusal. */
export async function readSuggestions(subjects, inSentence = (x) => x) {
  const out = [];
  for (const about of subjects) for (const seed of seedsFor(about)) {
    let lines;
    try { lines = JSON.parse(await ask(`https://suggestqueries.google.com/complete/search?${new URLSearchParams({ client: "firefox", hl: "en", gl: "ke", q: seed })}`))[1] ?? []; } catch { return out; }
    lines.forEach((line, place) => { const x = suggestionToQuestion(line, inSentence(about)); if (x) out.push({ ...x, about: plainName(about), place }); });
    await new Promise((r) => setTimeout(r, 350));
  }
  return out;
}
/** Open reviews for a clinical question: the summaries of recent free articles that may be reused (CC BY). */
export async function readReviews(about) {
  const query = `TITLE:"${about}" AND OPEN_ACCESS:y AND LICENSE:"cc by" AND PUB_TYPE:review AND FIRST_PDATE:[${new Date().getFullYear() - 8}-01-01 TO 3000-01-01]`;
  const found = await quiet(ask(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?${new URLSearchParams({ query, format: "json", resultType: "core", pageSize: "8", sort: "CITED desc" })}`).then(JSON.parse), null);
  return (found?.resultList?.result ?? []).filter((r) => r.pmcid && String(r.abstractText || "").length > 700).slice(0, 2)
    .map((r) => ({ name: `${r.journalInfo?.journal?.title || "Europe PMC"}, ${r.pubYear}`, url: `https://europepmc.org/article/PMC/${r.pmcid}`, title: r.title, text: String(r.abstractText).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), official: false }));
}
