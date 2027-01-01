// Shared by the topic page, the build-time prerender and the share-card route (plain JS so Node scripts can import it too).

const GENERIC = new Set(("types type part parts clinical significance specific sequence sequences multiple choice must know level levels output diagnostic criteria management treatment " +
  "features feature causes cause general common important normal abnormal other note notes question questions answer answers key points point summary overview introduction " +
  "classification definition mechanism mechanisms investigation investigations method methods group groups case cases study studies example examples list lists section sections " +
  "page pages total final first second third mount kenya").split(/\s+/));

/** Phrases that were lifted from sentences and headings ("Types of", "Part 4 of 4", "Clinical Significance") are not subjects a student searches for: no topic page, no indexing. */
export function isJunkTopic(name) {
  const n = String(name || "").trim();
  if (/\bby dr\b|\buniversity\b|\b(pathology|physiology|anatomy|lecture|notes?)\s+\d+[a-z]?$/i.test(n)) return true; // a lecture file or a school, not a subject
  if (n.length < 4) return true;
  if (/\b(of|and|the|in|to|for|with|on|by)$/i.test(n)) return true;           // cut off mid-phrase
  if (/^(of|and|the|in|to|for|with|on|by)\b/i.test(n)) return true;
  if (/\b\d+\s*(of|\/)\s*\d+\b/i.test(n) || /^part\s*\d+/i.test(n)) return true;      // "Part 4 of 4"
  if (/\b20[012]\d\b|\bend\W+of\W+year\b|\bsemester\b|\bcourse( outline)?$|\b(crash|crush) course\b|\bcontinuous assessment\b|\bpaper\b|\bspotters\b|\(sections?\b|^M[A-Z]{3} ?\d{4}\b/i.test(n)) return true; // an exam, a course or a dated file
  if (/^(follow.?up|a focus on .*|clinical (syndromes|diseases|uses|applications?|clarifications|endocrinology cases)|general concepts|types uses .*|presentation on .*)$/i.test(n)) return true; // a heading, not a subject
  if (/\bwith ans(wers?)?\b|\b(pat|cat)\s*\d+\b|\bend (of )?year\b|\bpast papers?\b|\.(pdf|docx?|pptx?)\b/i.test(n)) return true; // named after an exam file
  const words = n.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/[\s-]+/).filter(Boolean);
  return words.length > 0 && words.every((w) => GENERIC.has(w) || /^\d+$/.test(w));
}

const DISEASE_DOMAINS = /pathology|medicine|paediatrics|pediatrics|obstetrics|gynaecology|psychiatry|surgery|infect|microbiology/i;

/** A title that fits the kind of subject and the 60 or so letters that search results show: the fullest ending that still fits. */
export function topicTitle(name, category) {
  const ends = /\bversus\b|\bvs\b/i.test(name) ? ["differences side by side, with questions", "differences side by side", "differences"]
    : DISEASE_DOMAINS.test(String(category || "")) && !/\b(nerves?|arter(y|ies)|veins?|muscles?|bones?|ligaments?|plexus|anatomy|physiology|embryology|histology)$/i.test(name) ? ["causes, management and questions", "causes and management", "notes and MCQs"] : ["notes, explained simply, with MCQs", "explained simply, with MCQs", "notes and MCQs"];
  const end = ends.find((e) => name.length + e.length <= 45);
  return end ? `${name}: ${end} | Ompath Study` : name.length <= 47 ? `${name} | Ompath Study` : name;
}

export const MIN_TOPIC_WORDS = 150;
/** Words the topic page itself teaches: its overview, note extracts and questions, not links or menus. */
export function topicWords(topic) {
  const t = topic ?? {}, text = [t.lead?.t, ...(t.rx?.first ?? [])];
  for (const s of t.sec ?? []) text.push(s.h, ...(s.b ?? []));
  for (const s of (t.snip ?? []).slice(0, 6)) text.push(s.t);
  for (const q of (t.qs ?? []).slice(0, 6)) text.push(q.q, ...(q.o ?? []), q.e);
  for (const r of t.vs?.rows ?? []) text.push(r.h, ...r.a, ...r.b);
  if (t.ai) {
    text.push(t.ai.summary, ...(t.ai.exam ?? []));
    for (const s of t.ai.sections ?? []) text.push(s.h, s.p, ...(s.b ?? []), ...(s.t ?? []).flatMap((r) => [r.a, r.b]));
  }
  return text.filter(Boolean).join(" ").split(/\s+/).filter((w) => /[a-z]/i.test(w)).length;
}
/** Only a real subject with something to read on its page belongs in search results. */
export const topicIndexable = (name, topic) => !isJunkTopic(name) && topicWords(topic) >= MIN_TOPIC_WORDS;
