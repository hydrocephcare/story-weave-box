// Chooses which question to answer next. No network here, so all of it is tested with saved examples.
//
// A question scores by how many people read about its subject on Wikipedia, by the wording people use most (what are the symptoms, what causes ...), by searches on
// this site, and by Google's own list of what is searched for today. A subject that already has answers steps back, so that the page covers many
// illnesses instead of one illness in every wording. Each question is answered once.
import { plainName, subjectOf } from "../topics/wanted.mjs";

/** The usual questions about an illness, with how often people word it that way compared with the others. */
export const SHAPES = [
  { group: "signs", weight: 1, ask: (x) => `What are the symptoms of ${x.name}?` },
  { group: "what", weight: 0.97, ask: (x) => `What causes ${x.name}?` },
  { group: "what", weight: 0.95, ask: (x) => `What ${x.many ? "are" : "is"} ${x.name}?` },
  { group: "treat", weight: 0.9, ask: (x) => `How ${x.many ? "are" : "is"} ${x.name} treated?` },
  { group: "prevent", weight: 0.7, ask: (x) => `How can ${x.name} be prevented?` },
  { group: "medics", weight: 0.93, ask: (x) => `How ${x.many ? "are" : "is"} ${x.name} managed?` },
  { group: "medics", weight: 0.88, ask: (x) => `What is the pathophysiology of ${x.name}?` },
  { group: "medics", weight: 0.86, ask: (x) => `How ${x.many ? "are" : "is"} ${x.name} diagnosed?` },
];
const ILLNESS = new Set(["Medicine", "Pathology", "Public health", "Paediatrics", "Surgery", "Obstetrics & gynaecology", "Psychiatry", "Microbiology & immunology"]);
// Names that end like an illness, or are one. Lectures, tests, operations and bacteria do not make questions that the public asks in these words.
const IS_ILLNESS = /(?:disease|disorder|syndrome|fever|cancer|infection|deficiency|failure|poisoning|pain|ulcer|stones?|attack|bleeding|shock|allergy|injury)$|(?:itis|osis|emia|aemia|oma|opathy|algia|pnea|pnoea|uria|plegia|rrhea|rrhoea|phobia|sclerosis|trophy)$|^(?:asthma|malaria|cholera|measles|mumps|rubella|polio|rabies|tetanus|diphtheria|leprosy|plague|gout|stroke|autism|epilepsy|dementia|depression|anxiety|schizophrenia|migraine|eczema|psoriasis|vitiligo|scabies|acne|obesity|diabetes|hypertension|jaundice|hernia|cataract|glaucoma|croup|colic|sepsis|influenza|syphilis|gonorrhea|chlamydia|herpes|hiv|aids|ebola|mpox|dengue|typhoid|anthrax|lupus|goit(?:er|re)|hemophilia|haemophilia|kwashiorkor|marasmus|preeclampsia|pre-eclampsia|eclampsia|miscarriage|infertility|endometriosis|piles|hiccups?|vertigo|insomnia)$/i;

