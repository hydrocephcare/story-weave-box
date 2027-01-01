// The same material for a reader anywhere: one university's name, year, course codes and lecturers are left out of titles and printed headings.
// Nothing stored is changed. Students of that university still see the originals (see campus.ts).

const UNI = /\b(?:MKU|Mount\s+Kenya(?:\s+University)?(?:\s*\(MKU\))?)\b(?:'s|’s)?(?:\s+[1-9](?!\d))?/gi;
const YEAR = /(?<!\bof[- ])(?<!\bend[- ])\b(?:M\.?B\.?Ch\.?B\.?\s*[,:-]?\s*)?(?:Year\s?[1-6]|Y[1-6]|(?:1st|2nd|3rd|[4-6]th|first|second|third|fourth|fifth|sixth)[- ]years?)\b(?!\s*(?:old|after|of\s+(?:life|follow)|survival|mortality|infusion))(?:\s*M\.?B\.?Ch\.?B\.?)?\s*:?/gi;
const CODE = /\b(?:MB[A-Z]{2}|BMM|BDS|DPH|DMA|BIT)\s?\d{4}[A-Z]?\b/g;
const WHO = /\s*[([]\s*(?:Dr|Prof)\.?\s+[^)\]]{2,40}[)\]]|\s+(?:by|with)\s+(?:Dr|Prof)\.?\s+[A-Z][\w’'-]+(?:\s+[A-Z][\w’'-]+){0,2}$/g;

const tidy = (s) => s
  .replace(/\(\s*[,;:–—-]?\s*/g, "(").replace(/\s*[,;:–—-]?\s*\)/g, ")").replace(/\(\s*\)/g, "")
  .replace(/\b(?:for|in|at|from)\s*(?=$|[:—–,)])/gi, "")
  .replace(/\s*([—–:])\s*(?=[—–:])/g, "").replace(/\s+([,:;.)])/g, "$1").replace(/([,:;])\s*(?=[,:;])/g, "")
  .replace(/\s{2,}/g, " ").replace(/^[\s,:;–—-]+|[\s,:;–—-]+$/g, "").trim();

/** "MKU Year 4 MBChB Paediatrics – End of Semester CAT" -> "Paediatrics – End of Semester CAT" @param {string} title */
export function worldTitle(title) {
  const t = String(title ?? "");
  const c = tidy(t.replace(WHO, "").replace(UNI, " ").replace(YEAR, " ").replace(CODE, " "));
  return c.replace(/[^\p{L}]/gu, "").length < 4 ? t.trim() : c[0].toUpperCase() + c.slice(1);
}

const bare = (line) => line.replace(/<[^>]+>/g, " ").replace(/^[\s>#*_•\-–—|📚🍄]+|[\s*_#|]+$/gu, "").replace(/\*\*|__/g, "").replace(/\s+/g, " ").trim();
const LETTERHEAD = [
  /^(?:the\s+)?mount kenya university\b.{0,160}$/i, /^mku\b[^.?]{0,90}$/i,
  /^(?:unit|course)\s*(?:code|title)?\s*[:：]\s*(?:MB|BM|DP|BD)[A-Z]{1,2}\s?\d{4}.{0,120}$/i,
  /^(?:institution|university|school|college|faculty|department|programme|program|academic year|year of study|class|lecturer|lecturers|taught by|prepared by|examiner|examiners|reg\.? no\.?|collection|source file)\s*[:：].{0,200}$/i,
  /^(?:school|college|faculty) of (?:clinical )?(?:medicine|health sciences|public health)\b[^.?]{0,120}$/i, /^medical school\b[^.?]{0,120}$/i,
  /^bachelor of medicine (?:and|&) (?:bachelor of )?surgery\b[^.?]{0,80}$/i,
  /^year\s?[1-6]\s*[·|,–—-].{0,80}$/i, /^MB[A-Z]{2}\s?\d{4}\b[^.?]{0,120}$/,
  /^(?:[Bb]y\s+)?(?:Dr|DR|Prof|PROF)\.?(?:\s+[A-Z][\w’'-]*\.?){1,4}(?:\s*[|,·–—-][^.?]{0,80})?$/,
  /^[^.?]{0,80}\s[|·—–-]\s*(?:Dr|DR|Prof|PROF)\.?(?:\s+[A-Z][\w’'-]*\.?){1,4}(?:\s*[|,·–—-][^.?]{0,50})?$/,
];
/** The printed letterhead of a paper or handout goes; the teaching stays word for word. Only the university's name is made general elsewhere. @param {string} content */
export function worldBody(content) {
  const text = String(content ?? "");
  if (!/\bMKU\b|mount kenya univ|\b(?:dr|prof)\.?\s+[a-z]|unit code|\bMB[A-Z]{2}\s?\d{4}|^\W*(?:programme|department|lecturer|collection|year\s?[1-6]\b)/im.test(text)) return text;
  let code = false;
  const out = [];
  for (const line of text.split("\n")) {
    if (/^\s*```/.test(line)) code = !code;
    if (!code && !/^\s*\|/.test(line) && !/!\[|<img/i.test(line)) { const b = bare(line); if (b && b.length < 260 && !/[a-z]{3}[.?!]$/.test(b) && LETTERHEAD.some((r) => r.test(b))) continue; }
    out.push(line);
  }
  return out.join("\n")
    .replace(/\s*\((?:\s*MB[A-Z]{2}\s?\d{4}[A-Z]?\s*,?)?\s*MKU(?:\s+Year\s?[1-6])?\s*\)/g, "")
    .replace(/(<strong>)?\bMount Kenya University\b(?:\s*\(MKU\))?(<\/strong>)?/gi, "the university").replace(/(^|[.!?]\s+)MKU\s+([a-z])/gm, (_m, a, b) => a + b.toUpperCase()).replace(/\bMKU\s+(?=[a-z])/g, "").replace(/\bMKU\b/g, "the university")
    .replace(/\bthe the university\b/gi, "the university").replace(/(^|[.!?]\s+|\n\s*(?:[-*]\s+)?)the university\b/g, "$1The university")
    .replace(/\n{4,}/g, "\n\n\n");
}
