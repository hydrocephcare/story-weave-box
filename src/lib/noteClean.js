// Every note, old or new, passes through here before anyone reads it. It takes out what a slide deck or a scan leaves behind
// (team credits, folder paths, slide numbers, odd bullet symbols, broken lines) and gives the text real headings, lists and paragraphs.
// It never changes the medicine: words are only removed when the whole line is not study material.
// Used by the page, the search-engine copy and the publishing checks, so all three show the same text.

const SYMBOL_FONT = { "\uf061": "α", "\uf062": "β", "\uf067": "γ", "\uf064": "δ", "\uf06d": "μ", "\uf0b0": "°", "\uf0b1": "±", "\uf0a3": "≤", "\uf0b3": "≥", "\uf0ad": "↑", "\uf0af": "↓", "\uf0ae": "→", "\uf0ac": "←", "\uf0e0": "→", "\uf0e8": "→", "\uf0de": "→", "\uf0dd": "↑", "\uf0df": "↓", "\uf0db": "↔" };
const TOP_BULLET = "[●•■▪◆❖➔➢➤►▶⚫✓✔❏❑□◬⇨☞◼⬛\\ue000-\\uf8ff]";
const SUB_BULLET = "[○◦▫◇◯⚬]";
// letters that a symbol font or a scan leaves where a bullet was
const FAKE_BULLET = /^(?:[üØ§¥©€¢»›‹¤¨]|o(?=\s+[A-Z]))\s+(?=[A-Za-z(“"])/;

const ACRONYMS = new Set("UNAIDS HAART IMED ENT CNS CSF PNS CVS GIT RS RBC WBC RBCS WBCS CBC FBC LFT LFTS UEC TB MDR XDR HIV AIDS ART ARV ARVS DNA RNA MRNA PCR ECG EKG EEG EMG CT MRI PET ICU ITP TTP HUS DIC AML ALL CML CLL MDS GVHD G6PD COPD ARDS DKA HHS SLE JIA RA OA IBD IBS UC GERD GORD PUD HCC HAV HBV HCV HDV HEV UTI UTIS URTI LRTI AKI ARF CKD ESRD GFR GN NS ABG DVT PE MI ACS CHF CCF HF AF VT VF SVT VSD ASD PDA TOF TGA AVSD RHD VHD MVP IE BP HR SBP DBP IV IM SC PO NG ORS ORT SAM MAM MUAC BMI WHO IMCI KEPI EPI BCG OPV IPV DPT MMR RSV EBV CMV HSV VZV HPV STI STIS STD STDS PID NSAID NSAIDS ACE ARB ARBS SSRI DMARD DMARDS ANA ANCA RF CRP ESR INR PT PTT APTT LP ICP CPP GCS SOL GBS MS ALS TIA CVA SAH SDH EDH TSH T3 T4 PTH ADH SIADH ACTH GH LH FSH HCG DM T1DM T2DM MODY OGTT HBA1C BMD PTB EPTB PCP OI OIS ROM IUGR SGA LGA PROM NEC RDS HIE NICU TPN MCQ MCQS SAQ SAQS LAQ LAQS OSCE CAT USA UK MKU MBCHB ABO RH AP PA XR CXR AXR US ERCP MRCP PTC CBD OGD SIRS SOFA QSOFA VHF CPPD CPD COVID SARS EASS WASS ATI TIN ATN PPE LGL KDIGO NYHA GINA GOLD AHA II III IV VI VII VIII IX XI XII XIII XIV".split(" "));

const isBlank = (l) => l.trim() === "";
const bare = (l) => l.replace(/^\s*>+\s*(?=[A-Za-z*])/, "").replace(/\*+|_{2,}|^#+\s*|`/g, " ").replace(/^\s*[-+]\s+/, "").replace(/\s+/g, " ").trim();
const words = (s) => s.split(/\s+/).filter(Boolean).length;
const isItem = (l) => /^\s*(?:[-*+]|\d{1,2}[.)])\s+\S/.test(l);
const isHeading = (l) => /^#{1,6}\s/.test(l);
const isFixed = (l) => /^\s*(?:\||!\[|```|>\s*[A-Za-z*"“]|\[\/?locked|<\/?[a-z])/i.test(l);
const isOption = (l) => /^\s*\(?[A-Ea-e][.)]\s*\S/.test(l);
const isTable = (l) => /^\s*\|/.test(l);

/**
 * "NORMAL CSF FINDINGS" -> "Normal CSF findings". `known` holds the short forms and names this note itself uses in ordinary sentences.
 * @param {string} text
 * @param {Map<string, string>} [known]
 */
export function calmCaps(text, known) {
  const letters = text.replace(/[^A-Za-z]/g, "");
  if (/^DEFN?\.?$/.test(text.trim())) return "Definition";
  if (/\bDEFN\b/.test(text)) text = text.replace(/\bDEFN\b/g, "DEFINITION");
  if (letters.length < 5) return text;
  // "SECTION B: GROWTH SIGNALS (8 Questions)": the bracket is written normally, the title still shouts
  const tail = text.match(/^([^()]*[A-Z][^()a-z]{9,}?)(\s*\([^()]*[a-z][^()]*\))$/);
  if (tail && !/[a-z]/.test(tail[1])) return calmCaps(tail[1], known) + tail[2];
  // small words in brackets do not make a shouted title calm: "SIRS(systemic inflammatory response)" is left alone, "MITRAL STENOSIS cont" is not a case here
  if (letters !== letters.toUpperCase() && !(letters.length >= 10 && (letters.match(/[a-z]/g) ?? []).length <= 1)) return text;
  let first = true;
  return text.replace(/\d*[A-Za-z][A-Za-z0-9'’]*/g, (w, at) => {
    const seen = known?.get(w.toUpperCase());
    const keep = ACRONYMS.has(w) || (w.length > 1 && w.length <= 5 && !/[AEIOUY]/.test(w)) || /[A-Z]\d/.test(w) || w !== w.toUpperCase();
    // plural short forms keep a small s: "LFTS" is LFTs; "5TH" is 5th
    const out = seen ?? (/^\d+(?:ST|ND|RD|TH)$/.test(w) ? w.toLowerCase() : keep ? (w.length > 2 && w.endsWith("S") && ACRONYMS.has(w.slice(0, -1)) ? `${w.slice(0, -1)}s` : w) : w.toLowerCase());
    const lone = /^[A-Z]$/.test(w) && (w !== "A" || /(?:section|part|paper|type|group|vitamin|hepatitis|factor)\s$/i.test(text.slice(0, at)));
    if (lone) { first = false; return w; }
    const shown = first && out === out.toLowerCase() ? out[0].toUpperCase() + out.slice(1) : out;
    first = false;
    return shown;
  }).replace(/\bmount kenya\b/gi, "Mount Kenya").replace(/\bkenya\b/g, "Kenya");
}

/** Short forms (HAART) and names (Crohn) the note writes in the middle of ordinary sentences: a calmed title keeps them as they are. */
function knownWords(text) {
  const count = new Map();
  for (const line of text.split("\n")) {
    if (!/[a-z]{3}.*[a-z]{3}/.test(line) || line.length < 25) continue;
    for (const m of line.slice(0, 1200).matchAll(/[a-z,(] ?\(?([A-Z][A-Za-z0-9’']{1,14})\b|\b[a-z]{3,}\b/g)) {
      const w = m[1] ?? m[0], up = w.toUpperCase();
      const kind = w === up ? "caps" : w[0] === w[0].toUpperCase() ? "name" : "low";
      const c = count.get(up) ?? { caps: 0, name: 0, low: 0, as: w };
      c[kind]++;
      if (kind !== "low") c.as = w;
      count.set(up, c);
    }
  }
  const known = new Map();
  for (const [up, c] of count) {
    if (c.low) known.set(up, up.toLowerCase());
    else if (c.caps >= 2 && c.caps > c.name && up.length <= 7) known.set(up, up);
    else if (c.name >= 2 && c.name > c.caps) known.set(up, c.as);
  }
  for (const a of ACRONYMS) if (known.get(a) === a.toLowerCase() && a.length < 5 && !/^(?:ALL|ART|CAT|RA|US|SAM|PET|SOL|AP|PA|PO|ACE|GOLD)$/.test(a)) known.delete(a);
  return known;
}

const SUP = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹", "+": "⁺", "-": "⁻", n: "ⁿ" };
const SUBS = { 0: "₀", 1: "₁", 2: "₂", 3: "₃", 4: "₄", 5: "₅", 6: "₆", 7: "₇", 8: "₈", 9: "₉", "+": "₊", "-": "₋" };
const TEX = { alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", mu: "μ", pi: "π", sigma: "σ", Sigma: "Σ", lambda: "λ", theta: "θ", omega: "ω", kappa: "κ", epsilon: "ε", chi: "χ", rho: "ρ", tau: "τ", eta: "η", times: "×", cdot: "·", div: "÷", pm: "±", geq: "≥", ge: "≥", leq: "≤", le: "≤", neq: "≠", approx: "≈", sim: "~", rightarrow: "→", to: "→", leftarrow: "←", uparrow: "↑", downarrow: "↓", leftrightarrow: "↔", rightleftharpoons: "⇌", Rightarrow: "→", infty: "∞", degree: "°", circ: "°", sum: "Σ", percent: "%" };

/** $\frac{140 - age}{72}$ is how a formula is typed for a printer; a reader needs (140 - age) / 72. */
function plainFormula(tex) {
  let t = tex;
  for (let i = 0; i < 4; i++) {
    t = t.replace(/\\(?:text|mathrm|mathbf|mathit|operatorname|ce|textbf)\s*\{([^{}]*)\}/g, "$1")
      .replace(/\\(?:bar|overline)\s*\{?([A-Za-z])\}?/g, "$1\u0304")
      .replace(/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, a, b) => `${/[\s+\-−]/.test(a.trim()) ? `(${a.trim()})` : a.trim()} / ${/[\s+\-−*×]/.test(b.trim()) ? `(${b.trim()})` : b.trim()}`)
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, "√($1)")
      .replace(/\^\s*\{?\\circ\s*('?)\}?/g, "°$1")
      .replace(/\\([A-Za-z]+)(?![A-Za-z])/g, (m, name) => TEX[name] ?? (/^(?:left|right|displaystyle|quad|qquad|limits)$/.test(name) ? " " : m))
      .replace(/([\^_])(?:\{([^{}]*)\}|([0-9+\-A-Za-z]))/g, (m, mark, a, b) => {
        const body = a ?? b, map = mark === "^" ? SUP : SUBS;
        return [...body].every((ch) => map[ch]) ? [...body].map((ch) => map[ch]).join("") : a === undefined ? (mark === "^" ? m : body) : mark === "^" ? `^${/^[A-Za-z]{1,3}$/.test(body) ? body : `(${body})`}` : ` ${body}`;
      });
  }
  return t.replace(/\\[,;:! ]/g, " ").replace(/\\%/g, "%").replace(/[{}]/g, "").replace(/\s{2,}/g, " ").trim();
}

const AR = "\\u0600-\\u06ff\\u0750-\\u077f\\ufb50-\\ufdff\\ufe70-\\ufefc";

function cleanCharacters(raw) {
  // a formula copied together with its own code: "Temp=Tm−5°C\text{Temp} = Tm - 5°C…"
  if (/\\(?:text|frac)\{/.test(raw)) raw = raw.replace(/^[^$\n]*\\(?:text|frac)\{[^$\n]*$/gm, (l) => {
    const frac = l.match(/^(.*?)\b(\w+)=[^\\]*?\2 = (\\frac\{.*)$/);
    if (frac) return `${frac[1]}${frac[2]} = ${plainFormula(frac[3].replace(/\{\{/g, "{").replace(/\}\}/g, "}").replace(/\\,/g, " "))}`;
    return l.replace(/^([^\\]*=[^\\]*)\\text\{.*$/, "$1");
  });
  let t = String(raw ?? "").replace(/\r\n?/g, "\n").replace(DOUBLED, "$1'")
    // a short form cut in two: "Lamivudine (3T / C) **"
    .replace(/(\([A-Z0-9]{2,3})\n{2,}([A-Z]\))/g, "$1$2").replace(/(\| \*\*[^*|\n]+?)[ \t]+\*\*(?=[ \t]*\|)/g, "$1**");
  // one PDF font wrote every letter 29 places too low and the space as code 3: "'RVHV\x03DUH" is "Doses are"
  // eslint-disable-next-line no-control-regex
  if (t.includes("\u0003")) t = t.replace(/[\u0003!-~]*\u0003[\u0003!-~]*/g, (run) => run.replace(/\\n/g, "\n").replace(/[\u0003-b]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 29)));
  return t
    // a PDF that lost its "ti" letter pair: "infec�ons"
    .replace(/(^|[A-Za-z])\ufffd(?=[a-z])/gm, "$1ti")
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad\ufffd]/g, "")
    // a handwriting font whose letters cannot be read back
    .replace(/[\u{f0000}-\u{10ffff}]/gu, "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u0080-\u009f]/g, "")
    .replace(/[\u00a0\u2000-\u200a\u202f\u3000]|&nbsp;/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/<\/?(?:b|i|u|em|strong|span|font)(?:\s[^<>]*)?>/gi, "")
    // a side remark in Arabic from the students who made the slides
    .replace(new RegExp(`[${AR}](?:[${AR}\\s،؟]*[${AR}،؟])?`, "g"), " ")
    // a typed "\n": a new line before an item or an option, otherwise only the end of a line on the slide
    .replace(/(?:\\r)?\\n(?!(?:eq|abla)\b)\s*(?=(?:[-*•●○▪]|\d{1,2}[.)]|\(?[A-Ea-e][.)])\s|#{1,6} |\*{0,2}(?:Answer|Explanation|Question)\b|\\n|\n|$)/g, "\n")
    .replace(/(?:\\r)?\\n(?!(?:eq|abla)\b)/g, " ")
    .replace(/\$\$?([^$\n]{1,300}?)\$\$?/g, (m, f) => (/\\[A-Za-z]|[\^_]/.test(f) && !/^\s*\d[\d,. ]*(?:million|per|and)\b/.test(f) ? plainFormula(f) : m));
}

// Lines that are about the slides, not about medicine.
const JUNK = [
  /^collections?\s*:/i,
  /^(?:mbchb\s+)?year\s+(?:\d|one|two|three|four|five|six)\s*[·•|–—-]\s*[A-Za-z][A-Za-z &,·]{2,60}$/i,
  /\bcolou?rs?\s+(?:index|guide|code)\s*[:：|]/i,
  /^\W*(?:colou?rs?\s+(?:index|guide|code))\W*$/i,
  /\bediting\s+file\b/i,
  /share your notes?|shared? notes?\s*(?:[|\]]|$)/i,
  /^\W*(?:important|notes|extra|slides)(?:\W+(?:important|notes|extra|slides|book|females?|males?|doctor['’]?s notes?|original text|text ?book|golden notes?|editing file)){2,}\W*$/i,
  /^(?:this lecture was\s+)?(?:done|edited|revised|reviewed|prepared|presented|made|written|compiled|corrected|designed|facilitated|summari[sz]ed|collected)(?:\s*(?:and|&|\/|also)\s*\w*)?\s+by\s*(?::.{0,160})?$/i,
  /^(?:[Dd]one|[Ee]dited|[Rr]evised|[Rr]eviewed|[Pp]repared|[Pp]resented|[Cc]ompiled|[Cc]orrected|[Ff]acilitated)(?:\s*(?:and|&|\/)\s*\w+)?\s+[Bb]y\s*:?\s*(?:(?:Dr|Prof|Mr|Mrs|Ms)\.?\s+)?[A-Z][\w'’-]+(?:[ ,&-]+(?:and\s+)?[A-Z][\w'’-]+){0,10}\s*\.?$/,
  /^(?:females?|males?)\s+(?:co-?)?leaders?\b.{0,60}$/i,
  /^(?:team[’']?s?\s*[-–]?\s*(?:sub\s*-?\s*)?(?:leaders?|members?)|sub\s*-?\s*leaders?|leaders?|note\s*takers?|group members|presenters?|lecturers?|facilitators?|moderators?|supervisors?)\s*(?:[:：].{0,160})?$/i,
  /^(?:medicine|surgery|pediatrics?|paediatrics?)\s*\d{3}\s*team\b.{0,40}$/i,
  /^\d{3}\s*(?:medicine|surgery|pediatrics?|paediatrics?)\s*team.{0,60}$/i,
  /^(?:from\s+)?\d{3}\s*(?:slides?|team|medicine team)?\s*(?:(?:[+&,]|and)\s*\d{3}\s*)*(?:slides?|teams?|medicine team|notes?)(?:\s+(?:and|&)\s+notes?)?\.?(?:\s*(?:for )?further reading:?\s*here)?$/i,
  /^\d{3}\s*slides?\b.{0,20}\bteams?\b.{0,80}$/i,
  /^(?:medicine|surgery)\s*team\s*work?$/i,
  /^(?:resources?|references?)\s*:?\s*(?:doctor[’']?s?[’']?\s*slides?.{0,80})?$/i,
  /^(?:from\s+)?(?:doctor[’']?s?[’']?|dr\.?[’']?s?|lecture)\s*(?:slides?|notes?)(?:\s*(?:\+|&|and|,)\s*(?:slides?|notes?))?[\s.\]]*$/i,
  /^slides?\.?$/i, /^(?:found )?in (?:girls|boys)[’'] slides?$/i, /^(?:girls|boys|females?|males?)[’']?\s*slides?(?:\s*\d+)?$/i, /^found in (?:girls|boys)[’'] slides$/i,
  /^(?:the )?doctor didn[’']t go through/i,
  /don[’']t have time to study this lecture/i, /^send us your feedback/i, /^for (?:any )?(?:mistakes?|suggestions?|feedback)\b.{0,90}@/i,
  /^(?:slides?|pages?)\s*(?:no\.?|number)?\s*\d+(?:\s*(?:of|\/|-)\s*\d+)?\s*[.:]?$/i,
  /^\d+\s*(?:doctor'?s?\s+)?slides?\.?$/i,
  /^(?:page|mbchb|mbcb|mbchb\s+[ivx\d]+|(?:year|yr)\s*[-:]?\s*[ivx\d]+|imed,? mbchb [ivx\d]+|mku)\s*:?$/i,
  /^section\s+\d+\s+of\s+\d+$/i,
  /^(?:thank\s*(?:s|you)|thanks?|the end|end|any questions?|questions?\s*[?]+|questions?\s*[/&]\s*comments?\s*\??)(?:\s+(?:very much|so much|for (?:listening|your attention)|all))*\s*[.!?…]*$/i,
  /^all\s+\d+\s+source\s+pages\b/i,
  /^complete\s+review\s+bank\b/i,
  /^this complete .+ is split into \d+ parts?\b/i,
  /^(?:programme|program|level|unit code|course code)\s*:\s*.{0,90}$/i,
  /^file type\s*:.{0,60}$/i,
  /\b[A-Z]{2,6}\/\d{4}\/\d{3,}\b/,
  /^(?:[Bb][Yy]:?\s+)?(?:D[Rr]|P[Rr][Oo][Ff](?:essor|ESSOR)?|M[Rr]|M[Rr]?[Ss]|Sr)(?:\.\s*|\s+)[A-Z][\w.'’-]*(?:\s+[A-Z][\w.'’-]*){0,4}\s*[.,]?$/,
  /^(?:consultant|senior|specialist)\s+(?:physician|p(?:a)?ediatrician|surgeon|lecturer|nephrologist|cardiologist|neurologist|gastroenterologist|obstetrician)(?:\s*[,&/].{0,60})?$/i,
  /^(?:lecturer|tutorial fellow|registrar)\b.{0,50}$/i,
  /^(?:mount kenya university|mku|university of nairobi|kenyatta university|moi university|school of medicine|college of health sciences|department of [a-z &]+)\s*[.,]?$/i,
  /^(?:https?:\/\/|www\.)\S+$/i,
  /(?:t\.me\/|chat\.whatsapp|telegram (?:channel|group)|whatsapp group)/i,
  /^\S+@\S+\.\w+$/,
  /^©\s*(?:copyright\s*)?(?:\d{4}|[A-Z][a-z]+ [A-Z]).{0,110}(?:\b(?:19|20)\d{2}\b|initiative|foundation|society|available from|rights).{0,60}$/i,
  /^(?:awaiting edit|unpublished|draft|untitled|click to (?:add|edit).*|lorem ipsum.*|image|picture|diagram|figure)\s*[.…]*$/i,
  /^(?:cont(?:inued|inuation|['’]?d|\.{1,3})?|ct['’]?d|ct)\s*[.…:]*$/i,
  /^[.…·•\-–—_=~*|,:;'"/\\()[\]{}<>+?!\s]+$/,
];
// These names and headings are normal at the top of an exam paper, so papers keep them.
const PAPER_JUNK = [JUNK[0], /^section\s+\d+\s+of\s+\d+$/i, /\bediting\s+file\b/i, /^all\s+\d+\s+source\s+pages\b/i, /^complete\s+review\s+bank\b/i, /^this complete .+ is split into \d+ parts?\b/i, /^(?:slide|page)\s*\d+\s*(?:of\s*\d+)?$/i, /^(?:thank\s*you|the end|good luck)\s*[.!]*$/i, /(?:t\.me\/|chat\.whatsapp)/i, /^©\s*(?:copyright\s*)?(?:\d{4}|[A-Z][a-z]+ [A-Z]).{0,110}(?:\b(?:19|20)\d{2}\b|initiative|foundation|society|available from|rights).{0,60}$/i];

/** True when a line says nothing a student could learn. */
export function isJunkLine(line, paper = false) {
  if (/^\s*(?:\||!\[|```|\[\/?locked|---\s*$)/i.test(line)) return false;
  const t = bare(line);
  if (!t) return line.trim() !== "" && !/^#+$/.test(line.trim());
  if (t.length > 220) return false;
  return (paper ? PAPER_JUNK : JUNK).some((re) => re.test(t));
}

const TOP_RE = new RegExp(`^(?:[-*]\\s+)?${TOP_BULLET}\\s*(?=\\S)`, "u"), SUB_RE = new RegExp(`^(?:[-*]\\s+)?${SUB_BULLET}\\s*(?=\\S)`, "u");
const ALONE_BULLET = new RegExp(`^\\s*(?:${TOP_BULLET}|${SUB_BULLET}|[-–—])\\s*$`, "u");
const INLINE_BULLET = new RegExp(`\\s*(?=[●■❖➢⚫➔]\\s*\\S)|\\s*(?=•\\s*[A-Za-z(“"‘])`, "u");

function bullets(line) {
  const at = line.match(/^\s*/)[0];
  let t = line.slice(at.length);
  if (TOP_RE.test(t)) t = "- " + t.replace(TOP_RE, "").replace(/^[-–]\s+/, "");
  else if (SUB_RE.test(t)) return "    - " + t.replace(SUB_RE, "");
  else if (FAKE_BULLET.test(t)) t = "- " + t.replace(FAKE_BULLET, "");
  else if (/^[-–—][A-Za-z(“"]/.test(t)) t = "- " + t.slice(1);
  else if (/^[-–—]\d+(?:\.\d+)?\s*(?:%|to\b|-\d)/.test(t)) t = "- " + t.slice(1);
  else if (/^[–—]\s+\S/.test(t)) t = "- " + t.replace(/^[–—]\s+/, "");
  else if (/^\d{1,2}-\s*[A-Z]/.test(t)) t = t.replace(/^(\d{1,2})-\s*/, "$1. ");
  else if (/^\d{1,2}\.[A-Z][a-z]/.test(t)) t = t.replace(/^(\d{1,2})\./, "$1. ");
  else if (/^[><≥≤]\s*\d/.test(t)) t = "- " + t; // "> 20 kg: 20 ml/kg" is a value, not a quotation
  else return line.replace(/^\s*[★⭐☆]+\s*/u, "");
  return at.length > 3 && t.startsWith("- ") ? "    " + t : t;
}

const plainRun = (l) => !isBlank(l) && !isItem(l) && !isHeading(l) && !isFixed(l) && !isOption(l);
const JOINER = /(?:[,/–]|\b(?:and|or|of|the|with|by|to|in|for|from|a|an|is|are|as|than|which|that|into|be|on|at|was|were|has|have|may|can|if|when|not|causing|due))$/i;
const openBracket = (s) => (s.match(/\(/g) ?? []).length > (s.match(/\)/g) ?? []).length;

/** A line the page cut in half is joined to the half before it. In slides a new line is a new point, so only clear cuts are joined there. */
function joinBroken(lines, wrapped) {
  const out = [];
  let gap = false;
  for (const l of lines) {
    if (isBlank(l)) { gap = true; out.push(l); continue; }
    let at = out.length - 1;
    while (at >= 0 && isBlank(out[at])) at--;
    const prev = at >= 0 ? out[at] : undefined;
    const inBracket = prev !== undefined && /^\s*\d+\)/.test(l) && openBracket(prev.slice(-160));
    if (prev !== undefined && prev.length < 1500 && !isHeading(prev) && !isFixed(prev) && (plainRun(l) || inBracket)) {
      const p = prev.trimEnd(), t = l.trim(), tail = p.slice(-200);
      const cut = !/[.!?:;]\*{0,2}$/.test(p);
      const low = /^[a-z(,;]/.test(t) && !/^[a-z]?[A-Z]/.test(t), hang = JOINER.test(tail) || openBracket(tail);
      const joins = gap ? cut && low && hang && p.length > 24
        : wrapped ? cut && (low || hang || (p.length >= 78 && t.length > 2)) && !(p.length < 24 && !low)
          : cut && hang && (low || /(?:[,/–]|\b(?:and|or|of|the|with|by))$/i.test(tail)) && t.length > 2;
      if (joins) {
        out.length = at + 1;
        out[at] = `${p} ${t}`;
        gap = false;
        continue;
      }
    }
    gap = false;
    out.push(l);
  }
  return out;
}

const looksLikeTitle = (t) => t.length >= 3 && t.length <= 90 && words(t) <= 12 && !/[,;]$/.test(t) && !/[.!?]\s+\S/.test(t.replace(/\b(?:vs|Dr|St|No|e\.g|i\.e)\./gi, "")) && (!/[.!?]$/.test(t) || words(t) <= 5) && !/^[-–—(<>≤≥+]/.test(t) && !/^[a-z](?![A-Z])/.test(t) && !/^\d+(?:[.,]\d+)?\s*(?:%|mg|ml|g|kg|mmol|cm|mm|l|\/|-|–|days?|weeks?|months?|years?)\b/i.test(t) && !isItem(t) && !isFixed(t) && !isOption(t) && !/[→=|]/.test(t) && /[A-Za-z]{3}/.test(t);
const squash = (a) => a.toLowerCase().replace(/[^a-z0-9]/g, "");
const sameWords = (a, b) => squash(a) === squash(b) || squash(a).replace(/s$/, "") === squash(b).replace(/s$/, "");
const CONT = /\s*[-–—(]*\s*\b(?:cont(?:inued|inuation|['’]?d|\.{1,3}|…)?|ct['’]?d)\b[\s.)…]*$/i;
const numbersOf = (t) => (t.match(/\d+(?:[.,]\d+)?/g) ?? []).length;

function asTitle(text, known) {
  const t = bare(text).replace(/[\s.:–—-]+$/, "").replace(CONT, "").replace(/^(?:ct|cont)[.’']?d?\.?\s*(?=[A-Z])/i, "").replace(/^\d{1,2}[.)]\s*(?=[A-Za-z])/, "").replace(/([A-Za-z])\((?=[A-Za-z])/g, "$1 (").replace(/[\s:–—-]+$/, "").trim();
  const calm = calmCaps(t, known);
  return calm ? calm[0].toUpperCase() + calm.slice(1) : calm;
}

// Section names every medical note uses.
const SECTION = /^(?:(?:lecture |learning )?objectives?|(?:lecture )?outline|introduction|overview|background|definitions?|epidemiology|incidence|prevalence|a?etiology|(?:a?etiology|causes?|risk factors) (?:and|&) (?:a?etiology|pathogenesis|pathophysiology|risk factors)|causes?|risk factors|predisposing factors|pathogenesis|pathophysiology|pathology|classification|types|stages|staging|grading|severity|clinical (?:features|presentation|manifestations?|findings|assessment|significance|picture|staging)|(?:signs?|symptoms?)(?:\s*(?:and|&)\s*(?:signs?|symptoms?))?|presentation|history|(?:physical |general )?examination|evaluation|investigations?|work ?-?up|diagnosis|diagnostic (?:criteria|tests?|approach|work ?-?up)|differential(?: diagnos[ie]s)?|laboratory (?:findings|tests?|studies|diagnosis|investigations)|imaging|radiology|management|treatment(?: options)?|therapy|supportive (?:care|treatment)|complications?|prognosis|prevention|control|follow[- ]?up|summary|conclusions?|indications?|contraindications?|side effects|adverse effects|mechanism of action|anatomy|physiology|functions?|morphology|life cycle|transmission|screening|monitoring|key points|references)$/i;

/** The cover of a slide deck (who made it, colour guides) ends where the objectives or the first real section start. */
function dropCover(lines) {
  let seen = 0;
  for (let i = 0; i < lines.length && seen < 26; i++) {
    if (isBlank(lines[i])) continue;
    seen++;
    if (!/^(?:learning |lecture )?(?:objectives?|outlines?|introduction|definition|contents?)\b/i.test(bare(lines[i]).replace(/^[^A-Za-z]+/, ""))) continue;
    return [...lines.slice(0, i).filter((l) => /^#\s/.test(l) || isFixed(l) || isItem(l) || words(bare(l)) > 12), "", ...lines.slice(i)];
  }
  return lines;
}

/** Splits lines into blocks at the empty lines. */
function toBlocks(lines) {
  const blocks = [];
  let b = [];
  for (const l of lines) { if (isBlank(l)) { if (b.length) blocks.push(b); b = []; } else b.push(l); }
  if (b.length) blocks.push(b);
  return blocks;
}

const LABEL = /^\**([A-Z][^.!?:]{1,80}?)\s*\**\s*:\s*\**$/;
const TERM = /^([A-Z][A-Za-z0-9 ,&/()’'+-]{1,48}?)\s*:\s*(?=\S)|^([A-Z][A-Za-z ,&/()’']{1,48}?)\s[-–—]\s+(?=[A-Za-z])/;
const SENTENCE = /[.!?)”"]$/;

/** One block of loose lines becomes a paragraph when its lines are sentences, a list when they are points. */
function shapeBlock(block, known) {
  const out = [];
  let part = [];
  const flush = () => {
    if (!part.length) return;
    if (part.length === 1) out.push("", calmCaps(part[0], known), "");
    else if (part.every((l) => l.length > 45 && SENTENCE.test(l)) && part.filter((l) => TERM.test(l)).length < 2) {
      out.push("");
      for (let k = 0; k < part.length; k += 3) out.push(part.slice(k, k + 3).join(" "), "");
    } else {
      out.push("");
      const terms = part.filter((l) => TERM.test(l)).length >= 2;
      for (const l of part) out.push(`- ${terms ? l.replace(TERM, (m, a, b) => (words(a ?? b) <= 6 ? `**${(a ?? b).trim()}:** ` : m)) : calmCaps(l, known)}`);
      out.push("");
    }
    part = [];
  };
  for (const raw of block) {
    const l = raw.trim();
    if (!plainRun(raw)) {
      if (part.length === 1 && isItem(raw) && looksLikeTitle(part[0]) && words(part[0]) <= 9 && numbersOf(part[0]) < 2) { const name = asTitle(part[0], known); part = []; out.push("", `### ${name}`, ""); }
      flush(); out.push(raw); continue;
    }
    const label = l.match(LABEL);
    if (label && words(label[1]) <= 12) {
      flush();
      const name = asTitle(label[1], known);
      out.push("", SECTION.test(name) ? `### ${name}` : `**${name}:**`, "");
    } else part.push(l);
  }
  flush();
  return out;
}

/** The body of a slide or a page: single short lines that follow each other are the points of a list or the labels of a drawing. */
function shapeBody(blocks, known, headings) {
  const out = [];
  let run = [];
  const flush = () => {
    if (run.length > 1) { out.push(""); run.forEach((l) => out.push(`- ${calmCaps(l, known)}`)); out.push(""); }
    else if (run.length) out.push("", calmCaps(run[0], known), "");
    run = [];
  };
  blocks.forEach((b, k) => {
    const one = b.length === 1 && plainRun(b[0]) ? b[0].trim() : "";
    const small = (x) => x && x.length === 1 && plainRun(x[0]) && words(x[0]) <= 9 && !/[.!?:]$/.test(x[0].trim());
    if (one && headings && !LABEL.test(one) && looksLikeTitle(one) && words(one) <= 9 && numbersOf(one) < 2 && blocks[k + 1] && !small(blocks[k + 1]) && !run.length && !(small(blocks[k - 1]) && k > 0 && out[out.length - 1] !== "\u0001")) {
      out.push("", `${SECTION.test(asTitle(one, known)) ? "##" : "###"} ${asTitle(one, known)}`, "");
    } else if (small(b) && (small(blocks[k + 1]) || run.length)) run.push(one);
    else { flush(); out.push(...shapeBlock(b, known)); }
  });
  flush();
  return out;
}

/** A slide deck becomes a note: each slide's title is a heading, a slide without one carries on the last section. */
function fromSlides(lines, title, known) {
  const slides = [[]];
  for (const l of lines) {
    const m = l.match(/^#{1,4}\s*(?:slide|page)\s+\d+\s*[:.–-]?\s*(.*)$/i);
    if (m) slides.push(m[1].trim() ? [m[1].trim(), ""] : []);
    else slides[slides.length - 1].push(l);
  }
  const preface = slides.shift();
  const parsed = slides.map((s) => toBlocks(s.filter((l) => !isFixed(l) || isTable(l))));
  const pictures = slides.map((s) => s.filter((l) => isFixed(l) && !isTable(l)));
  const titleBlock = (b) => b && b.length === 1 && plainRun(b[0]) && looksLikeTitle(b[0].trim()) && numbersOf(b[0]) < 3;
  // many decks store the title box last
  let head = 0, tail = 0;
  for (const p of parsed) { if (p.length < 2) continue; const a = titleBlock(p[0]), z = titleBlock(p[p.length - 1]); if (a && !z) head++; else if (z && !a) tail++; }
  const out = [...preface];
  let last = "", before = "";
  parsed.forEach((blocks, k) => {
    // the cover: a name, a date, a department
    if (k === 0 && parsed.length > 3 && blocks.flat().every((l) => !isItem(l) && words(l) <= 12 && !/[.;]\s*$/.test(l.trim()))) blocks = [];
    const text = squash(blocks.flat().join(" "));
    if (text.length > 80 && text === before) blocks = [];
    if (text) before = text;
    let name = "";
    const first = titleBlock(blocks[0]), end = blocks.length > 1 && titleBlock(blocks[blocks.length - 1]);
    if (end && (!first || (tail > head * 1.5 && words(blocks[0][0]) > 0))) name = blocks.pop()[0];
    else if (first) name = blocks.shift()[0];
    else if (blocks[0]?.length > 1 && plainRun(blocks[0][0]) && looksLikeTitle(blocks[0][0].trim()) && words(blocks[0][0]) <= 6 && (SECTION.test(asTitle(blocks[0][0], known)) || blocks[0][0] === blocks[0][0].toUpperCase())) { name = blocks[0][0]; blocks[0] = blocks[0].slice(1); }
    const heading = name ? asTitle(name, known) : "";
    const body = [...pictures[k], "", ...shapeBody(blocks, known, false)];
    if (heading.length > 2 && !sameWords(heading, last) && !sameWords(heading, title)) { out.push("", `## ${heading}`, ""); last = heading; }
    out.push("", ...body, "");
  });
  return out;
}

/** Text copied from a PDF: titles stand alone or end in a colon, bullets are already marked. */
function fromPages(lines, title, known) {
  const out = [];
  let last = "";
  const say = (level, name) => {
    const h = asTitle(name, known);
    if (h.length < 3) return;
    if (!sameWords(h, last) && !sameWords(h, title)) { out.push("", `${level} ${h}`, ""); last = h; }
  };
  const text = (i, step) => { let j = i + step; while (j >= 0 && j < lines.length && isBlank(lines[j])) j += step; return lines[j] ?? ""; };
  const pass = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], t = l.trim();
    // "- Causes:" with points under it is a label, not a point
    const item = l.match(/^- \**([A-Z][^:]{1,60}?)\**\s*:\**$/);
    if (item && isItem(lines[i + 1] ?? "")) { pass.push("", `${item[1].trim()}:`, ""); continue; }
    // "Causes: - Up to 50% are idiopathic"
    const led = plainRun(l) && t.match(/^([A-Z][A-Za-z &/()-]{2,44}):\s*-\s*(\S.*)$/);
    if (led) { pass.push("", `${led[1]}:`, "", `- ${led[2]}`); continue; }
    const numbered = t.match(/^\d{1,2}[.)]\s*([A-Z].*?):?$/)?.[1];
    const no = Number(t.match(/^\d{1,2}/)?.[0]), nn = Number(text(i, 1).match(/^\s*(\d{1,2})[.)]/)?.[1] ?? -1), pn = Number(text(i, -1).match(/^\s*(\d{1,2})[.)]/)?.[1] ?? -1);
    if (numbered && words(numbered) <= 9 && looksLikeTitle(numbered) && numbersOf(numbered) < 2 && text(i, 1) && nn !== no + 1 && pn !== no - 1) { pass.push("", `\u0002${numbered}`, ""); continue; }
    pass.push(l);
  }
  const blocks = toBlocks(pass);
  for (let k = 0; k < blocks.length; k++) {
    const b = blocks[k], one = b.length === 1 ? b[0].trim() : "", next = blocks[k + 1];
    if (one.startsWith("\u0002")) { say("##", one.slice(1)); continue; }
    if (isHeading(one)) { out.push("", one, ""); last = one.replace(/^#+\s*/, ""); continue; }
    const label = b[0].trim().match(LABEL);
    if (label && plainRun(b[0]) && words(label[1]) <= 9 && (b.length > 1 || next)) {
      const name = asTitle(label[1], known);
      if (SECTION.test(name)) say("##", name); else out.push("", `**${name}:**`, "");
      if (b.length > 1) out.push(...shapeBlock(b.slice(1), known));
      continue;
    }
    const alone = (x) => x && x.length === 1 && !x[0].startsWith("\u0002") && plainRun(x[0]) && !LABEL.test(x[0].trim()) && looksLikeTitle(x[0].trim()) && words(x[0]) <= 8 && numbersOf(x[0]) < 2;
    if (alone(b) && next && !(next.length === 1 && numbersOf(next[0]) > 2)) {
      if (SECTION.test(asTitle(one, known)) || (!alone(next) && !alone(blocks[k - 1]))) { say("##", one); continue; }
      // several short lines in a row are the labels of a lost drawing or table
      const run = [];
      while (k < blocks.length && alone(blocks[k]) && !SECTION.test(asTitle(blocks[k][0], known))) run.push(blocks[k++][0].trim());
      k--;
      if (run.length > 1 && blocks[k + 1] && !alone(blocks[k + 1]) && isItem(blocks[k + 1][0])) { const h = run.pop(); if (run.length > 1) out.push("", ...run.map((r) => `- ${calmCaps(r, known)}`), ""); else out.push("", calmCaps(run[0], known), ""); say("##", h); continue; }
      if (run.length > 1) out.push("", ...run.map((r) => `- ${calmCaps(r, known)}`), ""); else out.push("", calmCaps(run[0], known), "");
      continue;
    }
    out.push(...shapeBlock(b, known));
  }
  return out;
}

/** A heading with nothing under it is either a parent (the next one steps down a level) or the trace of a lost picture. */
function settleHeadings(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const h = lines[i].match(/^(#{2,4})\s+(.*)$/);
    if (!h) { out.push(lines[i]); continue; }
    let j = i + 1;
    while (j < lines.length && isBlank(lines[j])) j++;
    const n = (lines[j] ?? "").match(/^(#{1,4})\s/);
    if (j >= lines.length || (n && n[1].length <= h[1].length)) continue;
    out.push(lines[i]);
  }
  return out;
}

/** True when nearly every word of the first text is in the second one too. */
function saysAgain(first, second) {
  const have = new Set(second.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []), asked = first.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
  return asked.filter((w) => !have.has(w)).length <= asked.length * 0.01;
}

/** A heading saved on one line with its whole list: "### Causes 1. Haemolysis 2. Cholestasis 3. …" or "### Pathway - Haem - Biliverdin". */
function unrollHeading(l) {
  const m = l.match(/^(#{1,6}\s+)(.*)$/);
  if (!m || m[2].length < 40) return l;
  const lead = m[2].match(/^(Summary|Key Points|Overview|Introduction)\s+(?:- )?(?=[A-Z][^\n]{60,})/);
  if (lead && !/ - (?=\S)/.test(m[2].slice(lead[0].length))) return `${m[1]}${lead[1]}\n\n${m[2].slice(lead[0].length)}`;
  const dashed = m[2].split(/\s+-\s+(?=\S)/);
  if (dashed.length > 2 && dashed[0].length <= 90) return `${m[1]}${dashed[0]}\n\n${dashed.slice(1).map((x) => `- ${x}`).join("\n")}`;
  const parts = [];
  let rest = m[2];
  for (let n = 1; ; n++) {
    const at = rest.search(new RegExp(`\\s${n}\\.\\s+\\S`));
    if (at < 0) break;
    parts.push(rest.slice(0, at).trim());
    rest = rest.slice(at + 1);
  }
  parts.push(rest.trim());
  return parts.length > 3 && parts[0].length > 2 && parts[0].length <= 90 ? `${m[1]}${parts[0]}\n\n${parts.slice(1).join("\n")}` : l;
}

/** Headings an old generator glued to the text around them. */
function splitHeadings(t) {
  return t
    .replace(/^([ \t]*[-*][ \t]+)[-*•][ \t]+(?=\S)/gm, "$1")
    // "### Types| Feature | HSV-1 |": the heading, then the first row of its table
    .replace(/^(#{1,6}[ \t]+[^|\n]+?)[ \t]*\|[ \t]*([^\n]*\|)[ \t]*\n(?=[ \t]*\|)/gm, (_, head, row) => `${head.replace(/([a-z]{3})(?=[A-Z][a-z]+ )/, "$1\n\n")}\n\n| ${row}\n`)
    .replace(/^(#{1,6}[ \t]+)([^#\n]{3,60})\n+(?=#{1,6}[ \t]+\2(?:[ \t][^\n]*)?$)/gm, "")
    // several points on one line: "- **A**: … - **B**: …"
    .replace(/^- [^\n]* - \*\*[^\n]*$/gm, (l) => l.replace(/[ \t]+- (?=\*\*[^*\n]+\*\*)/g, "\n- "))
    .replace(/^(#{1,6}[ \t]+[^\n]*?\S)[ \t]*(#{2,6}[ \t]+\S)/gm, "$1\n\n$2")
    .replace(/^(#{1,6}[ \t]+[^\n]*?\S)[ \t]*(#{2,6}[ \t]+\S)/gm, "$1\n\n$2")
    .replace(/^\s*[-*]\s+(#{2,4}\s+\S)/gm, "$1")
    .replace(/^(#{1,6}[ \t][^\n]*?)[ \t]*-{3,}[ \t]*$/gm, "$1\n")
    .replace(/^(#{1,6}[ \t][^\n!]*?)[ \t]*(!\[[^\]\n]*\]\([^)\n]+\))/gm, "$1\n\n$2\n")
    .replace(/^(#{1,6}[ \t]+[^\n]{3,80}?[a-z)*])[-–][ \t]+(?=[A-Z*])/gm, "$1\n- ")
    .replace(/^(#{1,6}[ \t]+[^\n]{2,90}?(?:[a-z)?]|[a-z)]\*\*))(["“]?[A-Z][a-z]*[ ,'’][^\n]{40,})$/gm, "$1\n\n$2")
    .replace(/^(#{1,6}[ \t]+[^\n*]{3,90}?[A-Za-z)])(\*\*[A-Z0-9][^\n]*)$/gm, "$1\n\n$2")
    .replace(/^(#{1,6}[ \t]+[^\n]{6,90}?)[ \t]*(\*\([^\n]{12,}\)\*)[ \t]*$/gm, "$1\n\n$2")
    .split("\n").map(unrollHeading).join("\n");
}

const QUESTION_KIND = /mcq|essay|paper|exam|question|bank|quiz|osce|spot/i;
export function isQuestionPage(content, kind = "") {
  if (QUESTION_KIND.test(kind)) return true;
  // a note that ends with a few practice questions is still a note
  const lines = String(content ?? "").replace(/\\n/g, " ").split("\n").filter((l) => l.trim());
  const options = lines.filter((l) => /^\s*(?:[-*]\s+)?\(?[A-Ea-e][.)]\s*\S/.test(l)).length;
  const answers = lines.filter((l) => /^\W*(?:Correct |Model )?Answers?\W*:/i.test(l)).length;
  return (options >= 12 && options / lines.length > 0.3) || (answers >= 4 && answers / lines.length > 0.06);
}
const TOP_LINES = new RegExp(`^\\s*${TOP_BULLET}`, "gmu");
/** Text lifted from slides or a scan, not written as an article. */
export function isRawSlides(content) {
  const c = String(content ?? "");
  return /^\W*collection\s*:/im.test(c) || /^#{1,4}\s*slide\s+\d+\s*$/im.test(c) || (c.match(TOP_LINES) ?? []).length >= 5;
}

const PICTOGRAPH = /[\u{1F000}-\u{1FAFF}\u2600-\u26ff\u2702-\u2712\u2716-\u27bf\u2b50\u2b55\ufe0f\u20e3]/gu;

/** An odd number of ** in a line leaves stars on the page: the one without a partner goes. */
function pairStars(l) {
  const n = (l.match(/\*\*/g) ?? []).length;
  if (n % 2 === 0) return l;
  const at = /^\s*(?:[-*]\s+|\d+[.)]\s+)?\*\*/.test(l) && n === 1 ? l.indexOf("**") : l.lastIndexOf("**");
  return l.slice(0, at) + l.slice(at + 2);
}

const MISSPELT = [[/\bshedule/g, "schedule"], [/\bcirrosis/g, "cirrhosis"], [/\bacquried/gi, "acquired"], [/\bdevelopement/g, "development"], [/\breplacemnt/g, "replacement"]];

/**
 * "10. OSTEOPOROSIS PRESENTATION-1" -> "Osteoporosis", "L12-Malaria" -> "Malaria". Only file-name clutter goes.
 * @param {string} title
 */
export function cleanNoteTitle(title) {
  const t = String(title ?? "").replace(/^#+\s*/, "").replace(/\s+/g, " ").trim();
  let c = t.replace(/\.(?:pptx?|pdf|docx?)\b/gi, "")
    .replace(/^\d{1,2}(?:[.)]\s*|\s*-\s*|\s(?!(?:key|high|must|top|best|steps?|marks?|cases?|essays?|mcqs?|saqs?|questions?|[a-z]+ (?:mcqs?|questions?))\b))(?:[a-c]\)\s*)?(?=[A-Za-z]{2})|^\d[a-c]\s+(?=[A-Za-z])/, "")
    .replace(/^(?:l|lecture\s?)\d{1,2}\s*-?\s*(?=[A-Za-z]{2})/i, "").replace(/^wk\s*\d+\s+/i, "");
  const tail = /\s*(?:\((?:\d)\)|\b(?:mku\s+)?p[pt]t(?:\s+mku)?|\bmb\s?chb(?:\s+(?:iv|v|\d{4}))?|[\s-]presentation|\bfinal\s?\d{4}|\bngugi)\s*$|(?<name>[A-Za-z)])\s*-\s*\d(?:-\d)*$/i;
  for (let i = 0; i < 4; i++) c = c.replace(tail, "$<name>");
  c = c.replace(/([A-Za-z]{2,})\s*&\s*(?=[A-Za-z]{2})/g, "$1 & ").trim();
  if (c.replace(/[^A-Za-z]/g, "").length < 2) c = t;
  c = c.replace(/\s+[—–-]\s+notes$/i, "").replace(/\s*[:–—-]\s*clinical revision guide$/i, "");
  if (c === c.toUpperCase()) c = calmCaps(c);
  for (const [wrong, right] of MISSPELT) c = c.replace(wrong, right);
  return c && c[0].toUpperCase() + c.slice(1);
}

/**
 * @param {string} content
 * @param {{ title?: string, kind?: string }} [about]
 */
/** A table that was saved on one line ("Zones | Zone | Site | |---|---| | 1 | Portal |") gets its rows back. */
function unrollTable(l) {
  if (!/\|\s*:?-{3,}/.test(l) || !/[A-Za-z]/.test(l)) return l;
  const from = l.indexOf("|"), to = l.lastIndexOf("|");
  const cells = l.slice(from + 1, to).replace(/\\\|/g, "\u0001").split("|").map((c) => c.trim());
  const rule = cells.findIndex((c) => /^:?-{3,}:?$/.test(c));
  let n = 0;
  while (/^:?-{3,}:?$/.test(cells[rule + n] ?? "")) n++;
  if (n < 2 || rule !== n + 1) return l;
  const rows = [];
  for (let i = 0; i < cells.length; i += n + 1) {
    if (i && cells[i - 1] !== "") return l; // the rows do not line up: leave it as it was
    rows.push(`| ${cells.slice(i, i + n).join(" | ")} |`);
  }
  const tail = l.slice(to + 1).trim();
  return `${from > 0 && l.slice(0, from).trim() ? `${l.slice(0, from).trim()}\n\n` : ""}${rows.join("\n").replace(/\u0001/g, "\\|")}${tail ? `\n\n${tail}` : ""}`;
}

/** Choices saved on one line without spaces ("a) Bone marrowb) Thymusc) Spleen") get a line each. The words are not touched. */
function splitChoices(l) {
  if (isFixed(l) || isHeading(l) || !/b\)/.test(l)) return [l];
  const cuts = [];
  let from = 0;
  for (const letter of "abcdefgh") {
    let at = from, found = -1;
    while ((at = l.indexOf(`${letter})`, at)) >= 0) {
      const before = l.slice(cuts.length ? cuts[cuts.length - 1] : 0, at);
      // "(ice)" closes a bracket and "(b)" names a part: neither starts a choice
      if (!openBracket(before) && (cuts.length || at === 0 || /[^A-Za-z(]$/.test(before))) { found = at; break; }
      at++;
    }
    if (found < 0) break;
    cuts.push(found);
    from = found + 2;
  }
  if (cuts.length < 3) return [l];
  const parts = [l.slice(0, cuts[0]), ...cuts.map((c, i) => l.slice(c, cuts[i + 1]))];
  // a "**" at the end of one part opens the bold of the next
  for (let i = 0; i < parts.length - 1; i++) if (/\*\*\s*$/.test(parts[i]) && (parts[i].match(/\*\*/g) ?? []).length % 2) { parts[i] = parts[i].replace(/\*\*\s*$/, ""); parts[i + 1] = `**${parts[i + 1]}`; }
  const last = parts.pop(), end = last.search(/\*{0,2}\s*(?:Correct |Model )?Answers?\s*[:：]/i);
  parts.push(...(end > 0 ? [last.slice(0, end), last.slice(end)] : [last]));
  return parts.map((x) => x.trim()).filter(Boolean).map((x) => x.replace(/^(\**)([a-h])\)\s*/, (_, b, c) => `${b}${c.toUpperCase()}. `));
}

/** Give a note real headings when it only has bold labels or very small ones, and break walls of text at the end of a sentence. */
function layOut(lines) {
  // a whole passage stored as a heading is a passage
  lines = lines.map((l) => (isHeading(l) && l.length > 400 ? l.replace(/^#+\s+/, "").replace(/\*\*/g, "") : l));
  const heads = lines.filter(isHeading);
  if (heads.length && !heads.some((l) => /^#{1,3}\s/.test(l))) {
    const up = Math.min(...heads.map((l) => l.indexOf(" "))) - 2;
    lines = lines.map((l) => (isHeading(l) ? l.slice(up) : l));
  } else if (!heads.length) {
    const label = (l, i) => /^\*\*(?:\d{1,2}[.)]\s*)?[^*:]{3,80}\*\*$/.test(l.trim()) && isBlank(lines[i + 1] ?? "");
    if (lines.filter(label).length > 1) lines = lines.map((l, i) => (label(l, i) ? `## ${l.trim().slice(2, -2)}` : l));
  }
  // a whole list run together on one line: "- Mallory bodies = … - Councilman bodies = …"
  lines = lines.flatMap((l) => {
    if (l.length < 400 || isFixed(l) || isHeading(l)) return [l];
    const items = l.trim().split(/\s+-\s+(?=(?:\*\*|["“])?[A-Z][^\n]{8,})/);
    if (items.length < 3) return [l];
    return items.map((x, i) => (i || /^- /.test(x) ? `- ${x.replace(/^- /, "")}` : x));
  });
  return lines.flatMap((l) => {
    if (/^- /.test(l) && l.length > 1200) l = l.slice(2);
    if (l.length < 900 || !(plainRun(l) || l.length > 1200) || isFixed(l) || isHeading(l)) return [l];
    const parts = [""];
    for (const piece of l.split(/([a-z0-9)%][.!?]\s+)(?=[A-Z])/)) {
      parts[parts.length - 1] += piece;
      if (/[.!?]\s+$/.test(piece) && parts[parts.length - 1].length > 380) parts.push("");
    }
    return parts.filter((x) => x.trim()).flatMap((x) => [x.trim(), ""]);
  });
}

/** A page written as HTML, in the plain layout every other note uses. */
export function htmlToMarkdown(html) {
  return String(html || "")
      .replace(/<!--[\s\S]*?-->/g, "")
      // the pictures of the paper stay pictures
      .replace(/<figure\b[^>]*>([\s\S]*?)<\/figure>/gi, (m, inner) => {
        const url = inner.match(/<img\b[^>]*?\ssrc=["'](https?:[^"'\s]+)["']/i)?.[1];
        const caption = (inner.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1] ?? inner.match(/\salt=["']([^"']*)/i)?.[1] ?? "").replace(/<[^>]+>/g, " ").replace(/[[\]]/g, "").replace(/\s+/g, " ").trim();
        return url ? `\n\n![${caption}](${url})\n\n` : m;
      })
      .replace(/<img\b([^>]*)>/gi, (_m, inner) => {
        const url = inner.match(/\ssrc=["'](https?:[^"'\s]+)["']/i)?.[1];
        return url ? `\n\n![${(inner.match(/\salt=["']([^"']*)/i)?.[1] ?? "").replace(/[[\]]/g, "")}](${url})\n\n` : " ";
      })
      // a table keeps its rows and its heading row
      .replace(/<table\b[^>]*>([\s\S]*?)<\/table>/gi, (_m, inner) => {
        const rows = [...inner.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => [...r[1].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => c[1].replace(/<br\s*\/?>/gi, "; ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").replace(/\|/g, "/").trim())).filter((r) => r.length);
        if (!rows.length) return "\n";
        return `\n\n${[rows[0], rows[0].map(() => "---"), ...rows.slice(1)].map((r) => `| ${r.join(" | ")} |`).join("\n")}\n\n`;
      })
      .replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi, (m, inner) => { if (/<[ou]l\b/i.test(inner)) return m; let n = 0; return `\n${inner.replace(/<li\b[^>]*>\s*/gi, () => `${++n}. `)}\n`; })
      .replace(/<(?:strong|b)\b[^>]*>/gi, "**")
      .replace(/<\/(?:strong|b)>/gi, "**")
      .replace(/<(?:em|i)\b[^>]*>/gi, "*")
      .replace(/<\/(?:em|i)>/gi, "*")
      .replace(/<code\b[^>]*>/gi, "`")
      .replace(/<\/code>/gi, "`")
      .replace(/<h([1-6])\b[^>]*>/gi, (_m, level) => "\n" + "#".repeat(Number(level)) + " ")
      .replace(/<br\s*\/?\s*>|<hr\b[^>]*>/gi, "\n")
      .replace(/<li\b[^>]*>/gi, "- ")
      .replace(/<\/(?:p|div|section|article|h[1-6]|li|tr|blockquote|ul|ol|table)>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/gi, " ")
    .replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n").trim();
}

/** An apostrophe that was saved twice: "the infant''s heart rate". */
const DOUBLED = /([A-Za-z])''(?=(?:s|t|re|ll|ve|d|m)\b)/g;

export function cleanNote(content, about = {}) {
  const src = String(content ?? "");
  if (!src.trim()) return src;
  // a web-page figure inside a written note becomes an ordinary picture with its caption
  const tag = (s) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (/<figure/i.test(src) && !/<\/(?:p|h[1-6]|table|section)>/i.test(src)) return cleanNote(src.replace(/<figure[^>]*>([\s\S]*?)<\/figure>/gi, (_, inner) => {
    const url = inner.match(/<img[^>]*?\ssrc=["'](https?:[^"'\s]+)/i)?.[1];
    const caption = tag(inner.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1] ?? inner.match(/\salt=["']([^"']*)/i)?.[1] ?? "").replace(/[\[\]]/g, "");
    return url ? `\n\n![${caption}](${url})\n\n` : `\n${tag(inner)}\n`;
  }).replace(/<\/?figure[^>]*>/gi, "\n"), about);
  if (/<\/(?:p|h[1-6]|table|section)>/i.test(src)) {
    // half a web page, half plain text with ## marks: one layout for both, or the marks show on the page
    const text = src.replace(DOUBLED, "$1'");
    return /^#{2,4}\s+\S/m.test(text) ? cleanNote(htmlToMarkdown(text), about) : text;
  }
  const { kind = "" } = about, title = cleanNoteTitle(about.title);
  const paper = isQuestionPage(src, kind), raw = isRawSlides(src);
  let t = cleanCharacters(src.replace(/<\/?div[^>]*>/gi, "\n").replace(/<br\s*\/?>/gi, (_, at) => (/^\s*\|/.test(src.slice(src.lastIndexOf("\n", at) + 1, at)) ? "; " : "\n")));
  // "Ct. epidemiology" on a slide only says that the slide before goes on
  if (raw) t = t.replace(/^(#{0,4}[ \t]*)(?:Ct\.?|CT(?= [a-z]{6}))[ \t]*([a-zA-Z])(?=[a-z]{3})/gm, (_, h, c) => h + c.toUpperCase());
  t = t.replace(/^(\s*)(https?:\/\/\S+\.(?:jpe?g|png|webp))\s*$/gim, "$1![Page of the original paper]($2)");

  {
    // an old generator printed the whole note twice: once broken under "Key Points", once properly under "Detailed Notes"
    const cut = t.search(/^#{1,3}\s*Detailed Notes\s*(?:$|#)/im);
    if (cut > 0 && /^\s*-\s+#{1,4}\s/m.test(t.slice(0, cut))) {
      const first = t.slice(0, cut), rest = t.slice(cut).replace(/^#{1,3}\s*Detailed Notes\s*/i, ""), points = first.search(/^#{1,3}\s*Key Points\s*$/im);
      if (!paper || saysAgain(first, rest)) t = rest;
      else if (points > 0 && saysAgain(first.slice(points), first.slice(0, points) + rest)) t = first.slice(0, points) + rest; // the summary was said once only
    }
  }
  t = splitHeadings(t.split("\n").map(unrollTable).join("\n"));
  if (/[\uf000-\uf0ff]/.test(t)) t = t.replace(/[\uf000-\uf0ff]/g, (c, at) => (/(?:^|\n)\s*$/.test(t.slice(Math.max(0, at - 12), at)) ? c : SYMBOL_FONT[c] ?? " "));

  let lines = t.split("\n").map((l) => l.replace(/[ \t]+$/, "")).filter((l) => /^#{1,4}\s*slide\s+\d+/i.test(l) || !isJunkLine(l, paper));
  lines = lines.flatMap(splitChoices);
  // choices and answers typed as bullets are still choices and answers
  if (paper || lines.filter((l) => /^\s*- [a-e]\)\s/.test(l)).length >= 20) lines = lines.filter((l) => !/^\W*choices\W*$/i.test(l)).map((l) => l.replace(/^\s*- \**([a-e])\)\s+(?=\S)/, (_, c) => `${c.toUpperCase()}. `).replace(/^\s*- \*\*((?:Correct |Model )?Answer)\*\*\s*:/i, "**$1:**").replace(/^\s*- \*\*(Explanation|Evaluation|Rationale)\*\*\s*:/i, "Explanation:"));
  const known = knownWords(t);
  // the cover of an exam names the school, not the subject
  let seenLines = 0;
  lines = lines.filter((l) => isBlank(l) || seenLines++ > 14 || !/^(?:mount kenya university|(?:the )?(?:school|faculty|college|department) of [a-z ,&]{4,60}|bachelor of medicine(?: and| &) bachelor of surgery(?: \(?mbchb\)?)?|medical school|mku)[.,]?$/i.test(bare(l)));
  if (paper) return finish(lines.map((l) => (raw ? bullets(l) : l)), known, true);

  if (raw) {
    const slides = /^#{1,4}\s*slide\s+\d+\s*$/im.test(t);
    // a bullet on its own line belongs to the next line
    for (let i = 0; i < lines.length; i++) {
      if (!ALONE_BULLET.test(lines[i])) continue;
      let j = i + 1; while (j < lines.length && isBlank(lines[j])) j++;
      if (j < lines.length && plainRun(lines[j])) lines[j] = `- ${lines[j].trim()}`;
      lines[i] = "";
    }
    // "Wilson's disease ● Less copper leaves the body": the label, then its points
    lines = lines.flatMap((l) => (isFixed(l) ? [l] : l.split(INLINE_BULLET))).filter((l) => !/^\s*\d{1,3}\s*$/.test(l));
    if (!slides) lines = dropCover(lines);
    // words that lost the space between them when the slide was read: "PathophysiologyEarly changes"
    lines = lines.map((l) => (isFixed(l) ? l : l.replace(/([a-z]{3,}|[a-z]\))(?=[A-Z][a-z]{3,})/g, (m, w, at) => (/(?:^|[^A-Za-z])(?:Mac|Mc|Fibro|Quanti|Cyber|You|Power|Whats|Stat|Medline|Ompath)$/.test(l.slice(Math.max(0, at - 1), at + w.length)) ? m : `${w} `)).replace(/\b(?:of|in|with|and|for|to|by)the\b/g, (m) => `${m.slice(0, -3)} the`)));
    lines = joinBroken(lines.map((l) => (isFixed(l) || isHeading(l) ? l : bullets(l).replace(/^\s{1,3}(?=\S)/, "").replace(/(\S)[ \t]{2,}/g, "$1 "))), !slides);
    lines = (slides ? fromSlides(lines, title, known) : fromPages(lines, title, known)).filter((l) => isBlank(l) || (!/^\s*[-*]\s*$/.test(l) && !isJunkLine(l)));
    // deeper points only make sense under a point
    let under = false;
    lines = lines.map((l) => { if (isBlank(l)) return l; const deep = /^ {4}- /.test(l); const shown = deep && !under ? l.trim() : l; under = /^- /.test(l) || (deep && under); return shown; });
    lines = settleHeadings(lines);
    if (lines.filter((l) => /^##\s/.test(l)).length < 3) lines = lines.map((l) => l.replace(/^###\s/, "## "));
  }
  // the page already shows the title
  if (raw && title) lines = lines.map((l) => (plainRun(l) && l.length < 90 && sameWords(l, title) ? "" : l));
  const top = lines.findIndex((l) => !isBlank(l));
  if (top >= 0 && /^#{1,2}\s/.test(lines[top]) && title && [lines[top].replace(/^#+\s*/, ""), cleanNoteTitle(lines[top])].some((h) => sameWords(h, title))) lines[top] = "";
  return finish(layOut(lines), known, false);
}

function finish(lines, known, paper) {
  let fence = false;
  const shown = lines.map((l) => {
    if (/^\s*```/.test(l)) { fence = !fence; return l; }
    if (fence) return l;
    if (isTable(l)) return paper ? l : l.replace(/\|\s*(?:✅|✔️?|✓)\s*(?=\|)/gu, "| Yes ").replace(/\|\s*(?:❌|✗|✖️?)\s*(?=\|)/gu, "| No ").replace(PICTOGRAPH, "");
    const h = l.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      const text = calmCaps(h[2].replace(PICTOGRAPH, "").replace(/\*\*/g, "").replace(/\s*:$/, "").replace(/\s{2,}/g, " ").trim(), known);
      if (!/[A-Za-z0-9]/.test(text)) return "";
      // a heading that is really a sentence reads as one
      if (!paper && ((words(text) > 16 && !/\?$/.test(text)) || (words(text) > 9 && /[a-z]\.$/.test(text)))) return `\n${text}\n`;
      return `${h[1]} ${text}`;
    }
    let s = pairStars(l);
    if (!paper) s = s.replace(PICTOGRAPH, "").replace(/^(\s*)[★☆]+\s*/, "$1").replace(/^(\s*)\*\*([^*]+)\*\*(:?)\s*$/, (_, at, body, colon) => `${at}**${calmCaps(body, known)}**${colon}`);
    return s;
  });
  while (shown.length && /^\s*(?:-{3,}|\*{3,})?\s*$/.test(shown[0])) shown.shift();
  return shown.join("\n")
    .replace(/^#{1,6}[ \t]*$/gm, "")
    .replace(/([a-zA-Z)])((?:Location|Site|Function|Purpose|Product|Definition): )/g, (m, a, b) => (a === "\n" ? m : `${a}\n\n${b}`))
    .replace(/(\*\*[^*\n]+?\*\*:|\*\*[^*\n]+?:\*\*)(?=[A-Za-z0-9(])/g, "$1 ")
    .replace(/[ \t]+([,;])(?=\s)/g, "$1")
    // a colon inside a web address is written so that no later step takes it for punctuation
    .replace(/(!?\[[^\]\n]*\]\()(https?:\/\/)([^)\s]+)\)/g, (m, name, a, b) => (name[0] === "!" ? m : `${name}${a}${b.replace(/:/g, "%3A")})`))
    .replace(/\([ \t]+(?=\S)/g, "(").replace(/([^\s|])[ \t]+\)/g, "$1)")
    .replace(/^([ ]*- .*)\n\n+(?=[ ]*- )/gm, "$1\n")
    .replace(/^(#{1,6}\s.*)\n(?=\S)/gm, "$1\n\n")
    .replace(/([^\n])\n(?=#{1,6}\s)/g, "$1\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim() + "\n";
}

const GENERIC_LEAD = /study notes:|structured coverage of|structured study notes|structured exam questions|organi[sz]ed questions, answers|study resource for|clear notes, key points|including the learning outcomes|^clinical revision guide covering|download the file|^year \d .{3,60}: (?:practice|saqs|laqs|mcqs)|full notes on|free study material|study notes(?: on .{0,60})? with key points|^(?:notes|study material|revision notes) (?:on|for)\b.{0,80}$|ompath\s?study/i;
/** True when a stored description says nothing about the topic ("Full notes on OmpathStudy. Free study material..."). */
export const isGenericLead = (text) => GENERIC_LEAD.test(String(text ?? ""));

/**
 * The first real sentence of a cleaned note, for the line under its title and for search results. Never a heading, an objective, a label or a question.
 * @param {string} cleaned
 */
export function leadSentence(cleaned, max = 230) {
  let skip = false, spare = "";
  const topics = [];
  for (const l of String(cleaned ?? "").split("\n")) {
    const h = l.match(/^#{1,6}\s+(.*)$/);
    if (h) { skip = /objectives?|outline|contents|references|key words|abbreviations/i.test(h[1]); if (!skip && /^##\s/.test(l)) topics.push(h[1].replace(/^\d+[.)]\s*/, "")); continue; }
    if (skip || isBlank(l) || isFixed(l) || /^\s*>|^\s*\*\*[^*]+\*\*:?\s*$/.test(l)) continue;
    const item = isItem(l), t = l.replace(/^\s*(?:[-*+]|\d{1,2}[.)])\s+/, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\*+/g, "").replace(/\s+/g, " ").trim();
    if (t.length < 50 || !/^[A-Z“"]/.test(t) || /[?:]$/.test(t) || isOption(t) || /^(?:by the end|at the end|describe|define|discuss|explain|list|outline|to (?:know|understand|describe)|answer|explanation|note|instructions|question|part \d|continuing|full guide|source|reference)\b/i.test(t) || numbersOf(t) > 6 || / - .* - /.test(t)) continue;
    let out = t.replace(/^(?:definition|introduction|overview|summary)\s*:\s*(?=[A-Z])/i, "");
    if (t.length > max) { const cut = t.slice(0, max), end = cut.lastIndexOf(". "); out = end > 50 ? cut.slice(0, end + 1) : `${cut.replace(/[\s,;:(–-]+\S*$/, "")}…`; }
    if (!/[.!…)”"]$/.test(out)) out += ".";
    if (!item) return out;
    spare ||= out;
  }
  if (spare) return spare;
  return topics.length > 2 ? `Covers ${topics.slice(0, 4).map((x) => x.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())).join(", ")}.` : "";
}

/** What is still wrong with a cleaned note. New posts must come back empty before they are published. */
export function noteFaults(content, about = {}) {
  const c = cleanNote(content, about), paper = isQuestionPage(content, about.kind), faults = [];
  const lines = c.split("\n").filter((l) => l.trim());
  const count = (re) => (c.match(re) ?? []).length;
  if (/<\/(?:p|h[1-6]|table)>/i.test(c)) return faults; // written as a web page, shown by its own renderer
  if (count(/[\ue000-\uf8ff\ufffd]/g) || (String(content ?? "").match(/[\u{f0000}-\u{10ffff}]/gu) ?? []).length > 5) faults.push("symbols that do not show");
  if (count(/\\n/g) > 2) faults.push("typed line breaks");
  if (count(/^#{1,6}\s*$/gm)) faults.push("empty headings");
  if (count(/\\(?:frac|text|mathrm|rightarrow|times)\b/g)) faults.push("formulas left as code");
  if (!paper && c.length > 3000 && count(/^#{2,4}\s/gm) < 2) faults.push("no headings");
  if (!paper && lines.some((l) => !/^\s*(?:\||!\[)/.test(l) && l.length > 1500)) faults.push("a wall of text");
  if (!paper && words(c) < 60) faults.push("almost nothing to read");
  const prose = c.replace(/!\[[^\]]*\]\([^)]*\)|\]\([^)]*\)|https?:\/\/\S+/g, " ");
  const scan = (prose.match(/\b[a-z]+[A-Z][a-z]+[A-Z]\w*|\b[b-df-hj-np-tv-xz]{5,}\b|[A-Za-z][|¢€¥«»][A-Za-z]|[~^]{2,}/g) ?? []).length;
  if (scan > 8 && scan / Math.max(1, words(prose)) > 0.006) faults.push("badly read scan");
  return faults;
}

const DUMP_MARK = /^\W*(?:source\s+)?collection\s*:|collection\s*:\s*4TH YEAR ALL NOTES/im;
const MOODLE = /\bnot yet answered\b|\bflag question\b|\bmarked out of \d|\battempt \d+ of \d+\b|\bquiz navigation\b/i;
const AI_REPLY = /\bplease (?:provide|paste|share|send)\s+(?:me\s+)?(?:with\s+)?(?:the|your|any)\s+(?:\w+\s+){0,3}(?:content|text|notes?|article|material)\b|\bas an ai\b|\bi(?:'|’)m (?:sorry|unable)\b[^.]{0,60}\b(?:help|assist|provide|cannot|can(?:'|’)t|unable|read|see)\b|\bi (?:cannot|can(?:'|’)t) (?:help|assist|provide|see|read|access)\b|^\W*(?:sure|certainly|of course)[,!.]\s+(?:here|i)\b|\bhere (?:is|are) (?:the|your) (?:cleaned|polished|revised|reformatted|rewritten)\b/im;
const NOTICE = /\bnotice to\b|\b(?:exam(?:ination)?s?|class|teaching|lecture|ward|clinical)\s+(?:time\s?table|schedule|rota)\b|\btime\s?table\b|\bexecutive order\b|\bstudents?(?:['’]s?)? handbook\b|\b(?:application|admission|registration) (?:form|letter)\b|\bfee structure\b/i;

/**
 * Why a text must not be published at all, as short reasons; an empty list means it may go on to the layout check (noteFaults).
 * Pass existing: true for a page that is already stored: a raw file dump is refused only when it is new, because the page now shows the old ones cleaned.
 * This is the one gate for every way in: uploads, Drive files, generated posts, repairs and the admin tools.
 */
export function refuseNote(content, about = {}) {
  const src = String(content ?? ""), title = String(about.title ?? ""), reasons = [];
  const text = (/<\/(?:p|h[1-6]|table|li)>/i.test(src) ? src.replace(/<[^>]+>/g, " ") : cleanNote(src, about))
    .replace(/!\[[^\]]*\]\([^)]*\)|https?:\/\/\S+/g, " ");
  const real = (text.match(/[A-Za-z][A-Za-z'’-]+/g) ?? []).length;
  if (!about.existing && (DUMP_MARK.test(src) || (src.match(/^#{1,4}\s*slide\s+\d+\s*$/gim) ?? []).length >= 3)) reasons.push("raw file dump");
  if (MOODLE.test(src)) reasons.push("copied from an online quiz page");
  if (AI_REPLY.test(title) || AI_REPLY.test(src.slice(0, 600))) reasons.push("a reply from an AI, not a note");
  if (NOTICE.test(title) || NOTICE.test(src.trim().split("\n")[0].slice(0, 90))) reasons.push("a notice or timetable");
  const lines = text.split("\n").map((l) => l.replace(/[*#>|]/g, " ").trim()).filter(Boolean);
  const letters = lines.filter((l) => /^(?:-\s*)?(?:(?:Q(?:uestion)?\s*)?\d{1,3}\s*[.):-]*\s*(?:answer\s*[:.-]?\s*)?\(?[A-Ea-e]\)?\s*[.,;]?\s*)+$/i.test(l) || /^(?:answer\s*[:.-]\s*)?\(?[A-E]\)?[.,;]?$/i.test(l)).length;
  if (letters >= 5 && letters > lines.length * 0.4) reasons.push("a list of answer letters");
  if (real < 350) reasons.push("under 350 real words");
  return reasons;
}

/** Text ready to store, and every reason it may not go live. Used wherever a note is created or published. */
export function prepareNote(content, about = {}) {
  return { content: cleanNote(content, about), reasons: [...new Set([...refuseNote(content, about), ...noteFaults(content, about)])] };
}

/** The layout every writer is asked for, so new notes arrive clean. */
export const LAYOUT_RULES = [
  "LAYOUT (follow exactly):",
  "- Open with a short introduction of two or three plain sentences that say what the topic is and why it matters. No title line.",
  "- Use \"## \" headings of two to seven words in sentence case, and \"### \" only inside a long section. A heading is never a full sentence, never in capitals and never empty.",
  "- Write short paragraphs of at most four sentences. Use \"- \" lists for real lists only, one idea to a line; never one bullet holding a whole paragraph.",
  "- Use a Markdown table, one row to a line, only to compare things.",
  "- Write joined words out: \"and\" or \"or\" instead of a slash, and a sentence instead of a chain of brackets. Units such as mg/kg and ratios keep their slash.",
  "- Never print slide or page numbers, lecturer or team names, file names, collection names, \"Year 4 · Subject\" lines, emoji, LaTeX code or HTML.",
  "- Return the note only: no greeting and no comment about the task.",
].join("\n");
