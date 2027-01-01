// The shorthand that doctors, nurses and pharmacists write on prescriptions and in notes, in plain words. [code(s), full words, what it means for the reader, group].
// The prescription reader, the page for search engines and the tests all read this file. Nothing here is guessed: a code that means two things says so.
const LIST = `OD;o.d.;once daily|once daily|Once a day, at about the same time. On eye medicines from some countries OD means the right eye.|How often
BD;BID;b.i.d.;twice daily|twice daily|Two times a day, about 12 hours apart|How often
TDS;TID;t.i.d.|three times daily|Three times a day, about 8 hours apart|How often
QID;QDS;q.i.d.|four times daily|Four times a day, about 6 hours apart|How often
QD|every day|Once a day. It is easily misread as QID, so check it with the pharmacist.|How often
QOD|every other day|Once every two days. It is easily misread, so check it with the pharmacist.|How often
Nocte;noct;qhs;HS|at night|Once, at bedtime|How often
Mane;qAM|in the morning|Once, in the morning|How often
STAT|at once|Now, one single time|How often
PRN;SOS|when needed|Only when you need it, and not more than the limit you were told|How often
Q4H;4 hourly;4hrly|every 4 hours|Every 4 hours, day and night|How often
Q6H;6 hourly;6hrly|every 6 hours|Every 6 hours, which is four times in a day|How often
Q8H;8 hourly;8hrly|every 8 hours|Every 8 hours, which is three times in a day|How often
Q12H;12 hourly;12hrly|every 12 hours|Every 12 hours, which is two times in a day|How often
AC|before meals|Before food|How often
PC|after meals|After food|How often
PO;per os|by mouth|Swallow it|How it is given
SL|under the tongue|Let it melt under the tongue. Do not swallow it.|How it is given
IV|into a vein|Given through a drip or an injection into a vein|How it is given
IM|into a muscle|An injection into a muscle|How it is given
SC;S/C;subcut|under the skin|A small injection under the skin|How it is given
PR|into the back passage|Put into the back passage|How it is given
PV|into the vagina|Put into the vagina|How it is given
INH|inhaled|Breathed in|How it is given
NEB|by nebuliser|A mist that you breathe in through a mask|How it is given
TOP|on the skin|Put on the skin|How it is given
Gutt;gtt|drops|Drops|How it is given
NG|through a nose tube|Given through a tube from the nose to the stomach|How it is given
Tab;tabs|tablet|A tablet|What it is
Cap;caps|capsule|A capsule|What it is
Syr;syrup|syrup|A liquid medicine. Measure it with a syringe or a measuring cup, not with a kitchen spoon.|What it is
Susp|suspension|A liquid that must be shaken before each dose|What it is
Inj|injection|An injection|What it is
Supp|suppository|A small solid medicine that is put into the back passage|What it is
Ung;oint|ointment|An ointment for the skin|What it is
Rx|prescription|Take this. It stands at the start of a list of medicines.|What it is
NS|normal saline|Salt water for a drip|What it is
RL;R/L|Ringer's lactate|Salts and water for a drip|What it is
D5W;5% dextrose|dextrose 5%|Sugar water for a drip|What it is
ORS|oral rehydration salts|Salts and sugar that you mix with clean water and drink|What it is
AL|artemether and lumefantrine|The usual tablets for malaria|What it is
LMP|last menstrual period|The first day of the last period. The age of the pregnancy is counted from it.|Pregnancy and birth
EDD|expected date of delivery|The day the baby is expected|Pregnancy and birth
GBD;GA;WOA|age of the pregnancy|How many weeks the pregnancy is|Pregnancy and birth
ANC|antenatal clinic|The clinic for pregnant women|Pregnancy and birth
PNC|postnatal care|The check after a birth|Pregnancy and birth
SVD|normal birth|A birth through the vagina without instruments|Pregnancy and birth
CS;C/S;LSCS|caesarean section|A birth by an operation|Pregnancy and birth
FHR;FHB|heartbeat of the baby|The heart rate of the baby in the womb. 110 to 160 in a minute is usual.|Pregnancy and birth
FHT|height of the womb|How high the womb has grown. It shows if the baby is growing.|Pregnancy and birth
PPH|bleeding after birth|Heavy bleeding after a birth|Pregnancy and birth
APH|bleeding before birth|Bleeding in the second half of a pregnancy|Pregnancy and birth
PET|pre-eclampsia|High blood pressure in pregnancy that can harm the organs|Pregnancy and birth
PROM|waters broke early|The waters broke before labour began|Pregnancy and birth
NND|death of a newborn|A baby died in the first 28 days|Pregnancy and birth
C/O|complains of|What you told the doctor|History and examination
HPI;HxPI|history of the illness|The story of this illness|History and examination
Hx|history|What happened before|History and examination
PMHx;PMH|past illnesses|Illnesses you had before|History and examination
FSHx|family and social history|Illnesses in the family, work and home|History and examination
O/E|on examination|What the doctor found when they examined you|History and examination
NAD|nothing abnormal|Nothing wrong was found|History and examination
NKDA|no known drug allergy|You told them that no medicine gives you an allergy|History and examination
SOB|short of breath|Breathing is hard|History and examination
LOC|lost consciousness|Passed out|History and examination
HOB|hotness of the body|Fever|History and examination
GBW|body weakness|Weak in the whole body|History and examination
N/V|nausea and vomiting|Feeling sick and vomiting|History and examination
LOA|loss of appetite|Not wanting to eat|History and examination
BP|blood pressure|The pressure of the blood in the arteries. Below 120/80 is ideal for an adult.|History and examination
PR;HR|pulse|Heartbeats in a minute. 60 to 100 is usual for an adult at rest. PR beside a medicine means into the back passage.|History and examination
RR|breathing rate|Breaths in a minute. 12 to 20 is usual for an adult at rest.|History and examination
SPO2;SaO2|oxygen in the blood|95% and above is usual|History and examination
GCS|coma scale|How awake a person is, from 3 to 15. 15 is fully awake.|History and examination
JACCOLD;JACCO|signs on general examination|Jaundice, anaemia, cyanosis, clubbing, oedema, lymph nodes and dehydration were looked for|History and examination
CVS|heart and blood vessels|The examination of the heart|History and examination
CNS|brain and nerves|The examination of the brain and nerves|History and examination
P/A|examination of the belly|What was found in the belly|History and examination
R/S|chest|The examination of the lungs|History and examination
MSE|mental state|The examination of mood, thinking and memory|History and examination
Dx|diagnosis|The illness|Illnesses
DDx;D/D|possible causes|Illnesses that could explain it|Illnesses
IMP|impression|What the doctor thinks it is|Illnesses
URTI|upper airway infection|A cold, a sore throat or a sinus infection|Illnesses
LRTI|chest infection|An infection of the airways or the lungs|Illnesses
CAP|pneumonia caught outside hospital|An infection of the lungs|Illnesses
UTI|urine infection|An infection of the bladder or the kidneys|Illnesses
PUD|stomach ulcer|A sore in the lining of the stomach or the first part of the bowel|Illnesses
GERD;GORD|acid reflux|Stomach acid that comes up and burns|Illnesses
AGE|stomach infection|Vomiting and diarrhoea from an infection. On the first line of the notes it means how old you are.|Illnesses
PID|infection of the womb and tubes|An infection of the womb, the tubes or the ovaries|Illnesses
HTN|high blood pressure|The pressure in the arteries is too high|Illnesses
DM;T2DM|diabetes|Too much sugar in the blood|Illnesses
DKA|diabetic ketoacidosis|A dangerous lack of insulin. It is treated in hospital.|Illnesses
CCF;CHF;HF|heart failure|The heart does not pump strongly enough|Illnesses
MI|heart attack|Part of the heart lost its blood supply|Illnesses
IHD;CAD|narrowed heart arteries|The heart gets too little blood|Illnesses
CVA|stroke|Part of the brain lost its blood supply|Illnesses
TIA|mini-stroke|Signs of a stroke that went away. It needs care at once.|Illnesses
DVT|clot in a deep vein|A blood clot, most often in the leg|Illnesses
PE|clot in the lung|A blood clot that went to the lung|Illnesses
CKD|chronic kidney disease|The kidneys work less well than they should|Illnesses
AKI|sudden kidney injury|The kidneys stopped working well in a short time|Illnesses
TB;PTB|tuberculosis|An infection, most often of the lungs, that is cured with months of tablets|Illnesses
RVD;PLHIV|HIV|Living with HIV|Illnesses
STI|sexually transmitted infection|An infection passed on by sex|Illnesses
RTA;RTC|road accident|Hurt in a road accident|Illnesses
STIs|sexually transmitted infections|Infections passed on by sex|Illnesses
SCD|sickle cell disease|An inherited illness of the red blood cells|Illnesses
COPD|long-term lung disease|Airways that stay narrow, most often from smoke|Illnesses
BPH|large prostate|A prostate that grew with age and blocks the urine|Illnesses
OA|worn joints|The cushion inside a joint is worn|Illnesses
RA|rheumatoid arthritis|The body attacks its own joints|Illnesses
#;Fx|fracture|A broken bone|Illnesses
FBC;CBC;FHG;TBC|full blood count|A count of the blood cells. It shows anaemia and signs of infection.|Tests
Hb;HGB|haemoglobin|How much oxygen the blood can carry. A low value is anaemia.|Tests
WBC|white blood cells|The cells that fight infection|Tests
PLT|platelets|The cells that stop bleeding|Tests
ESR;CRP|signs of inflammation|A raised value shows inflammation or infection somewhere|Tests
UEC;U/E;UECs;U&E|kidney test|Shows how well the kidneys work|Tests
LFT;LFTs|liver test|Shows how well the liver works|Tests
RBS|blood sugar at any time|The sugar in the blood now|Tests
FBS|blood sugar before food|The sugar in the blood after a night without food|Tests
HbA1c|average blood sugar|The average of the last three months|Tests
BS for MPS;MPS;B/S|malaria test|Blood looked at for malaria|Tests
mRDT;RDT|rapid test|A test with a result in minutes, most often for malaria|Tests
U/A|urine test|Urine looked at for infection, sugar or protein|Tests
M/C/S;C/S;MCS|culture|Finds the germ and the antibiotic that kills it|Tests
CXR|chest X-ray|A picture of the lungs and the heart|Tests
U/S;USS|ultrasound|A picture made with sound waves|Tests
ECG;EKG|heart tracing|Shows the rhythm of the heart|Tests
ECHO|ultrasound of the heart|Shows how the heart pumps|Tests
CT|CT scan|Detailed X-ray pictures|Tests
MRI|MRI scan|Detailed pictures made with a magnet|Tests
LP|lumbar puncture|A little fluid is taken from the back to test it|Tests
GXM;X-match|blood for transfusion|Blood is matched in case you need it|Tests
VDRL;RPR|syphilis test|A blood test for syphilis|Tests
HBsAg|hepatitis B test|A blood test for hepatitis B|Tests
PITC;VCT|HIV test|An HIV test with counselling|Tests
Ix|tests|Tests to be done|What happens next
Rx plan;Mx;Mgt|treatment|The treatment|What happens next
TCA|come again|Your next visit|What happens next
F/U|follow up|A later visit to see how you are|What happens next
D/C|discharge or stop|You may go home. Beside a medicine it means stop it, so ask which one is meant.|What happens next
R/V|review|A doctor will see you again|What happens next
Adm|admit|You need to stay in hospital|What happens next
NPO;NBM|nothing by mouth|Do not eat or drink, most often before an operation|What happens next
OPD;MOPC;SOPC|outpatient clinic|The clinic you visit without staying in hospital|What happens next
CST|continue the same treatment|Go on with the same medicines|What happens next
KIV|keep in view|It may be done later|What happens next`;
export const SHORTHAND = LIST.split("\n").map((l) => { const [codes, full, plain, group] = l.split("|"); return { codes: codes.split(";"), full, plain, group }; });
export const SHORTHAND_GROUPS = ["How often", "How it is given", "What it is", "Pregnancy and birth", "History and examination", "Illnesses", "Tests", "What happens next"];

