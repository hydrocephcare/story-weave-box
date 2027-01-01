// The last step of the topic build, also usable alone: node scripts/topics/tidy-topics.mjs
// 1. Pages that are the same topic under another name ("HIV&AIDS", "HIV and AIDS 2166", "Aids") become one page that holds
//    everything the copies held. The old addresses are written to functions/_lib/mergedTopics.json, which forwards them.
// 2. Short names students type ("HIV", "TB", "PE") open the page they mean.
import fs from "node:fs";
import { isJunkTopic, topicWords } from "../../src/lib/topicMeta.js";
import path from "node:path";
import { subjectKey } from "../../src/lib/subjects.js";
import { pathToFileURL } from "node:url";

/** The same subject under names that do not look alike. */
export const SAME = {
  "hiv-and-aids": { n: "HIV and AIDS", a: ["HIV", "AIDS"], from: ["aids", "hiv-infection", "human-immunodeficiency-virus", "hiv-virus", "hiv-infection-and-aids", "human-immunodeficiency-virus-infection-and-aids", "acquired-immunodeficiency-syndrome-aids"] },
};
/** What a short name means to a medical student; the first address that exists is used. */
export const SHORT = {
  hiv: ["hiv-and-aids"], aids: ["hiv-and-aids"], "hiv/aids": ["hiv-and-aids"], "hiv-aids": ["hiv-and-aids"], "human immunodeficiency virus": ["hiv-and-aids"], "acquired immunodeficiency syndrome": ["hiv-and-aids"],
  tb: ["tuberculosis", "pulmonary-tuberculosis"], ptb: ["pulmonary-tuberculosis"], pe: ["pulmonary-embolism"], sle: ["systemic-lupus-erythematosus"], stroke: ["stroke"], ckd: ["chronic-kidney-disease"],
  cap: ["community-acquired-pneumonia"], pid: ["pelvic-inflammatory-disease"], acs: ["acute-coronary-syndrome"], gerd: ["gastro-oesophageal-reflux-disease"], gord: ["gastro-oesophageal-reflux-disease"],
  chf: ["congestive-heart-failure", "heart-failure"], htn: ["hypertension"], pcos: ["polycystic-ovary-syndrome", "polycystic-ovarian-syndrome"], bph: ["benign-prostatic-hyperplasia"], dic: ["disseminated-intravascular-coagulation"],
  asd: ["atrial-septal-defect"], pda: ["patent-ductus-arteriosus"], ra: ["rheumatoid-arthritis"], oa: ["osteoarthritis"], gbs: ["guillain-barre-syndrome"], als: ["amyotrophic-lateral-sclerosis", "motor-neurone-disease"],
  ntd: ["neural-tube-defects", "neural-tube-defect"], osa: ["obstructive-sleep-apnoea", "obstructive-sleep-apnea"], tia: ["transient-ischaemic-attack", "transient-ischemic-attack"], sdh: ["subdural-haematoma", "subdural-hematoma"],
  cvst: ["cerebral-venous-sinus-thrombosis"], sti: ["sexually-transmitted-infections", "sexually-transmitted-infection"], stis: ["sexually-transmitted-infections", "sexually-transmitted-infection"], std: ["sexually-transmitted-infections"], urti: ["upper-respiratory-tract-infections", "upper-respiratory-tract-infection"],
};
Object.assign(SHORT, {
  cmv: ["cytomegalovirus", "cytomegalovirus-infection"], pth: ["parathyroid-hormone"], gcs: ["glasgow-coma-scale", "glasgow-coma-score"], lvf: ["left-ventricular-failure", "left-heart-failure", "heart-failure"], dcm: ["dilated-cardiomyopathy"],
  acth: ["adrenocorticotropic-hormone", "acth"], sbp: ["spontaneous-bacterial-peritonitis"], mers: ["middle-east-respiratory-syndrome"], elisa: ["enzyme-linked-immunosorbent-assay"], vwd: ["von-willebrand-disease"], vwf: ["von-willebrand-factor", "willebrand-factor"],
  was: ["wiskott-aldrich-syndrome"], vhl: ["von-hippel-lindau-disease"], fast: ["focused-assessment-with-sonography-for-trauma"], cox: ["cyclooxygenase"], gaba: ["gamma-aminobutyric-acid", "gaba"], tnbc: ["triple-negative-breast-cancer"], maha: ["microangiopathic-haemolytic-anaemia", "microangiopathic-hemolytic-anemia"],
  dlb: ["lewy-body-dementia", "dementia-with-lewy-bodies"], imrt: ["radiotherapy", "external-beam-radiotherapy"], gold: ["chronic-obstructive-pulmonary-disease"], amtsl: ["active-management-of-the-third-stage-of-labour"],
});
/** Short names that do not look like the page they open, but are right. */
const RIGHT = new Set("cbc mssa etec cwp ppng vii xii xxy hnpcc abcde alt ast dxa ki abpa plch koh egd gsh dlco rpr vdrl aldh1 aldh2 serm llin adhr cancer eaca boil feno crus shin afb1 nstemi stemi armpit spine avpu haart cart viread als avsd ripe gbca gerd csom".split(" "));
const wordsOf = (n) => String(n).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
/** Can these letters be read off the name in order, starting at its words? "aub" fits Abnormal Uterine Bleeding; "hiv" does not fit Kaposi Sarcoma. */
export function fitsShort(ac, name) {
  const w = wordsOf(name);
  const go = (k, from) => {
    if (k === ac.length) return true;
    for (let x = from; x < w.length; x++) for (let len = 1; len <= ac.length - k; len++) {
      let p = 0, ok = w[x][0] === ac[k];
      for (const c of ac.slice(k, k + len)) { p = ok ? w[x].indexOf(c, p) : -1; if (p < 0) { ok = false; break; } p++; }
      if (!ok) break;
      if (go(k + len, x + 1)) return true;
    }
    return false;
  };
  return go(0, 0);
}
const initials = (n) => wordsOf(n).filter((x) => !/^(of|and|the|in|to|with|for)$/.test(x)).map((x) => x[0]).join("");
const isShort = (k) => /^[a-z0-9]{2,6}$/.test(k);
const JUNK = /ompath study user|itemi[sz]ed budget|budget(?:ing)? (?:for|example)|study notes with personal growth/i;
const same = subjectKey;
const uniq = (list, by) => { const seen = new Set(); return list.filter((x) => { const k = by(x); if (!k || seen.has(k)) return false; seen.add(k); return true; }); };
const stem = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 90);