/** "Septic Shock" is written "septic shock" in a sentence; HIV, Crohn's and Down keep their capitals. */
export function inSentence(name) {
  const eponym = /^(?:Crohn|Parkinson|Alzheimer|Huntington|Hodgkin|Down|Turner|Marfan|Graves|Cushing|Addison|Wilson|Kawasaki|Burkitt|Bell|Tourette|Guillain|Barr|Barré|Raynaud|Paget|Chagas|Ebola|Kaposi|Lyme|Klinefelter|Sjogren|Sjögren|Stevens|Johnson|Reye|Hashimoto|Behcet|Lassa|Marburg|Ewing|Wilms|Conn|Sheehan|Noonan|Edwards|Patau|Meniere|Hirschsprung|Asperger|Dupuytren|Horner|Eisenmenger|Diamond|Blackfan|Waterhouse|Friderichsen|Barrett|Williams|Rift|Valley|Zika|Hansen)(?:'s|s)?$/i;
  return String(name).trim().split(/\s+/).map((w) => (/^[A-Z0-9]{2,}s?$/.test(w) || /[a-z][A-Z]/.test(w) || /^[A-Z]$/.test(w) || w.split("-").every((p) => eponym.test(p)) ? w : w.split("-").map((p) => (/^[A-Z0-9]{2,}$/.test(p) ? p : p.toLowerCase())).join("-"))).join(" ");
}
/** Endings that look like an illness and are not one, and phrases of a lecture. */
const NOT_ILLNESS = /\b(?:in|of|and|with|for|from|by|to|early|approach|associated|atrophy)\b|(?:diagn|progn|hypn|mit|mei|apopt|osm|phagocyt|symbi|anastom|homeosta|necr|pinocyt|exocyt|endocyt|keratin)osis$|milestones$/i;
const IS_SIGN = /(?:pain|algia|pnoea|pnea|uria|bleeding|jaundice|vertigo|insomnia|hiccups?|fever|rrhea|rrhoea)$/i;
/** How many answers a subject gets for the public, and as many again for clinicians. While it is in the news it may have three more. */
const MOST_PER_SUBJECT = 3;
const isMany = (n) => /(?:stones|ulcers|fibroids|cramps|hives|piles|burns|haemorrhoids|hemorrhoids|headaches|allergies|seizures|warts|infections|injuries|disorders|diseases|tumou?rs|cancers)$/i.test(n);

/** The same question in other words has the same key: "What are the symptoms of asthma?" and "What are the signs of asthma?". */
const SMALL = new Set("a an the is are was be do does did you your i my me we it that this of in on to for and or with from by at can could should would will when who first early main warning people person someone somebody get have has go away".split(" "));
const SAME = { symptom: "sign", symptoms: "sign", signs: "sign", diarrhoea: "diarrhea", anaemia: "anemia", oedema: "edema", haemorrhoids: "piles", hemorrhoids: "piles", hypertension: "highbp", treated: "treat", treatment: "treat", cured: "treat", cure: "treat", causes: "cause", caused: "cause", prevented: "prevent" };
export function questionKey(q) {
  const t = plainName(String(q).replace(/'s\b/g, "")).replace(/\bhigh blood pressure\b/g, "highbp").replace(/\bheart attack\b/g, "infarct").replace(/\bmyocardial infarction\b/g, "infarct");
  return [...new Set(t.split(" ").filter((w) => w && !SMALL.has(w)).map((w) => SAME[w] ?? w))].sort().join(" ");
}

/** The words of today's Google list that are about a subject we can answer: [{ about, n }]. Everything else on that list is left alone. */
export function healthTrends(titles, names) {
  const out = new Map();
  for (const raw of titles) { const t = ` ${plainName(raw)} `; for (const n of names) { const k = plainName(n); if (k.length > 3 && t.includes(` ${k} `)) out.set(k, (out.get(k) ?? 0) + 1); } }
  return out;
}
export const readTrends = (xml) => [...String(xml).matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>([\s\S]*?)<\/item>/g)].flatMap((m) => [m[1], ...[...m[2].matchAll(/<ht:news_item_title>([\s\S]*?)<\/ht:news_item_title>/g)].map((x) => x[1])]).map((x) => x.replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, "&").trim());

/** Subjects readers looked for on the site and found nothing about, most asked first. Only words that can name a subject, never a sentence. */
export function askedFor(searches, names, most = 4) {
  const have = new Set(names.map(plainName)), out = new Map();
  for (const s of searches) {
    const k = subjectOf(s.query);
    if (Number(s.nothing || 0) < 1 || have.has(k) || !/^[a-z][a-z' -]{3,40}$/.test(k) || k.split(" ").length > 4) continue;
    out.set(k, (out.get(k) ?? 0) + Number(s.nothing));
  }
  return [...out].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, most).map(([k]) => k);
}

/** All questions not answered yet, best first: { q, group, about, event, score }. */
export function rankQuestions({ common, topics, views = {}, wiki = {}, searches = [], trends = [], known = [], held = {}, current = new Map(), suggested = [], wanted = [], nameOf = (n) => n }) {
  const answered = new Set(known.map((k) => questionKey(k.title))), perSubject = new Map();
  const side = (x) => `${x.about}${x.group === "medics" ? "|medics" : ""}`;
  for (const k of known) if (k.about) perSubject.set(side(k), (perSubject.get(side(k)) ?? 0) + 1);
  const illness = topics.filter((t) => ILLNESS.has(t.c) && IS_ILLNESS.test(t.n) && !NOT_ILLNESS.test(t.n) && t.n.length <= 34 && t.n.split(" ").length <= 4 && !/[(),:/&]/.test(t.n));
  const list = [
    ...common.map((c) => ({ q: c.q, group: c.group, about: plainName(c.about), source: c.source ?? "", pages: c.pages, label: c.label, read: wiki[c.wiki] ?? 0, weight: 1.12 })),
    ...illness.flatMap((t) => { const name = inSentence(t.n), x = { name, many: isMany(name) }; return SHAPES.filter((s) => s.group !== "signs" || !IS_SIGN.test(t.n)).map((s) => ({ q: s.ask(x), group: s.group, about: plainName(t.n), read: views[t.s] ?? 0, weight: s.weight })); }),
    // an outbreak may be of something we have no page about yet
    ...[...current.keys()].flatMap((n) => { const x = { name: nameOf(inSentence(n)), many: isMany(n) }; return SHAPES.map((s) => ({ q: s.ask(x), group: s.group, about: n, read: 0, weight: s.weight })); }),
  ];
  const readOf = new Map(); for (const x of list) readOf.set(x.about, Math.max(readOf.get(x.about) ?? 0, x.read));
  // the wording that Google suggests is the wording people type: it goes before our own
  list.push(...suggested.map((s) => ({ q: s.q, group: s.group, about: s.about, read: readOf.get(s.about) ?? 0, weight: 1.18 - 0.012 * (s.place ?? 0) })));
  const asked = new Map(); for (const s of searches) { const k = subjectOf(s.query); asked.set(k, (asked.get(k) ?? 0) + Number(s.n || 0)); }
  const hot = healthTrends(trends, [...new Set(list.map((x) => x.about))]);
  const seen = new Set(), out = [];
  for (const x of list.sort((a, b) => b.weight - a.weight)) {
    const key = questionKey(x.q);
    if (!key || answered.has(key) || seen.has(key) || held[key]) continue;
    seen.add(key);
    const score = Math.log10(1 + Math.max(x.read, current.has(x.about) || wanted.includes(x.about) ? 3000 : 0)) * x.weight + (current.get(x.about)?.weight ?? 0) + (asked.has(x.about) ? 0.6 + 0.3 * Math.log2(1 + asked.get(x.about)) : 0) + (hot.has(x.about) ? 1.2 : 0);
    // read by almost nobody and asked by nobody: not a common question
    if (score < 2.8) continue;
    out.push({ q: x.q, group: x.group, about: x.about, ...(x.source ? { source: x.source } : {}), ...(x.pages ? { pages: x.pages } : {}), ...(x.label ? { label: x.label } : {}), ...(current.get(x.about)?.url ? { alert: current.get(x.about).url } : {}), event: key.replace(/ /g, "-"), score: Math.round(score * 1000) / 1000 });
  }
  // each answer a subject already has, or gets higher up in this list, puts its next question further back
  const taken = new Map(perSubject);
  out.sort((a, b) => b.score - a.score || a.q.localeCompare(b.q));
  for (const x of out) { const n = taken.get(side(x)) ?? 0; x.score = Math.round((x.score - 0.55 * n) * 1000) / 1000; taken.set(side(x), n + 1); x.room = n < MOST_PER_SUBJECT + (current.has(x.about) ? 3 : 0); }
  return out.filter((x) => x.room && x.score >= 2.8).map(({ room, ...x }) => x).sort((a, b) => b.score - a.score || a.q.localeCompare(b.q));
}

/** What the search of MedlinePlus found about a subject, or null when it has no page of that name. */
export function readMedline(xml, about) {
  const text = (v) => String(v ?? "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/<\/?span[^>]*>/g, "").replace(/<\/(?:p|li|ul)>/g, "\n").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  const want = plainName(about), close = (n) => { const k = plainName(n); return k === want || k.replace(/s$/, "") === want.replace(/s$/, "") || (want.length > 5 && ` ${k} `.includes(` ${want} `)); };
  const docs = [...String(xml).matchAll(/<document[^>]*url="([^"]+)"[^>]*>([\s\S]*?)<\/document>/g)].map(([, url, x]) => {
    const all = (n) => [...x.matchAll(new RegExp(`<content name="${n}">([\\s\\S]*?)</content>`, "g"))].map((m) => text(m[1]));
    return { url, title: all("title")[0] ?? "", names: [...all("title"), ...all("altTitle")], text: all("FullSummary")[0] ?? "" };
  }).filter((d) => /^https:\/\/medlineplus\.gov\//.test(d.url) && d.text.length > 400);
  return docs.find((d) => plainName(d.title) === want) ?? docs.find((d) => d.names.some((n) => plainName(n) === want)) ?? docs.find((d) => d.names.some(close)) ?? null;
}

/** One for the public, one for clinicians, and so on, each list in its own order. */
export function inTurns(list) {
  const medics = list.filter((x) => x.group === "medics"), others = list.filter((x) => x.group !== "medics"), out = [];
  for (let i = 0; i < Math.max(medics.length, others.length); i++) out.push(...[others[i], medics[i]].filter(Boolean));
  return out;
}