const norm = (s) => String(s).toLowerCase().replace(/[.\s]/g, "");
const BY_CODE = new Map();
for (const s of SHORTHAND) for (const c of s.codes) { const k = norm(c); BY_CODE.set(k, [...(BY_CODE.get(k) ?? []), s]); }
// written small, these are everyday words or too short to be sure of: they count only in capitals
const CAPITALS = new Set(["age", "cap", "loc", "imp", "top", "pet", "prom", "al", "pe", "pr", "pc", "ac", "ns", "ra", "oa", "mi", "cs", "ga", "dm", "hs", "hf", "hr", "rr", "ct", "lp", "sos", "echo", "neb", "inh", "adm", "ng", "rl", "sl", "sc", "iv", "im", "anc", "crp", "sob", "hob"]);
/** What one code means. `near` names the group to prefer when a code has two meanings, such as PR. */
export function meaningOf(code, near) {
  const found = BY_CODE.get(norm(code)) ?? [];
  return found.find((s) => s.group === near) ?? found[0] ?? null;
}

const NUM = { "1": "one", "2": "two", "3": "three", "4": "four" };
const n = (x) => Number(String(x).replace("\u00bd", ".5").replace("1/2", "0.5"));
const plural = (k, w) => `${k} ${w}${Number(k) === 1 ? "" : "s"}`;
/** How often, from what stands on the paper: { text, slots: [morning, noon, evening, night], perDay } or null when it is not a known way to write it. */
export function timesOf(written) {
  const t = ` ${String(written ?? "").toLowerCase().replace(/\u00d7/g, "x").replace(/[.]/g, "").replace(/\s+/g, " ")} `;
  const day = t.match(/(?<![\d/])(\d|\u00bd|1\/2)\s?-\s?(\d|\u00bd|1\/2)\s?-\s?(\d|\u00bd|1\/2)(?:\s?-\s?(\d|\u00bd|1\/2))?(?![\d/])/);
  if (day) {
    const v = day.slice(1).filter((x) => x !== undefined).map(n), when = v.length === 4 ? ["morning", "midday", "evening", "night"] : ["morning", "midday", "night"];
    if (v.some(Boolean)) return { text: `${v.map((k, i) => (k ? `${k} in the ${when[i]}` : "")).filter(Boolean).join(", ").replace("in the midday", "at midday").replace("in the night", "at night")}`, slots: v.length === 4 ? v.map(Boolean) : [Boolean(v[0]), Boolean(v[1]), false, Boolean(v[2])], perDay: v.filter(Boolean).length };
  }
  const by = t.match(/(?<![\d/.])(\d|\u00bd|1\/2)\s?x\s?([1-6])(?![\d/])/); // 1 x 3: one, three times a day
  const per = by ? Number(by[2]) : 0;
  const has = (...c) => c.some((x) => new RegExp(`[\\s,(]${x}[\\s,)]`).test(t));
  const every = t.match(/(?:q\s?|every )(\d{1,2})\s?h|(\d{1,2})\s?(?:hourly|hrly)/), hours = every ? Number(every[1] ?? every[2]) : 0;
  const k = has("qod", "eod", "alternate days?", "every other day") ? -1 : has("stat", "at once", "immediately") ? -2 : has("prn", "sos", "when needed", "as needed") && !has("od", "bd", "bid", "tds", "tid", "qid", "qds") && !per && !hours ? -3
    : has("qid", "qds", "four times(?: a day| daily)?") ? 4 : has("tds", "tid", "three times(?: a day| daily)?", "thrice daily") ? 3 : has("bd", "bid", "twice(?: a day| daily)?", "two times(?: a day| daily)?") ? 2
    : has("nocte", "noct", "qhs", "hs", "at night", "bedtime") ? 10 : has("mane", "qam", "in the morning") ? 11 : has("od", "qd", "once(?: a day| daily)?", "daily") ? 1 : per || (hours && 24 % hours === 0 ? 24 / hours : 0);
  const S = { 1: [1, 0, 0, 0], 2: [1, 0, 1, 0], 3: [1, 1, 0, 1], 4: [1, 1, 1, 1], 10: [0, 0, 0, 1], 11: [1, 0, 0, 0] };
  const T = { 1: "Once a day", 2: "Two times a day, about 12 hours apart", 3: "Three times a day, about 8 hours apart", 4: "Four times a day, about 6 hours apart", 10: "Once a day, at bedtime", 11: "Once a day, in the morning", [-1]: "Once every two days", [-2]: "Once, at once", [-3]: "Only when you need it" };
  if (!k || (!T[k] && !(k > 4 && k < 13))) return null;
  const food = has("ac", "before (?:meals|food)") ? ", before food" : has("pc", "after (?:meals|food)") ? ", after food" : "", need = k > 0 && has("prn", "sos") ? ", only when you need it" : "";
  const each = by && n(by[1]) ? `${NUM[by[1]] ? NUM[by[1]].replace(/^./, (c) => c.toUpperCase()) : n(by[1])} each time: ` : "", base = T[k] ?? `${k} times a day`;
  return { text: `${each ? each + base.replace(/^./, (c) => c.toLowerCase()) : base}${food}${need}`, slots: S[k] ? S[k].map(Boolean) : null, perDay: k === 10 || k === 11 ? 1 : k > 0 ? k : 0 };
}
/** For how long: 5/7 is five days, 2/52 two weeks, 3/12 three months. "" when nothing readable stands there. */
export function lengthOf(written) {
  const t = String(written ?? "").toLowerCase();
  const f = t.match(/(?<![\d/.])(\d{1,2})\s?\/\s?(7|52|12)(?![\d/])/);
  if (f) return `For ${plural(Number(f[1]), { 7: "day", 52: "week", 12: "month" }[f[2]])}`;
  const w = t.match(/(\d{1,3})\s?(days?|weeks?|months?|d|wks?|w)\b/);
  return w ? `For ${plural(Number(w[1]), /^d/.test(w[2]) ? "day" : /^w/.test(w[2]) ? "week" : "month")}` : "";
}
/** Gravida and para: "G3P2+0", "para 1+1", "G4P2012". */
export function pregnanciesOf(written) {
  const t = String(written ?? ""), g = t.match(/\b(?:G|gravida)\s?(\d{1,2})(?=\b|\s?P)/i), tpal = t.match(/(?:\b|\d\s?)P\s?(\d)(\d)(\d)(\d)\b/i), p = tpal ? null : t.match(/\b(?:P|para|parity)\s?(\d{1,2})(?:\s?\+\s?(\d{1,2}))?(?![\d/])/i) ?? (g ? t.match(/P\s?(\d{1,2})(?:\s?\+\s?(\d{1,2}))?/i) : null);
  if (!g && !p && !tpal) return "";
  const out = [];
  if (g) out.push(`pregnant ${Number(g[1]) === 1 ? "once" : `${g[1]} times`}, counting this pregnancy if there is one`);
  if (tpal) out.push(`${plural(tpal[1], "birth")} at full term, ${plural(tpal[2], "early birth")}, ${plural(tpal[3], "pregnancy").replace("pregnancys", "pregnancies")} lost or ended early, ${Number(tpal[4]) === 1 ? "1 living child" : `${tpal[4]} living children`}`);
  if (p) { out.push(Number(p[1]) ? `has given birth ${Number(p[1]) === 1 ? "once" : `${p[1]} times`}` : "has not given birth yet"); if (p[2] !== undefined) out.push(Number(p[2]) ? `${plural(p[2], "pregnancy").replace("pregnancys", "pregnancies")} ended early` : "no pregnancy ended early"); }
  return out.join("; ").replace(/^./, (c) => c.toUpperCase());
}
/** Every piece of shorthand in some typed words: [{ code, full, plain }], in the order it stands there. */
export function decode(text) {
  const t = String(text ?? "").slice(0, 3000), out = [], seen = new Set();
  const add = (at, code, full, plain) => { const k = `${norm(code)}|${full}`; if (!seen.has(k)) { seen.add(k); out.push({ at, code, full, plain }); } };
  for (const m of t.matchAll(/\b(?:G\s?\d{1,2}\s?)?(?:P|para|parity)\s?\d{1,4}(?:\s?\+\s?\d{1,2})?(?![\d/])|\b(?:G|gravida)\s?\d{1,2}\b/gi)) { const p = pregnanciesOf(m[0]); if (p) add(m.index, m[0].trim(), "pregnancies and births", p); }
  for (const m of t.matchAll(/(?<![\d/.])\d{1,2}\s?\/\s?(?:7|52|12)(?![\d/])/g)) add(m.index, m[0], "how long", lengthOf(m[0]));
  for (const m of t.matchAll(/(?<![\d/.])(?:\d|\u00bd|1\/2)\s?[x\u00d7]\s?[1-6](?![\d/])|(?<![\d/])\d\s?-\s?\d\s?-\s?\d(?:\s?-\s?\d)?(?![\d/])/gi)) { const r = timesOf(m[0]); if (r) add(m.index, m[0], "how often", r.text); }
  const dose = /\b(?:tabs?|caps?|syr|inj|mg|mcg|supp)\b/i.test(t);
  for (const m of t.matchAll(/(?:BS for MPS|(?:4|6|8|12) ?(?:hourly|hrly)|[A-Za-z][A-Za-z0-9]*(?:[./&-][A-Za-z]+)*|#)/gi)) {
    const w = m[0], k = norm(w); if (!BY_CODE.has(k)) continue;
    const letters = w.replace(/[^A-Za-z]/g, "");
    if (CAPITALS.has(k) && letters !== letters.toUpperCase()) continue;
    if (k === "age" && /^\s*[:=-]?\s*\d/.test(t.slice(m.index + w.length))) continue;
    const s = meaningOf(w, k === "pr" && dose && !/^\s*[:=-]?\s*\d/.test(t.slice(m.index + w.length)) ? "How it is given" : k === "pr" ? "History and examination" : undefined); add(m.index, w, s.full, s.plain);
  }
  return out.sort((a, b) => a.at - b.at).map(({ code, full, plain }) => ({ code, full, plain }));
}