/** One topic page made of several: the kept page first, nothing repeated. */
export function mergeBodies(kept, others) {
  const all = [kept, ...others], pick = (k) => all.flatMap((b) => b[k] || []);
  return {
    ...kept,
    y: [...new Set(pick("y"))].sort(), a: uniq(pick("a"), (x) => String(x).toLowerCase()).slice(0, 8), docs: Math.max(...all.map((b) => b.docs || 0)),
    lead: all.map((b) => b.lead).find(Boolean) || null, rx: all.map((b) => b.rx).find(Boolean) || null,
    sec: uniq(pick("sec"), (x) => x.u + x.h).slice(0, 6), src: uniq(pick("src"), (x) => x.u).sort((a, b) => (b.m || 0) - (a.m || 0)).slice(0, 14),
    sets: uniq(pick("sets"), (x) => x.u).slice(0, 12), snip: uniq(pick("snip"), (x) => stem(x.t)).slice(0, 8), imgs: uniq(pick("imgs"), (x) => x.u).slice(0, 8),
    qs: uniq(pick("qs"), (x) => stem(x.q)).slice(0, 30), es: uniq(pick("es"), (x) => stem(x.q)).slice(0, 12), rel: uniq(pick("rel"), (x) => x.s).slice(0, 14),
    ai: all.map((b) => b.ai).find((x) => x?.aiReview?.status === "passed") || all.map((b) => b.ai).find(Boolean) || null,
  };
}

// Old moves are followed to the page that is open now. A page that is open never moves, and two moves that point at each other cannot go round for ever.
export function settleMoves(moved, live) {
  for (const s of Object.keys(moved)) if (live.has(s)) delete moved[s];
  for (const s of Object.keys(moved)) {
    const seen = new Set([s]); let to = moved[s];
    while (moved[to] && !seen.has(to)) { seen.add(to); to = moved[to]; }
    moved[s] = to;
  }
  for (const s of Object.keys(moved)) if (!live.has(moved[s])) delete moved[s];
  return moved;
}

const slugOf = (t) => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const KIN = [["What it is", /^definition|^what|^overview/i], ["Who gets it", /epidemiolog/i], ["Causes and risk factors", /aetiolog|etiolog|cause|risk/i], ["How it develops", /pathogen|pathophys|mechanism|develops/i], ["What is found in the tissue", /organ changes|^pathology|histolog|morpholog/i], ["Symptoms and signs", /clinical features|presentation|symptom/i], ["Examination", /examination/i], ["Tests", /investigation|diagnos/i], ["Treatment", /management|treatment/i], ["Complications", /complication/i], ["Outlook", /prognosis|outcome|follow/i]];
/** "A versus B" is answered from the two pages the site already has, part by part, so nothing is written twice. */
export function versusOf(name, left, right) {
  const rows = [], used = [new Set(), new Set()];
  const glance = (t, a) => t.ai?.glance?.find((g) => g.a.toLowerCase() === a.toLowerCase())?.b;
  for (const g of left.ai?.glance ?? []) { const b = glance(right, g.a); if (b && b !== g.b) rows.push({ h: g.a, a: [g.b], b: [b] }); }
  for (const [h, re] of KIN) {
    const [a, b] = [left, right].map((t, k) => { const s = (t.ai?.sections ?? []).find((x) => re.test(x.h) && !used[k].has(x.h) && x.b?.length); if (s) used[k].add(s.h); return s; });
    if (a && b) rows.push({ h, a: a.b.slice(0, 4), b: b.b.slice(0, 4) });
  }
  return rows.length >= 5 ? { a: { s: left.s, n: left.n, p: left.ai.summary }, b: { s: right.s, n: right.n, p: right.ai.summary }, rows } : null;
}

export function tidyTopics(dir = "public/topics", redirects = "functions/_lib/mergedTopics.json") {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")), write = (f, v) => fs.writeFileSync(path.join(dir, f), JSON.stringify(v));
  let index = read("index.json"); const aliases = read("aliases.json");
  const moved = fs.existsSync(redirects) ? JSON.parse(fs.readFileSync(redirects, "utf8")) : {};
  const has = (s) => fs.existsSync(path.join(dir, `${s}.json`)); // a list saved half way can name pages that are already joined
  // "5. Adenomyosis Versus Endometriosis": the number is a place in somebody's list, so the page moves to an address without it
  for (const x of index) {
    const n = String(x.n).replace(/^\(?\d{1,2}[.)]?\s+(?=[A-Za-z]{3})/, ""); if (n === x.n || !has(x.s)) continue;
    const s = slugOf(n), old = x.s, body = read(`${old}.json`); if (!s || s === old) continue;
    if (has(s)) { x.n = n; write(`${old}.json`, { ...body, n }); continue; } // joined below with the page that has the name already
    write(`${s}.json`, { ...body, s, n }); fs.rmSync(path.join(dir, `${old}.json`)); moved[old] = s; x.s = s; x.n = n; aliases[s] = s;
  }
  const row = new Map(index.map((x) => [x.s, x])), groups = new Map();
  for (const x of index) { const k = same(x.n); groups.set(k, [...(groups.get(k) || []), x]); }
  const jobs = [];
  for (const [keep, w] of Object.entries(SAME)) {
    if (!row.has(keep) || !has(keep)) continue;
    const k = same(w.n), copies = [...w.from.map((s) => row.get(s)), ...(groups.get(k) || [])].filter((x) => x && x.s !== keep);
    groups.delete(k); jobs.push({ keep, n: w.n, a: w.a, copies: [...new Set(copies)] });
  }
  const taken = new Set(jobs.flatMap((j) => [j.keep, ...j.copies.map((x) => x.s)]));
  // a page that was joined to another one before, and came back with a new library reading, is joined to it again
  for (const x of index) {
    const to = moved[x.s]; if (!to || moved[to] || taken.has(x.s) || !row.has(to) || !has(to)) continue;
    const job = jobs.find((j) => j.keep === to); taken.add(x.s);
    if (job) job.copies.push(x); else if (!taken.has(to)) { 
      const alike = (groups.get(same(row.get(to).n)) || []).filter((y) => y.s !== to && !taken.has(y.s));
      for (const y of [{ s: to }, ...alike]) taken.add(y.s);
      jobs.push({ keep: to, n: row.get(to).n, a: [], copies: [x, ...alike] });
    } else taken.delete(x.s);
  }
  for (const list of groups.values()) {
    const free = list.filter((x) => !taken.has(x.s)); if (free.length < 2 || !free.some((x) => has(x.s))) continue;
    const [first, ...copies] = free.sort((a, b) => Number(has(b.s)) - Number(has(a.s)) || Number(Boolean(moved[a.s])) - Number(Boolean(moved[b.s])) || (b.d || 0) - (a.d || 0) || a.s.length - b.s.length);
    jobs.push({ keep: first.s, n: first.n, a: [], copies });
  }
  let gone = 0;
  for (const j of jobs) {
    const body = mergeBodies(read(`${j.keep}.json`), j.copies.filter((x) => has(x.s)).map((x) => read(`${x.s}.json`)));
    body.n = j.n; body.a = uniq([...j.a, ...body.a], (x) => String(x).toLowerCase()).slice(0, 8);
    const out = new Set(j.copies.map((x) => x.s)); body.rel = body.rel.filter((x) => !out.has(x.s) && x.s !== j.keep);
    write(`${j.keep}.json`, body);
    Object.assign(row.get(j.keep), { n: body.n, y: body.y, a: body.a, d: body.docs, q: body.qs.length + body.es.length, i: body.imgs.length });
    for (const s of out) { fs.rmSync(path.join(dir, `${s}.json`), { force: true }); moved[s] = j.keep; gone++; }
  }
  // exam files, courses and cut-off phrases that older builds let in are not subjects
  const junk = new Set(index.filter((x) => !moved[x.s] && isJunkTopic(x.n)).map((x) => x.s));
  for (const s of junk) fs.rmSync(path.join(dir, `${s}.json`), { force: true });
  for (const k of Object.keys(aliases)) if (junk.has(aliases[k])) delete aliases[k];
  index = index.filter((x) => !junk.has(x.s) && has(x.s));
  const live = new Set(index.map((x) => x.s));
  settleMoves(moved, live);
  // links on every other page follow the move
  for (const x of index) {
    const f = `${x.s}.json`, b = read(f); if (!b.rel?.some((r) => moved[r.s] || junk.has(r.s))) continue;
    b.rel = b.rel.filter((r) => !junk.has(r.s));
    b.rel = uniq(b.rel.map((r) => (moved[r.s] ? { s: moved[r.s], n: row.get(moved[r.s]).n } : r)), (r) => r.s).filter((r) => r.s !== x.s); write(f, b);
  }
  for (const k of Object.keys(aliases)) if (moved[aliases[k]]) aliases[k] = moved[aliases[k]];
  for (const [s, to] of Object.entries(moved)) aliases[s] = to;
  // a short name that cannot stand for the page it opens is moved to the page it does stand for, or dropped
  let fixed = 0;
  for (const [k, to] of Object.entries(aliases)) {
    if (!isShort(k) || k === to || RIGHT.has(k) || !row.has(to) || fitsShort(k, row.get(to).n)) continue;
    const hit = k === "iv" ? null : index.filter((x) => initials(x.n) === k).sort((a, b) => (b.d || 0) - (a.d || 0))[0];
    if (hit) aliases[k] = hit.s; else delete aliases[k]; fixed++;
  }
  for (const [k, to] of Object.entries(SHORT)) { const hit = to.find((s) => live.has(s)); if (hit) aliases[k] = hit; }
  // "also called" on each page follows the same rule, and questions that are not medicine are left out
  for (const x of index) {
    const f = `${x.s}.json`, b = read(f), before = JSON.stringify(b);
    b.a = (b.a || []).filter((n) => { const k = String(n).toLowerCase(); return !isShort(k) || aliases[k] === x.s || (fitsShort(k, x.n) && !SHORT[k]); });
    b.qs = (b.qs || []).filter((q) => !JUNK.test(q.q)); b.es = (b.es || []).filter((q) => !JUNK.test(q.q));
    b.snip = (b.snip || []).filter((n) => !/[:?]\s*$|\bEXCEPT\b|^\(?[a-e1-9][).]|\b(?:which|what) of the following\b/i.test(n.t));
    if (b.lead && /[:?]\s*$|\bEXCEPT\b/.test(b.lead.t || "")) b.lead = b.snip[0] || null;
    if (JSON.stringify(b) !== before) write(f, b);
    x.a = b.a; x.q = b.qs.length + b.es.length;
  }
  for (const x of index) {
    const two = x.n.split(/\s+(?:versus|vs\.?)\s+/i); if (two.length !== 2) continue;
    const sides = two.map((n) => { const s = aliases[slugOf(n)] ?? slugOf(n); return s !== x.s && live.has(s) ? read(`${s}.json`) : null; });
    const f = `${x.s}.json`, b = read(f), vs = sides[0] && sides[1] && sides[0].s !== sides[1].s ? versusOf(x.n, sides[0], sides[1]) : null;
    if (vs && !b.qs?.length) { b.qs = [0, 1, 2, 3, 4].flatMap((i) => sides.map((t) => t.qs?.[i])).filter(Boolean); x.q = b.qs.length; }
    if (vs) { b.vs = vs; x.w = topicWords(b); } else delete b.vs;
    write(f, b);
  }
  write("index.json", index); write("aliases.json", aliases); fs.writeFileSync(redirects, `${JSON.stringify(moved, null, 1)}\n`);
  return { merged: gone, junkRemoved: junk.size, fixedShortNames: fixed, pages: index.length, short: Object.entries(SHORT).filter(([, to]) => !to.some((s) => live.has(s))).map(([k]) => k) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(tidyTopics());
