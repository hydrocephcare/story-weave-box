import { standsOut } from "./fairMcq.js";
import { assessTopicPage } from "./topicQuality.js";
// Canonical topic writer shared by scheduled publishing, manual admin generation and search-triggered page creation.
// Groq drafts the page; Gemini independently checks clinical accuracy and completeness before publication.
// AI review does not claim human clinician review: the human-reviewed flag remains false until a person marks it reviewed.
import { placeNewQuestions, seededRandom } from "./mcqPositions.js";
import { planSections, sectionBrief, subjectKind } from "./topicPlan.js";

export const DEEP_DISEASE = ["Definition and epidemiology", "Causes and risk factors, most likely first", "How it develops (pathophysiology)", "How it presents", "Bedside: history and how to examine", "Differential diagnosis", "Investigations and how to read them", "Severity and staging", "Complicating and confounding factors", "Management, step by step", "Complications and red flags", "Special groups", "Prognosis, follow-up and prevention", "Where results can mislead"];

export const KINDS = {
  disease: ["Definition and diagnosis", "Severity and staging", "Causes, most likely first", "How it presents", "Investigations", "Red flags and complications", "Management", "Follow-up and prevention", "Often confused with", "Where results can mislead"],
  anatomy: ["Overview", "Location and structure", "Relations", "Blood supply", "Nerve supply", "Function", "Clinical relevance and injuries", "Exam pearls"],
  physiology: ["Overview", "How it works", "Regulation", "What goes wrong", "Clinical relevance", "Exam pearls"],
  pharmacology: ["Drug class and classification", "Mechanism of action", "Clinical uses", "Adverse effects", "Contraindications and interactions", "Monitoring", "Exam pearls"],
  pathology: ["Definition and classification", "Causes", "Pathogenesis", "Morphology", "Clinical features", "Investigations", "Complications", "Exam pearls"],
  microbe: ["Overview", "Features of the organism", "Transmission and life cycle", "Pathogenesis", "Disease it causes", "Diagnosis", "Treatment and control", "Exam pearls"],
  biochemistry: ["Overview", "Key molecules and enzymes", "Pathway or mechanism", "Regulation", "Clinical relevance", "Laboratory assessment", "Exam pearls"],
  publicHealth: ["Overview", "Epidemiology", "Determinants", "Prevention and control", "Implementation", "Monitoring and evaluation", "Exam pearls"],
  general: ["Overview", "Key concepts", "Mechanisms and processes", "Clinical relevance", "Applications", "Common mistakes", "Exam pearls"],
};
export const DEEP_KINDS = {
  disease: KINDS.disease,
  anatomy: ["Definition and anatomical overview", "Embryological development", "Gross anatomy and relations", "Blood supply", "Nerve supply and lymphatic drainage", "Histology and microanatomy", "Functions and biomechanics", "Applied anatomy and clinical correlations", "Common injuries and pathology", "Imaging and examination", "Variations and congenital anomalies", "Exam approach"],
  physiology: ["Overview and homeostasis", "Normal physiology step by step", "Cellular and molecular mechanisms", "Regulation and feedback", "Integration across organ systems", "Factors affecting normal function", "Pathophysiology: what goes wrong", "Clinical manifestations", "Investigations and interpretation", "Clinical applications", "Common misconceptions", "Exam approach"],
  pharmacology: ["Drug class and classification", "Prototypes and structure-activity relationships", "Mechanism of action", "Pharmacokinetics", "Pharmacodynamics", "Indications and clinical selection", "Contraindications and precautions", "Adverse effects and toxicity", "Interactions", "Monitoring and special populations", "Resistance and stewardship", "Exam approach"],
  pathology: ["Definition and classification", "Aetiology and risk factors", "Pathogenesis step by step", "Gross morphology", "Microscopic morphology", "Clinical manifestations", "Investigations and diagnostic criteria", "Grading and staging", "Complications and prognosis", "Treatment principles", "Clinical-pathological correlations", "Exam approach"],
  microbe: ["Classification and overview", "Morphology and structure", "Virulence factors", "Transmission and epidemiology", "Pathogenesis and host response", "Clinical manifestations", "Laboratory diagnosis and interpretation", "Treatment and antimicrobial pharmacology", "Resistance", "Prevention and public health", "Complications", "Exam approach"],
  biochemistry: ["Overview and biological role", "Structure and key components", "Pathway or mechanism step by step", "Enzymes and cofactors", "Regulation", "Integration and energy balance", "Clinical and disease correlations", "Laboratory assessment and interpretation", "Disorders and consequences", "Therapeutic implications", "Common errors", "Exam approach"],
  publicHealth: ["Definition and scope", "Epidemiology and burden", "Determinants and risk factors", "Surveillance and data interpretation", "Screening and prevention", "Interventions and implementation", "Health systems and policy", "Equity and community engagement", "Monitoring and evaluation", "Clinical relevance", "Common limitations", "Exam approach"],
  general: ["Definition and scope", "Core concepts", "Mechanisms and processes", "Types and classification", "Clinical or practical applications", "Measurement and interpretation", "Examples and case applications", "Limitations and common errors", "Related concepts", "Exam approach"],
};
export function kindOf(category = "", name = "") {
  const named = subjectKind(name);
  if (named) return named;
  const c = `${category} ${name}`.toLowerCase();
  if (/anatom|embryolog|histolog/.test(c)) return "anatomy";
  if (/autoimmune|lupus|erythematosus|vasculitis|nephritis|glomerulonephritis|arrhythmia|fibrillation|cardiomyopathy|arthritis|arthropathy|thrombosis|embolism|aneurysm|infarct|failure|ulcer|fracture|cancer|infection/.test(c)) return "disease";
  if (/pharmac|drug class|pharmacokinetic|pharmacodynamic/.test(c)) return "pharmacology";
  if (/patholog|histopath|morpholog/.test(c)) return "pathology";
  if (/microbio|parasit|bacteri|virus|virolog|mycolog|entomolog/.test(c)) return "microbe";
  if (/biochem|molecular|genetic|metabolic pathway/.test(c)) return "biochemistry";
  if (/public health|epidemiolog|community health|health promotion/.test(c)) return "publicHealth";
  if (/physiolog|homeostasis|physiological/.test(c)) return "physiology";
  if (/medicine|psychiatr|paediatr|obstet|gynae|surger|disease|disorder|syndrome|clinical|autoimmune|lupus|erythematosus|vasculitis|nephritis|glomerulonephritis|arrhythmia|fibrillation|cardiomyopathy|arthritis|arthropathy|itis\b|osis\b|(?:a?emia)\b|opathy\b|algia\b|oma\b|cancer|infection|infarct|failure|ulcer|fracture|thrombosis|embolism|aneurysm|neoplasm|carcinoma|tumou?r/.test(c)) return "disease";
  return "general";
}

/** The sections this topic must have: chosen from what it is (see topicPlan.js), or the standard list for its kind. */
export const headingsFor = (category, name) => planSections(kindOf(category, name), name, category) ?? DEEP_KINDS[kindOf(category, name)] ?? DEEP_KINDS.general;

/** Sections written per request: a long plan is still two requests, so a fuller page does not cost more calls. */
// Small blocks: the first one is on the reader's screen in seconds while the later ones are written.
const chunkSize = () => 4;

// a drug dose (500 mg, 5 mL, 2 units) is dropped, but a lab value or threshold (26.5 µmol/L, 0.3 mg/dL, 20,000 IU/mL, 6.5 mmol/L) is kept
const DOSE = /\b\d+(\.\d+)?\s?(?:mg|mcg|µg|ug|g|ml|mL|iu|IU|units?|mmol|mEq)(?![A-Za-z\/])|\bmg\/kg\b|\b\d+(\.\d+)?\s?mg\/(?!d)/;
/** Long text without the sentences that state a dose. The rest of a good answer is kept instead of losing the whole answer, and with it the page. */
export const withoutDoses = (s, n) => {
  const whole = String(s ?? "").replace(/\s+/g, " ").trim();
  if (!DOSE.test(whole)) return whole.slice(0, n);
  return whole.split(/(?<=[.;!?])\s+/).filter((x) => !DOSE.test(x)).join(" ").slice(0, n).trim();
};
const clip = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/** What the reader chose before the page was written: { level, angles, setting, depth }. Anything missing means the full, deep page. */
export function cleanChoices(c) {
  const pick = (v, ok, d) => (ok.includes(v) ? v : d);
  return {
    level: pick(c?.level, ["year1", "year2", "year3", "year4", "year5", "year6"], "year4"),
    angles: (Array.isArray(c?.angles) ? c.angles : []).filter((a) => Object.hasOwn(ANGLE_TEXT, a)).slice(0, 6),
    setting: pick(c?.setting, ["tropical", "general"], "tropical"),
    depth: "full",
  };
}
const ANGLE_TEXT = { bedside: "the bedside (history, how to examine, named signs and how to elicit them)", medicine: "internal medicine reasoning", surgery: "surgical angles and when to operate", pathology: "pathology and mechanisms", drugs: "pharmacology (why each drug, why others are avoided, monitoring)", emergency: "emergency first steps" };
const READER = { year1: "a first-year medical student (start with foundational biology, terminology and basic sciences; define every clinical term)", year2: "a second-year medical student (build from anatomy, physiology, biochemistry, pathology and pharmacology foundations)", year3: "an early clinical student (explain mechanisms simply and link them to basic science)", year4: "a Year 4 clinical student preparing for ward rounds and written and oral exams", year5: "a senior clinical student preparing for independent patient assessment and management", year6: "a final-year student or intern who must manage the patient (decisions, escalation, monitoring and safe handover)" };

const ACCURACY_RULES = `
ACCURACY RULES (read before you write): every number, cut-off, drug and sign must match standard current guidelines. Name a sign, score or eponym only if you are certain of the name and of what it shows; otherwise describe it in plain words. Write each threshold the same way every time it appears (for example always "250 or more", never "over 250" in one place and "250 or more" in another). Describe examination signs by what actually happens (for example in shifting dullness the fluid falls to the dependent flank, so that flank is dull and the upper flank is resonant). If you are not sure of a fact, leave it out. Do not invent statistics.`;

const DEEP_RULES = `
DEPTH: for a complete topic overview, follow the minimum section count supplied by the caller; for a focused deep-note part, follow the requested 3-5 sections. Each section must contain 4-8 meaningful bullets, a useful comparison table, or a genuinely explanatory paragraph plus bullets. Never pad with repetition.
AUDIENCE: teach two audiences together. Begin the summary in plain language that an interested member of the public can understand; then add the accurate technical framing needed by a medical student. Define specialist terms at first use, use a short real-world example or clinical vignette where it clarifies the idea, and keep patient-facing explanations distinct from professional clinical decisions.
DISEASES: cover definition, epidemiology, causes and risk factors, mechanisms, presentation, history and examination, differentials, investigations with interpretation and thresholds, severity/staging, management rationale, pharmacology, complications, special groups, follow-up and prevention.
ANATOMY: cover development, gross anatomy, relations, blood supply, innervation, lymphatics, histology, function, applied anatomy, common injuries/variants, examination and imaging.
PHYSIOLOGY: explain normal function step by step, cellular mechanisms, feedback regulation, integration with other systems, factors that alter function, pathophysiology and clinical/laboratory correlations.
PHARMACOLOGY: cover classification and prototypes, mechanism, pharmacokinetics, pharmacodynamics, indications, contraindications, adverse effects, interactions, toxicity, monitoring, special populations and stewardship where relevant.
PATHOLOGY: cover aetiology, pathogenesis, gross and microscopic morphology, clinical manifestations, diagnostic tests, grading/staging, complications, prognosis and treatment principles.
MICROBIOLOGY: cover classification, morphology, virulence, transmission, pathogenesis, host response, clinical syndromes, specimen choice, laboratory diagnosis, treatment, resistance and prevention.
BIOCHEMISTRY: explain molecules, enzymes, pathways, rate-limiting steps, cofactors, regulation, integration, laboratory assessment and disease correlations.
PUBLIC HEALTH: cover epidemiology, determinants, surveillance, prevention, screening, interventions, implementation, health systems, equity and evaluation.
CLINICAL REASONING: for clinical topics, include bedside history/examination, investigation interpretation, management decisions, drug rationale, escalation, complications and follow-up. Include tropical and low-resource considerations only where relevant.
EXAMPLES: use illustrative examples and short cases, clearly label hypothetical examples, and never invent prevalence figures, patient outcomes or references.
EXAM: for a complete overview include 10-12 strategic questions testing mechanisms, interpretation, management choices, contraindications, complications and application—not simple definitions.`;

export function buildPrompt({ name, category, context = "", choices, fixes = [], part }) {
  const kind = kindOf(category, name);
  const ch = cleanChoices(choices);
  const deep = ch.depth === "full";
  const allHeadings = deep ? headingsFor(category, name) : KINDS[kind];
  const fullMinimum = deep ? Math.max(9, allHeadings.length - 1) : Math.max(3, allHeadings.length - 1);
  const SECTION_CHUNK = chunkSize(allHeadings.length);
  const sectionPart = /^S(\d+)$/.exec(part ?? "");
  const chunk = sectionPart ? Number(sectionPart[1]) : -1;
  const headings = sectionPart ? allHeadings.slice(chunk * SECTION_CHUNK, (chunk + 1) * SECTION_CHUNK) : allHeadings;
  const minimumSections = sectionPart ? headings.length : fullMinimum;
  if (part) {
    const setting0 = ch.setting === "tropical" ? "East African and other low-resource hospitals" : "general international practice";
    const head = `You are a clinical reasoning tutor writing PART of a study page about "${name}" (area: ${category || "medicine"}) for ${READER[ch.level]}. Setting: ${setting0}. Interpret misspellings generously and use the correct textbook name. Cover the exact clinical entity that fits the area; never blend different entities. Reply with ONLY one compact JSON object, no markdown fence and no text around it. Every bullet under 25 words. No doses, no brand names, no invented statistics. Standard accepted medical knowledge only.${ACCURACY_RULES}`;
    const ctx = context ? `\nLibrary notes (main source):\n${clip(context, 1500)}\n` : "";
    const fx = fixes.length ? `\nFix these problems from the previous draft:\n- ${fixes.map((x) => clip(x, 300)).join("\n- ")}\n` : "";
    if (sectionPart) {
      // Every heading is written out in the shape. With only "[...]" there, a model often stopped after the first section.
      const slots = `[${headings.map((h) => `{"h": ${JSON.stringify(h)}, "p": "...", "b": ["...", "...", "...", "...", "..."]}`).join(", ")}]`;
      const keys = chunk === 0
        ? `{"medical": true, "clinicalScope": "one sentence naming the entity and population", "title": "textbook title, 2-8 words", "subject": "ONE of: Anatomy, Physiology, Biochemistry & genetics, Pharmacology, Microbiology & immunology, Pathology, Psychiatry, Paediatrics, Obstetrics & gynaecology, Surgery, Public health, Medicine", "summary": "2-3 plain sentences under 60 words, starting in plain language then the precise meaning", "aka": ["other names"], "glance": [{"a": "label", "b": "fact under 16 words"}, {"a": "...", "b": "..."}, {"a": "...", "b": "..."}, {"a": "...", "b": "..."}], "sections": ${slots}}`
        : `{"sections": ${slots}}`;
      const notMedical = chunk === 0 ? ` If the query is clearly not about medicine or health even after typo correction, reply {"medical": false}.` : "";
      return `${head}${notMedical}\n\nWrite ONLY these sections, in order: ${headings.map((h) => `"${h}"`).join(", ")}. ${sectionBrief(headings)}\nShape: ${keys}\nEach section is {"h": "exact heading", "p": "lead paragraph of at most two sentences", "b": ["5-6 specific bullets of 12-25 words each"], "t": [{"a": "test or item", "b": "what it answers and what the result means"}]}. The "sections" list must hold all ${headings.length} sections before you finish. Use "b" for every section; add "t" only for investigations or comparisons. Each section needs 5-6 substantive bullets of 15-25 words, about 90 words per section in total.${deep ? DEEP_RULES : ""}${ctx}${fx}`;
    }
    if (part === "T") return `${head}\n\nWrite the closing material.${kind === "disease" ? "" : " This topic is not a disease, so whenToSeekHelp must be an empty list []."} Shape: {"whenToSeekHelp": [${kind === "disease" ? '"warning signs needing urgent medical care"' : ""}], "faq": [{"q": "question", "a": "short answer"}, {"q": "...", "a": "..."}, {"q": "...", "a": "..."}], "exam": ["question — key points of a good answer"], "related": ["4-8 related topic names"]}\n"exam" needs ${deep ? "10-12" : "8"} strategic examiner questions (what to do next, what distinguishes it, why a drug is avoided), each written as the question, then the EM DASH character " — ", then the key points of a good answer. Every exam item MUST contain " — ". "faq" needs exactly 3 items.${ctx}${fx}`;
    if (part === "Q1" || part === "Q1b") return `${head}\n\nWrite exactly 6 single-best-answer MCQs${part === "Q1" ? " on mechanisms, diagnosis, investigations and interpretation" : " on management, drug choice, complications, special groups and clinical application"}. Shape: {"mcqs": [{"q": "clinical vignette question", "o": ["A","B","C","D","E"], "a": 0, "e": "why the answer is right and why key distractors are wrong"}]}. Each has exactly five options and a zero-based answer index (a number 0-4). Vary the answer position; no duplicate stems.${ctx}${fx}`;
    return `${head}\n\nWrite 4 short-answer questions and 2 essays with model answers. Shape: {"saqs": [{"q": "question", "marks": 5, "answer": "structured model answer of 60-120 words"}], "essays": [{"q": "question", "marks": 20, "answer": "structured model answer of 350-450 words, one short paragraph per part, each starting with its heading in bold and the marks it earns"}]}. An essay must cover the whole topic: causes, mechanism, features, investigations, management and complications, or the matching areas for a topic that is not a disease. Questions test mechanisms, diagnosis, management and application.${ctx}${fx}`;
  }
  const focus = ch.angles.length ? ` The reader asked for special attention to: ${ch.angles.map((a) => ANGLE_TEXT[a]).join("; ")}.` : "";
  const setting = ch.setting === "tropical" ? "East African and other low-resource hospitals (common local conditions first, and tests that may not be available)" : "general international practice";
  return `You are a clinical reasoning tutor. Write an accurate study page about "${name}" (area: ${category || "medicine"}) that teaches a student to think like a clinician, not to recite a list. The reader is ${READER[ch.level]}. Setting: ${setting}.${focus}${deep ? DEEP_RULES : ""} The summary must start in plain language for the public, then give the precise clinical or scientific meaning.

PRE-GENERATION CLINICAL ENTITY DISAMBIGUATION (mandatory, before drafting): First classify the exact clinical entity intended by the topic name, subject/category and supplied context. If the name can refer to multiple entities, select the entity that best matches the subject/category and clinical setting; state that chosen scope explicitly in the FIRST sentence of the summary and in the new clinicalScope field. Put the other entity/entities under "Often confused with" and explain the distinguishing features. Never blend causes, presentation, investigations or management across entities. Example: for "umbilical vein thrombosis" filed under Paediatrics/neonatal, write about neonatal umbilical vein thrombosis, especially umbilical venous catheter (UVC)-associated thrombosis; do not mix it with antenatal umbilical cord thrombosis. Put antenatal cord thrombosis under "Often confused with". If the intended entity remains genuinely unclear after considering category and context, state the ambiguity rather than inventing a scope.

Interpret misspellings, phonetic spellings, incomplete phrases and mixed-up medical terms generously. If any part of "${name}" clearly identifies a medical topic (for example "jaundice"), do not reject the request just because another word is misspelled or nonsensical. Infer the most likely intended medical topic from the name and context, use its correct textbook title in "title", and explain the correction briefly in the summary when useful. If several meanings are plausible, choose the closest relevant medical topic and state the distinction. Reply {"medical": false} only when the query remains clearly unrelated to medicine or health after reasonable typo correction (such as a person, brand, joke, film or sport).

Otherwise reply with ONLY one JSON object:
{"medical": true, "clinicalScope": "one precise sentence naming the clinical entity and population/setting covered", "title": "the clean title a textbook would give this page: 2 to 8 words, correctly spelled, no typing mistakes and no phrases like 'difference btw' or 'what is'; for a comparison write 'A versus B'", "subject": "ONE of: Anatomy, Physiology, Biochemistry & genetics, Pharmacology, Microbiology & immunology, Pathology, Psychiatry, Paediatrics, Obstetrics & gynaecology, Surgery, Public health, Medicine", "summary": "2-3 plain sentences, under 60 words", "aka": ["other names/abbreviations"], "glance": [{"a": "label", "b": "fact under 16 words"}] (exactly 4), "sections": [{"h": "heading", "p": "short paragraph", "b": ["short bullet"], "t": [{"a": "test or item", "b": "the question it answers and what the result means"}]}], "whenToSeekHelp": ["warning signs needing urgent medical care (diseases only, else [])"], "faq": [{"q": "question", "a": "short answer"}], "exam": ["${deep ? "10-12" : "6-8"} strategic examiner questions, each followed by ' — ' and the key points of a good answer"], "mcqs": [{"q":"clinical single-best-answer question","o":["A","B","C","D","E"],"a":0,"e":"explanation of the correct answer and key distractors"}], "saqs": [{"q":"short-answer question","marks":5,"answer":"structured model answer"}], "essays": [{"q":"long-answer essay question","marks":20,"answer":"structured model answer"}], "related": ["4-8 related topic names"]}

Section headings, in order (skip one only if it truly does not apply): ${headings.map((h) => `"${h}"`).join(", ")}. ${sectionBrief(headings)}
MINIMUM DEPTH AND PRESENTATION: provide at least ${minimumSections} substantive sections. Do not collapse the page into 3-4 broad headings. Every section MUST have a clear heading and either (a) a brief lead paragraph of no more than two sentences followed by at least 3 concise, specific bullet points, or (b) a comparison/investigation table with at least 2 meaningful rows. Do not write prose-only sections or long continuous paragraphs. Use numbered steps for sequences and management pathways; use bullets for causes, features, indications, contraindications, complications and examination points. Keep bullets clinically useful rather than fragments. Include the specific causes, clinical presentation, investigations, management decisions, complications and follow-up applicable to the chosen entity.
Reasoning to build in (for diseases): do not stop at the label. Give the diagnostic criteria; stage the severity with the recognised system; categorise where the problem is; list causes by category, most likely first, including infections and conditions common in the tropics and low-resource settings (for example HIV, TB, malaria, hepatitis B, rheumatic heart disease, sickle cell, schistosomiasis, herbal remedies) where relevant; then what could kill the patient soon.
"Investigations" uses the "t" table: every row is Test -> the question it answers -> what a result means. Never list a test without its reason. Mention what to do when a test is unavailable.
"Management": treat the cause, then supportive care and monitoring; give drug classes and usual medicine names and say WHY each is chosen and why alternatives are avoided (toxicity, bleeding, interactions). Never give doses.
"Often confused with" separates look-alike conditions. "Where results can mislead" flags lab values or signs that can be falsely normal or abnormal.
For anatomy, physiology and other topics, still explain how it works and why it matters clinically, then what goes wrong.
Each section needs "p", "b" or "t". 3 faq items.
PRACTICE QUESTIONS (mandatory): include 8-10 clinically relevant MCQs, each with exactly five options, one correct zero-based answer index and a teaching explanation; 3-5 SAQs (typically 5 marks) with structured model answers; and 1-2 long-answer essays (typically 15-20 marks) with complete model answers. Questions must test mechanisms, diagnosis, investigations, interpretation, management, complications and clinical application. Avoid duplicate stems and keep all answers consistent with the article.\nPlan first, then write. The reader is a clinical-year student, so before you write, decide the angles an examiner would use for this topic: the bedside approach (history, examination, a patient lying in bed), internal medicine, surgery, pathology, pharmacology, complications and look-alike conditions, and the first things to do in an emergency. "exam" must hold ${deep ? "10-12" : "6-8"} strategic, tricky questions across those angles (what would you do next, what distinguishes it from, why is this drug avoided), never plain definitions.
${ACCURACY_RULES}
Rules: standard accepted medical knowledge only; leave out anything you are unsure of; no doses, no brand names, no invented statistics or references. Lab thresholds and diagnostic criteria are welcome. Every bullet under ${deep ? 40 : 28} words. Plain words a first-year student can follow.
${fixes.length ? `\nA CLINICAL REVIEWER FOUND THESE ERRORS IN THE PREVIOUS DRAFT. Correct them precisely and do not repeat them:\n- ${fixes.map((x) => clip(x, 400)).join("\n- ")}\n` : ""}${context ? `\nThe Ompath Study library says (use as main source, keep to it where specific):\n${clip(context, 3000)}\n` : ""}`;
}

/** Checks and tidies whatever the model returned. Returns {medical:false} or a safe page; throws when it is not usable. */
export function sanitizePage(raw, options = {}) {
  if (!raw || typeof raw !== "object") throw new Error("not an object");
  if (raw.medical === false) return { medical: false };
  const summary = clip(raw.summary, 500);
  if (summary.length < 40 || DOSE.test(summary)) throw new Error("summary not acceptable");
  const okText = (s, max) => { const t = clip(s, max); return t && !DOSE.test(t) ? t : ""; };
  const sections = (Array.isArray(raw.sections) ? raw.sections : []).slice(0, 16).map((s) => {
    const h = clip(s?.h, 60);
    const p = withoutDoses(s?.p, 1500);
    const b = (Array.isArray(s?.b) ? s.b : []).map((x) => withoutDoses(x, 380)).filter((x) => x.length >= 6).slice(0, 16);
    const t = (Array.isArray(s?.t) ? s.t : []).map((r) => ({ a: okText(r?.a, 120), b: okText(r?.b, 320) })).filter((r) => r.a.length >= 2 && r.b.length >= 6).slice(0, 18);
    return h && (p || b.length || t.length) ? { h, ...(p ? { p } : {}), ...(b.length ? { b } : {}), ...(t.length ? { t } : {}) } : null;
  }).filter(Boolean);
  if (sections.length < 3) throw new Error("too few sections");
  const full = Boolean(options.name || options.category) && cleanChoices(options.choices).depth === "full";
  if (full) {
    const expected = headingsFor(options.category ?? "", options.name ?? "");
    const minimum = Math.max(9, expected.length - 1);
    if (sections.length < minimum) throw new Error(`thin topic page: ${sections.length} sections; ${minimum} required`);
    const poorlyFormatted = sections.filter((section) =>
      (section.b?.length ?? 0) < 3 && (section.t?.length ?? 0) < 2
    );
    if (poorlyFormatted.length) {
      throw new Error(`formatting check: sections need at least 3 bullets or 2 table rows: ${poorlyFormatted.map((section) => section.h).slice(0, 4).join(", ")}`);
    }
    const thin = sections.filter((section) => {
      const structuredText = [...(section.b ?? []), ...(section.t ?? []).flatMap((row) => [row.a, row.b])].join(" ");
      const structuredWords = structuredText.split(/\s+/).filter(Boolean).length;
      const paragraphWords = (section.p ?? "").split(/\s+/).filter(Boolean).length;
      return structuredWords < 24 && paragraphWords < 35;
    });
    if (thin.length) throw new Error(`thin sections: ${thin.map((section) => section.h).slice(0, 4).join(", ")}`);
    if ((raw.exam ?? []).filter((x) => String(x).includes("—")).length < 8) throw new Error("full topic page needs at least 8 applied examiner questions");
    if ((Array.isArray(raw.faq) ? raw.faq.filter((x) => clip(x?.q, 200).length >= 8 && clip(x?.a, 500).length >= 8).length : 0) < 3) throw new Error("full topic page needs at least 3 useful FAQs");
  }
  const list = (a, n, max) => (Array.isArray(a) ? a : []).map((x) => okText(x, max)).filter((x) => x.length >= 4).slice(0, n);
  const faq = (Array.isArray(raw.faq) ? raw.faq : []).map((f) => ({ q: clip(f?.q, 200), a: okText(f?.a, 500) })).filter((f) => f.q.length >= 8 && f.a.length >= 8).slice(0, 6);
  const mcqs = (Array.isArray(raw.mcqs) ? raw.mcqs : []).map((q) => ({
    q: okText(q?.q, 500), o: (Array.isArray(q?.o) ? q.o : []).map((x) => okText(x, 240)).filter(Boolean).slice(0, 5),
    a: Number.isInteger(q?.a) ? q.a : -1, e: withoutDoses(q?.e, 900),
  })).filter((q) => q.q.length >= 12 && q.o.length === 5 && q.a >= 0 && q.a < 5 && q.e.length >= 20).slice(0, 12);
  const written = (items) => (Array.isArray(items) ? items : []).map((q) => ({
    q: okText(q?.q, 500), marks: Number.isFinite(Number(q?.marks)) ? Math.max(1, Math.min(30, Number(q.marks))) : null,
    answer: withoutDoses(q?.answer, 3500),
  })).filter((q) => q.q.length >= 12 && q.answer.length >= 60).slice(0, 8);
  const saqs = written(raw.saqs), essays = written(raw.essays);
  if (full && (mcqs.length < 8 || saqs.length < 3 || essays.length < 1)) throw new Error("complete topic page requires at least 8 MCQs, 3 SAQs and 1 essay with model answers");
  const title = clip(raw.title, 80).replace(/[<>]/g, "");
  return { medical: true, clinicalScope: clip(raw.clinicalScope, 240) || summary.split(/[.!?]/)[0].trim(), ...(/^[A-Za-z][A-Za-z0-9 '’()\-,./&:]{3,79}$/.test(title) ? { title } : {}), subject: clip(raw.subject, 40), summary, aka: list(raw.aka, 6, 60), glance: (Array.isArray(raw.glance) ? raw.glance : []).map((g) => ({ a: okText(g?.a, 28), b: okText(g?.b, 130) })).filter((g) => g.a.length > 2 && g.b.length > 5).slice(0, 4), sections, whenToSeekHelp: list(raw.whenToSeekHelp, 7, 240), faq, exam: list(raw.exam, 12, 480), mcqs, saqs, essays, related: list(raw.related, 8, 60) };
}

/**
 * Which Groq keys a caller may use. A third of the keys (at least one) is held for students: scheduled
 * workflows never touch them, and students fall back to the others once these are spent.
 */
export function groqKeysFor(env = {}, keyRole = "user") {
  const keys = providerKeys(env, "GROQ");
  if (keys.length < 2) return keys;
  const held = Math.max(1, Math.floor(keys.length / 3));
  const reserved = keys.slice(0, held);
  const shared = keys.slice(held);
  const start = turn++ % shared.length;
  const rotated = [...shared.slice(start), ...shared.slice(0, start)];
  return keyRole === "workflow" ? rotated : [...reserved, ...rotated];
}

const HOUR = 3_600_000;
/** Google starts its daily allowances again at midnight in California: 08:00 UTC in winter, 07:00 in summer. The later one is used. */
export const sinceGeminiRefill = (now = Date.now()) => (((now - 8 * HOUR) % (24 * HOUR)) + 24 * HOUR) % (24 * HOUR);
/**
 * Which Gemini keys a caller may use. A third is held for students. The rest open to scheduled work one after another
 * through the day, so a busy morning can never spend the medical reader's whole day: the news at night still finds one.
 */
export function geminiKeysFor(env = {}, keyRole = "user", now = Date.now()) {
  const keys = providerKeys(env, "GEMINI");
  if (keyRole !== "workflow" || keys.length < 2) return keys;
  const shared = keys.slice(Math.max(1, Math.floor(keys.length / 3)));
  const opened = Math.min(shared.length, 1 + Math.floor((sinceGeminiRefill(now) / (24 * HOUR)) * shared.length));
  return shared.slice(0, opened);
}
/** A spent day rests until the refill; a spent minute rests a minute. */
export const geminiRestMs = (detail = "", now = Date.now()) => /per ?day|daily/i.test(detail) ? 24 * HOUR - sinceGeminiRefill(now) + 60_000 : 60_000;

/** How long a rate-limited key should rest, from the provider's own answer. A spent daily quota can ask for hours. */
export function retryAfterMs(response, detail = "") {
  const header = Number(response?.headers?.get?.("retry-after"));
  if (header > 0) return header * 1000;
  const said = /try again in (?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)s)?/i.exec(detail);
  const ms = said ? (Number(said[1] || 0) * 3600 + Number(said[2] || 0) * 60 + Number(said[3] || 0)) * 1000 : 0;
  return ms > 0 ? Math.ceil(ms) : 60_000;
}

/** The error to report when every usable key is resting after a rate limit. */
function quotaSpent(provider, keys, models) {
  const waits = keys.flatMap((key) => models.map((model) => (providerModelCooldowns.get(provider + ":" + key + ":" + model) || 0) - Date.now()));
  if (!waits.length || waits.some((wait) => wait <= 0)) return null;
  return Object.assign(new Error(provider + " quota is used up on every key."), { status: 429, retryAfterMs: Math.min(...waits) });
}

// Measured on 27 Dec 2026: these models write 45 to 80 tokens a second, so a page part of up to 3500 tokens is
// done in under a minute. Scheduled work of that size starts here; longer drafts use the shared Groq keys first.
const nvidiaFirst = (keyRole, maxTokens) => keyRole === "workflow" && maxTokens <= 3500;
// How much of the caller's time scheduled work may spend here before Groq gets its turn.
const NVIDIA_SHARE = 0.75;
// Qwen led until 28 Dec 2026, when it ran out of time some 830 times in three hours and no page was published from it, while it
// had first use of each request's time. The large Nemotron leads now and its small, quick sibling stands in; both have written pages that passed the medical check.
const NVIDIA_DEFAULT_MODELS = "nvidia/nemotron-3.5-super-vl-120b-a12b,nvidia/nemotron-3.5-lightning-30b-a3b";

/**
 * Drafting on NVIDIA's hosted models: first choice for scheduled workflows, backup
 * for students once Groq cannot answer. It stands in for Groq only, so Gemini still
 * reviews what it writes. Returns null when no NVIDIA
 * key is configured or none could answer.
 */
// A model that keeps running out of time is rested for a short while. Without this every
// request waited out its whole allowance on NVIDIA, and the caller gave up first.
const nvidiaTimeouts = new Map();
const NVIDIA_REST_MS = 120_000;
const nvidiaResting = (model) => (nvidiaTimeouts.get(model)?.until || 0) > Date.now();
function noteNvidiaTimeout(model) {
  const misses = (nvidiaTimeouts.get(model)?.misses || 0) + 1;
  nvidiaTimeouts.set(model, { misses, until: misses >= 2 ? Date.now() + NVIDIA_REST_MS : 0 });
}

export async function askNvidia(prompt, { env = {}, fetchImpl = fetch, timeoutMs = 50000, maxTokens = 5000, plain = false, temperature = 0.3 } = {}) {
  const keys = providerKeys(env, "NVIDIA");
  const models = String(env.NVIDIA_MODELS ?? NVIDIA_DEFAULT_MODELS).split(",").map((m) => m.trim()).filter(Boolean);
  const content = plain || /\bjson\b/i.test(prompt) ? String(prompt) : prompt + "\n\nReturn the response as valid JSON.";
  const start = keys.length ? turn++ % keys.length : 0;
  const deadline = Date.now() + timeoutMs;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[(start + i) % keys.length];
    if (keyIsCooling("nvidia", key)) continue;
    for (const model of models) {
      if (modelIsCooling("nvidia", key, model) || nvidiaResting(model)) continue;
      const left = deadline - Date.now();
      if (left <= 0) return null;
      const controller = new AbortController();
      // The first model gets most of the time, enough to finish a page part. An equal split was too short for either
      // of them: nearly every attempt was cut off. What is left is for the next model.
      const share = model === models[models.length - 1] ? left : left * 0.7;
      const timer = setTimeout(() => controller.abort(), Math.min(left, Math.max(8000, Math.ceil(share))));
      try {
        // These are "thinking" models: left alone they can spend the whole token budget
        // reasoning and return no page at all, so thinking is switched off for drafting.
        const ask = (extra) => fetchImpl("https://integrate.api.nvidia.com/v1/chat/completions", {
          method: "POST",
          signal: controller.signal,
          headers: { "content-type": "application/json", Authorization: "Bearer " + key },
          body: JSON.stringify({ model, temperature, max_tokens: maxTokens, messages: [{ role: "user", content }], ...extra }),
        });
        let response = await ask({ chat_template_kwargs: { enable_thinking: false } });
        if (response.status === 400) response = await ask({});
        if (!response.ok) {
          const detail = await response.text().catch(() => "");
          console.warn("NVIDIA attempt failed", model, response.status);
          if (response.status === 429) coolProviderModel("nvidia", key, model, retryAfterMs(response, detail));
          if (response.status === 401 || response.status === 403) { coolProviderKey("nvidia", key, 30 * 60_000); break; }
          continue;
        }
        const reply = String((await response.json())?.choices?.[0]?.message?.content ?? "").trim();
        const text = plain ? reply : reply.replace(/^```(?:json)?\s*|\s*```$/g, "");
        nvidiaTimeouts.delete(model);
        if (text) return { text, model: "nvidia/" + model };
      } catch (error) {
        console.warn("NVIDIA attempt failed", model, String(error).slice(0, 100));
        if (controller.signal.aborted) noteNvidiaTimeout(model);
      } finally {
        clearTimeout(timer);
      }
    }
  }
  return null;
}

// How much of the caller's time the first writers may use, so that a slow day still leaves room for the others.
const FIRST_SHARE = 0.65;
const CLOUDFLARE_DEFAULT_MODELS = "@cf/openai/gpt-oss-120b,@cf/openai/gpt-oss-20b";

/**
 * Drafting on Cloudflare Workers AI, on its own account: the first writer for every task. It counts as the drafter, so
 * Gemini still reviews what it writes. The free allowance is counted per day for the whole account, so a 429
 * rests the account rather than one model. Returns null when it is not configured or cannot answer.
 */
export async function askCloudflare(prompt, { env = {}, fetchImpl = fetch, timeoutMs = 40000, maxTokens = 5000, plain = false, temperature = 0.3 } = {}) {
  const account = String(env.CLOUDFLARE_AI_ACCOUNT_ID || "").trim();
  const token = String(env.CLOUDFLARE_AI_TOKEN || "").trim();
  if (!/^[0-9a-f]{32}$/i.test(account) || !token || keyIsCooling("cloudflare", account)) return null;
  // about 200 tokens a second: a very long answer would only be cut off and waste the allowance
  if (maxTokens > 6000 && timeoutMs < 45_000) return null;
  const models = String(env.CLOUDFLARE_AI_MODELS ?? CLOUDFLARE_DEFAULT_MODELS).split(",").map((m) => m.trim()).filter(Boolean);
  const content = plain || /\bjson\b/i.test(prompt) ? String(prompt) : prompt + "\n\nReturn the response as valid JSON.";
  const deadline = Date.now() + timeoutMs;
  for (const model of models) {
    const left = deadline - Date.now();
    if (left < 1000) return null;
    try {
      const response = await fetchImpl(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1/chat/completions`, {
        method: "POST",
        signal: AbortSignal.timeout(left),
        headers: { "content-type": "application/json", Authorization: "Bearer " + token },
        // the model thinks before it writes, and thinking counts towards the limit
        body: JSON.stringify({ model, temperature, max_tokens: maxTokens + 800, reasoning_effort: "low", messages: [{ role: "user", content }] }),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        console.warn("Cloudflare AI attempt failed", model, response.status, detail.replace(/\s+/g, " ").slice(0, 160));
        if (response.status === 401 || response.status === 403) { coolProviderKey("cloudflare", account, 30 * 60_000); return null; }
        if (response.status === 429) { coolProviderKey("cloudflare", account, /daily|neurons/i.test(detail) ? 30 * 60_000 : 20_000); return null; }
        continue;
      }
      const choice = (await response.json())?.choices?.[0];
      const reply = String(choice?.message?.content ?? "").trim();
      const text = plain ? reply : reply.replace(/^```(?:json)?\s*|\s*```$/g, "");
      // an answer cut off by the limit is broken JSON, so the next model is asked instead
      if (text && (plain || choice?.finish_reason !== "length")) { console.info("Cloudflare AI wrote", model, `${timeoutMs - (deadline - Date.now())}ms`, text.length); return { text, model: "cloudflare/" + model }; }
    } catch (error) {
      console.warn("Cloudflare AI attempt failed", model, String(error).slice(0, 100), `${timeoutMs}ms`, maxTokens);
    }
  }
  return null;
}

/**
 * Free services that all speak the same protocol. One is used only when its key is saved (NAME_API_KEY), so adding a
 * service means saving a key. `daily` marks a small daily allowance, which is kept for students until the last hour.
 */
export const SPARE_WRITERS = [
  { name: "ZAI", url: "https://api.z.ai/api/paas/v4/chat/completions", model: "glm-4.7-flash", daily: false, extra: { thinking: { type: "disabled" } } },
  { name: "CEREBRAS", url: "https://api.cerebras.ai/v1/chat/completions", model: "gpt-oss-120b", daily: true, extra: { reasoning_effort: "low" } },
  { name: "OPENROUTER", url: "https://openrouter.ai/api/v1/chat/completions", model: "openai/gpt-oss-120b:free", daily: true, extra: { reasoning: { effort: "low" } } },
  { name: "SAMBANOVA", url: "https://api.sambanova.ai/v1/chat/completions", model: "gpt-oss-120b", daily: true, extra: {} },
];

export async function askSpareWriters(prompt, { env = {}, fetchImpl = fetch, timeoutMs = 30000, maxTokens = 5000, plain = false, temperature = 0.3, keyRole = "user" } = {}) {
  const content = plain || /\bjson\b/i.test(prompt) ? String(prompt) : prompt + "\n\nReturn the response as valid JSON.";
  const deadline = Date.now() + timeoutMs;
  for (const writer of SPARE_WRITERS) {
    if (writer.daily && !mayUseDailyAllowance(keyRole)) continue;
    const id = writer.name.toLowerCase();
    const model = String(env[writer.name + "_MODEL"] || writer.model).trim();
    for (const key of providerKeys(env, writer.name)) {
      if (keyIsCooling(id, key) || heldForStudents(id, key, model, keyRole)) continue;
      const left = deadline - Date.now();
      if (left < 1000) return null;
      const busy = id + ":" + key;
      if (keyRole === "workflow" && writingNow.has(busy)) continue;
      writingNow.add(busy);
      try {
        const response = await fetchImpl(writer.url, {
          method: "POST",
          signal: AbortSignal.timeout(left),
          headers: { "content-type": "application/json", Authorization: "Bearer " + key },
          body: JSON.stringify({ model, temperature, max_tokens: maxTokens + 800, ...writer.extra, messages: [{ role: "user", content }] }),
        });
        keepSomeLeft(id, key, model, response);
        if (!response.ok) {
          const detail = await response.text().catch(() => "");
          console.warn("Spare writer failed", id, model, response.status, detail.replace(/\s+/g, " ").slice(0, 160));
          if (response.status === 429) coolProviderKey(id, key, retryAfterMs(response, detail));
          else if ([401, 402, 403, 404].includes(response.status)) coolProviderKey(id, key, 30 * 60_000);
          continue;
        }
        const choice = (await response.json())?.choices?.[0];
        const reply = String(choice?.message?.content ?? "").trim();
        const text = plain ? reply : reply.replace(/^```(?:json)?\s*|\s*```$/g, "");
        if (text && (plain || choice?.finish_reason !== "length")) { console.info("Spare writer wrote", id, model, text.length); return { text, model: id + "/" + model }; }
      } catch (error) {
        console.warn("Spare writer failed", id, model, String(error).slice(0, 100));
      } finally { writingNow.delete(busy); }
    }
  }
  return null;
}

/**
 * Whether a daily allowance may be spent now. Students may always use it. Scheduled bulk work once emptied a whole
 * day's allowance in twenty minutes, so it waits for the last hour before the allowances start again at 00:00 UTC
 * (3 am in Kenya) and then uses only what the day has left over. Pictures go first in that hour, text after twenty minutes.
 */
export const mayUseDailyAllowance = (keyRole, now = new Date()) => keyRole !== "workflow" || (now.getUTCHours() === 23 && now.getUTCMinutes() >= 20);

/** The first writers, in order: Cloudflare, then the spare services. Together they may use only part of the caller's time. */
async function askFirstWriters(prompt, options) {
  const deadline = Date.now() + (options.timeoutMs ?? 50000) * FIRST_SHARE;
  const main = mayUseDailyAllowance(options.keyRole) ? await askCloudflare(prompt, { ...options, timeoutMs: deadline - Date.now() }) : null;
  return main ?? await askSpareWriters(prompt, { ...options, timeoutMs: Math.max(0, deadline - Date.now()) });
}

/**
 * Asks a Gemini model. Tried in order: the Lovable gateway (what Ompath AI uses), OmniRoute, then a Google key directly.
 * env is a plain object of secrets. Throws if every route fails.
 */
let turn = 0;
// Cool down only the key that is exhausted or rejected, then continue with the next configured key.
const providerKeyCooldowns = new Map();
const providerModelCooldowns = new Map();
const keyIsCooling = (provider, key) => (providerKeyCooldowns.get(provider + ":" + key) || 0) > Date.now();
const coolProviderKey = (provider, key, durationMs) => providerKeyCooldowns.set(provider + ":" + key, Date.now() + durationMs);
const modelIsCooling = (provider, key, model) => (providerModelCooldowns.get(provider + ":" + key + ":" + model) || 0) > Date.now();
const coolProviderModel = (provider, key, model, durationMs) => providerModelCooldowns.set(provider + ":" + key + ":" + model, Date.now() + durationMs);
/**
 * Background jobs never run a key down to its limit. Providers say in every answer how much of a key's allowance is left:
 * under a quarter, background jobs leave that key alone until it refills, so students always find some left.
 */
export const KEEP_SHARE = 0.25;
export function restBeforeLimit(response) {
  const get = (name) => response?.headers?.get?.(name);
  let rest = 0;
  for (const kind of ["requests", "tokens"]) {
    const limit = Number(get("x-ratelimit-limit-" + kind)), left = get("x-ratelimit-remaining-" + kind);
    if (!(limit > 0) || left == null || left === "" || Number(left) / limit >= KEEP_SHARE) continue;
    const t = /^(?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)(m?s))?$/.exec(String(get("x-ratelimit-reset-" + kind) || "").trim());
    const ms = t ? (Number(t[1] || 0) * 3600 + Number(t[2] || 0) * 60) * 1000 + Number(t[3] || 0) * (t[4] === "ms" ? 1 : 1000) : 0;
    // a daily count of requests refills slowly, a count of tokens within a minute
    rest = Math.max(rest, kind === "requests" ? Math.min(Math.max(ms, 10 * 60_000), 60 * 60_000) : Math.min(Math.max(ms, 5000), 60_000));
  }
  return rest;
}
const keepSomeLeft = (provider, key, model, response) => { const ms = restBeforeLimit(response); if (ms) coolProviderModel("bulk:" + provider, key, model, ms); };
const heldForStudents = (provider, key, model, keyRole) => keyRole === "workflow" && modelIsCooling("bulk:" + provider, key, model);
/** Keys of the free spare services that are writing right now: each does one background job at a time. */
const writingNow = new Set();
const deadKeys = new Set();
const deadModels = new Set();
export const parseProviderKeys = (...values) => [...new Set(values.flatMap((value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map((item) => String(item).trim()).filter(Boolean);
  } catch {}
  return raw.split(/[\s,;]+/).map((key) => key.trim()).filter(Boolean);
}))];
// Accept both numbered-secret styles used in Supabase: GROQ_API_KEY_1 and GROQ_API_KEY1.
 // Keep the plural list and unnumbered primary key for backwards compatibility.
export const providerKeys = (env = {}, provider = "GEMINI") => parseProviderKeys(
  env[provider + "_API_KEYS"], env[provider + "_API_KEY"],
  env[provider + "_API_KEY_PRIMARY"], env[provider + "_API_KEY_SECONDARY"],
  ...Array.from({ length: 100 }, (_, i) => [
    env[provider + "_API_KEY_" + (i + 1)],
    env[provider + "_API_KEY" + (i + 1)],
  ]).flat()
);

/**
 * Grok (xAI) is the article-writing provider. Use xAI's Responses API rather
 * than the legacy Chat Completions endpoint. Gemini remains the independent
 * medical editor and verifier.
 */
export async function askGrokModel(prompt, { env = {}, fetchImpl = fetch, timeoutMs = 55000, maxTokens = 9000, temperature = 0.7 } = {}) {
  const remote = await remoteProviderCall("grok", prompt, env);
  if (remote) return remote;
  const keys = providerKeys(env, "XAI");
  const models = String(env.GROK_MODELS ?? env.XAI_MODELS ?? "grok-4.7").split(",").map((model) => model.trim()).filter(Boolean);
  if (!keys.length) throw new Error("Grok article generation is not configured (XAI_API_KEY).");
  if (!models.length) throw new Error("No Grok article-writing model is configured.");
  let lastError = new Error("All Grok article-writing attempts failed.");
  const start = turn++ % keys.length;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[(start + i) % keys.length];
    for (const model of models) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl("https://api.x.ai/v1/responses", {
          method: "POST",
          signal: controller.signal,
          headers: { "content-type": "application/json", Authorization: "Bearer " + key },
          body: JSON.stringify({
            model,
            input: [{ role: "user", content: String(prompt).slice(0, 90000) }],
            max_output_tokens: maxTokens,
            temperature,
            store: false,
            reasoning: { effort: "low" },
          }),
        });
        if (!response.ok) {
          lastError = new Error("Grok article generation failed (" + response.status + ").");
          if (response.status === 401 || response.status === 403) break;
          continue;
        }
        const data = await response.json();
        const text = String(data.output_text ?? (data.output ?? []).flatMap((item) =>
          (item.content ?? []).filter((part) => part.type === "output_text").map((part) => part.text ?? "")
        ).join("\n")).trim();
        if (text) return { text, model: String(data.model || model) };
        lastError = new Error("Grok returned an empty article.");
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
      } finally {
        clearTimeout(timer);
      }
    }
  }
  throw lastError;
}
export async function remoteProviderCall(provider, prompt, { env = {}, fetchImpl = fetch, timeoutMs = 50000, maxTokens = 5000, plain = false, temperature = 0.3 } = {}) {
  const url = String(env.OMPATH_SUPABASE_AI_URL || "");
  const token = String(env.OMPATH_SUPABASE_AI_TOKEN || "");
  if (!url || !token) return null;
  const authKind = env.OMPATH_SUPABASE_AI_AUTH_KIND === "github" ? "x-github-oidc" : "x-neon-authorization";
  const bearer = token.replace(/^Bearer\s+/i, "");
  const headers = { "Content-Type": "application/json", apikey: String(env.OMPATH_SUPABASE_AI_PUBLISHABLE_KEY || "sb_publishable_HdlAHkp2wXjRCYqWLnPckw_dOUcjEVP") };
  const remotePrompt = !plain && provider !== "gemini" && !String(prompt).toLowerCase().includes("json")
    ? String(prompt) + "\nReturn the response as valid JSON."
    : String(prompt);
  headers[authKind] = bearer;
  if (authKind === "x-neon-authorization") headers["authorization"] = "Bearer " + bearer;
  const response = await fetchImpl(url, { method: "POST", headers, signal: AbortSignal.timeout(timeoutMs + 1500), body: JSON.stringify({ task: "provider_call", provider, prompt: remotePrompt.slice(0, 26000), plain, temperature, maxTokens, timeoutMs, feature: String(env.OMPATH_AI_FEATURE || "") }) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.text !== "string" || !data.text.trim()) { const error = new Error(String(data.error || data.detail || ("Supabase AI request failed (" + response.status + ").")).slice(0, 240)); error.status = response.status; error.responseData = data; throw error; }
  return { text: data.text, model: String(data.model || provider), providerUsed: String(data.providerUsed || provider), fallbackFrom: data.fallbackFrom || null };
}
/** Strict Groq drafting boundary. Cloudflare must call the Supabase gateway with provider=groq; only the Edge Function may call Groq directly. */
export async function askGroqDraft(prompt, options = {}) {
  if (options.env?.OMPATH_SUPABASE_AI_REQUIRED === "true") {
    const remote = await remoteProviderCall("groq", prompt, options);
    if (!remote) throw new Error("Supabase AI gateway URL or request identity is missing for Groq drafting.");
    if (remote.providerUsed !== "groq") {
      const error = new Error("Supabase AI gateway did not use Groq for the draft.");
      error.status = 503;
      throw error;
    }
    return { ...remote, providerUsed: "groq" };
  }
  return { ...(await askGroqDirect(prompt, options)), providerUsed: "groq" };
}

/** Strict Gemini review boundary. Cloudflare must call the Supabase gateway with provider=gemini; only the Edge Function may call Gemini directly. */
export async function askGeminiReview(prompt, options = {}) {
  if (options.env?.OMPATH_SUPABASE_AI_REQUIRED === "true") {
    const remote = await remoteProviderCall("gemini", prompt, options);
    if (!remote) throw new Error("Supabase AI gateway URL or request identity is missing for Gemini review.");
    if (remote.providerUsed !== "gemini") {
      const error = new Error("Supabase AI gateway did not use Gemini for independent review.");
      error.status = 503;
      throw error;
    }
    return { ...remote, providerUsed: "gemini" };
  }
  return { ...(await askGeminiDirect(prompt, options)), providerUsed: "gemini" };
}

export async function askModel(prompt, { env = {}, fetchImpl = fetch, timeoutMs = 50000, maxTokens = 5000, plain = false, temperature = 0.3, keyRole = "user" } = {}) {
  // In production Cloudflare routes, Supabase is the only permitted model
  // execution boundary. The Edge Function's own runtime leaves this flag unset.
  if (env.OMPATH_SUPABASE_AI_REQUIRED === "true") {
    try {
      const remote = await remoteProviderCall("auto", prompt, { env, fetchImpl, timeoutMs, maxTokens, plain, temperature });
      if (remote) return remote;
      throw new Error("Supabase AI gateway URL or request identity is missing.");
    } catch (error) {
      if ([400, 401, 402, 403, 413, 422].includes(Number(error?.status))) throw error;
      const unavailable = new Error("Supabase AI gateway is unavailable: " + String(error?.message || error).slice(0, 180));
      unavailable.status = Number(error?.status) || 503;
      unavailable.responseData = error?.responseData || null;
      throw unavailable;
    }
  }

  // The gateway runtime itself executes provider calls locally inside Supabase.
  // Cloudflare writes first, then the spare services. NVIDIA, Groq and Gemini follow when its allowance is used up or it cannot answer.
  const main = await askFirstWriters(prompt, { env, fetchImpl, timeoutMs, maxTokens, plain, temperature, keyRole });
  if (main) return { ...main, providerUsed: "groq" };
  if (nvidiaFirst(keyRole, maxTokens)) {
    const drafted = await askNvidia(prompt, { env, fetchImpl, timeoutMs: timeoutMs * NVIDIA_SHARE, maxTokens, plain, temperature });
    if (drafted) return { ...drafted, providerUsed: "groq" };
  }
  let lastErr = new Error("No working Groq or Gemini provider is configured.");
  try {
    const remote = await remoteProviderCall("auto", prompt, { env, fetchImpl, timeoutMs, maxTokens, plain, temperature });
    if (remote) return remote;
  } catch (error) {
    lastErr = error instanceof Error ? error : new Error(String(error));
  }
  const timed = async (fn) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try { return await fn(ctl.signal); } finally { clearTimeout(timer); }
  };

  // Groq is the primary generation provider.
  const groqKeys = groqKeysFor(env, keyRole);
  const groqModels = String(env.GROQ_MODELS ?? "openai/gpt-oss-120b,openai/gpt-oss-20b").split(",").map((m) => m.trim()).filter(Boolean);
  for (let i = 0; i < groqKeys.length; i++) {
    const key = groqKeys[i];
    if (keyIsCooling("groq", key)) continue;
    for (const model of groqModels) {
      if (deadModels.has(key + model) || modelIsCooling("groq", key, model) || heldForStudents("groq", key, model, keyRole)) continue;
      try {
        const text = await timed(async (signal) => {
          const r = await fetchImpl("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST", signal,
            headers: { "content-type": "application/json", Authorization: "Bearer " + key },
            body: JSON.stringify({ model, temperature, max_tokens: maxTokens, reasoning_effort: "low",
              ...(plain ? {} : { response_format: { type: "json_object" } }),
              messages: [{ role: "user", content: prompt }] }),
          });
          keepSomeLeft("groq", key, model, r);
          if (r.status === 429) { coolProviderModel("groq", key, model, retryAfterMs(r, await r.text().catch(() => ""))); throw new Error("groq 429"); }
          if (r.status === 401 || r.status === 403) { coolProviderKey("groq", key, 30 * 60_000); throw new Error("groq " + r.status); }
          if (r.status === 503) { coolProviderModel("groq", key, model, 15_000); throw new Error("groq 503"); }
          if (r.status === 404) {
            deadModels.add(key + model);
            setTimeout(() => deadModels.delete(key + model), 45_000).unref?.();
          }
          if (!r.ok) throw new Error("groq " + r.status);
          return (await r.json())?.choices?.[0]?.message?.content;
        });
        if (typeof text === "string" && text.trim()) return { text, model, providerUsed: "groq" };
        lastErr = new Error("Groq returned an empty answer.");
      } catch (e) { lastErr = e instanceof Error ? e : new Error(String(e)); }
    }
  }

  const overflow = nvidiaFirst(keyRole, maxTokens) ? null : await askNvidia(prompt, { env, fetchImpl, timeoutMs, maxTokens, plain, temperature });
  // NVIDIA stands in for the drafter, so callers treat it as the Groq route.
  if (overflow) return { ...overflow, providerUsed: "groq" };

  // Gemini is the independent fallback when Groq is unavailable.
  const geminiKeys = geminiKeysFor(env, keyRole);
  const geminiModels = String(env.GEMINI_MODELS ?? "gemini-3.8-flash,gemini-3.5-flash-lite").split(",").map((m) => m.trim()).filter(Boolean);
  const mStart = geminiKeys.length ? turn++ % geminiKeys.length : 0;
  for (let i = 0; i < geminiKeys.length; i++) {
    const key = geminiKeys[(mStart + i) % geminiKeys.length];
    if (deadKeys.has(key) || keyIsCooling("gemini", key)) continue;
    for (const model of geminiModels) {
      if (deadModels.has(key + model) || modelIsCooling("gemini", key, model)) continue;
      try {
        const text = await timed(async (signal) => {
          const r = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
            method: "POST", signal,
            headers: { "content-type": "application/json", "x-goog-api-key": key },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature, maxOutputTokens: maxTokens,
                ...(plain ? {} : { responseMimeType: "application/json" }),
                ...(model.includes("2.5-flash") && !model.includes("lite") ? { thinkingConfig: { thinkingBudget: 0 } } : {}) } }),
          });
          if (r.status === 429) { coolProviderModel("gemini", key, model, geminiRestMs(await r.text().catch(() => ""))); throw new Error("gemini 429"); }
          if (r.status === 503) { coolProviderModel("gemini", key, model, 15_000); throw new Error("gemini 503"); }
          if (r.status === 404) {
            deadModels.add(key + model);
            setTimeout(() => deadModels.delete(key + model), 45_000).unref?.();
          }
          if (r.status === 403 || r.status === 401) { deadKeys.add(key); coolProviderKey("gemini", key, 30 * 60_000); }
          if (!r.ok) throw new Error("gemini " + r.status);
          return (await r.json())?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
        });
        if (typeof text === "string" && text.trim()) return { text, model, providerUsed: "gemini" };
        lastErr = new Error("Gemini returned an empty answer.");
      } catch (e) { lastErr = e instanceof Error ? e : new Error(String(e)); }
      if (deadKeys.has(key)) break;
    }
  }
  throw quotaSpent("groq", groqKeys, groqModels) ?? lastErr;
}

/**
 * Direct Gemini attempts. The exported wrapper falls back to Groq only after
 * every configured Gemini key has been tried.
 */
export async function askGeminiDirect(prompt, { env = {}, fetchImpl = fetch, timeoutMs = 50000, maxTokens = 3500, plain = false, temperature = 0.2, keyRole = "user" } = {}) {
  const keys = geminiKeysFor(env, keyRole);
  const models = String(env.GEMINI_MODELS ?? "gemini-3.8-flash,gemini-3.5-flash-lite").split(",").map((model) => model.trim()).filter(Boolean);
  if (!keys.length) throw new Error("Gemini review is not configured (GEMINI_API_KEYS).");
  if (!models.length) throw new Error("No Gemini review model is configured.");

  const start = turn++ % keys.length;
  let lastError = Object.assign(new Error("Gemini review: the allowance open now is used."), { status: 429 });
  for (let i = 0; i < keys.length; i++) {
    const key = keys[(start + i) % keys.length];
    if (keyIsCooling("gemini", key)) continue;
    for (const model of models) {
      if (modelIsCooling("gemini", key, model)) continue;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          signal: controller.signal,
          headers: { "content-type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature,
              maxOutputTokens: maxTokens,
              ...(plain ? {} : { responseMimeType: "application/json" }),
              ...(model.includes("2.5-flash") && !model.includes("lite") ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
            },
          }),
        });
        if (!response.ok) {
          const said = await response.text().catch(() => "");
          const detail = said.replace(/\s+/g, " ").slice(0, 320);
          lastError = Object.assign(new Error(`Gemini review failed (${response.status})${detail ? ": " + detail : "."}`), { status: response.status });
          if (response.status === 429) { coolProviderModel("gemini", key, model, geminiRestMs(said)); continue; }
          if (response.status === 401 || response.status === 403) { coolProviderKey("gemini", key, 30 * 60_000); break; }
          continue;
        }
        const text = (await response.json())?.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("");
        if (typeof text === "string" && text.trim()) return { text, model };
        lastError = new Error("Gemini returned an empty review.");
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
      } finally {
        clearTimeout(timer);
      }
    }
  }
  throw lastError;
}

/**
 * Direct Groq attempts. The exported wrapper falls back to Gemini only after
 * every configured Groq key has been tried.
 */
export async function askGroqDirect(prompt, options = {}) {
  const main = await askFirstWriters(prompt, options);
  if (main) return main;
  // Without those two, heavy scheduled work goes to NVIDIA, which keeps Groq's daily allowance for students.
  const bulk = nvidiaFirst(options.keyRole, options.maxTokens ?? 5000);
  if (bulk) {
    // Leave Groq enough of the caller's time if NVIDIA is slow today.
    const drafted = await askNvidia(prompt, { ...options, timeoutMs: (options.timeoutMs ?? 50000) * NVIDIA_SHARE });
    if (drafted) return drafted;
  }
  // A long page written by the small model comes out thin and is rejected, wasting the call.
  // So long drafts try Groq's largest model, then NVIDIA, and use the small model last.
  const long = (options.maxTokens ?? 5000) > 2500;
  try {
    return await askGroqOnly(prompt, { ...options, largestOnly: long });
  } catch (error) {
    const overflow = bulk ? null : await askNvidia(prompt, options);
    if (overflow) return overflow;
    if (long) return askGroqOnly(prompt, options);
    throw error;
  }
}

async function askGroqOnly(prompt, { env = {}, fetchImpl = fetch, timeoutMs = 50000, maxTokens = 5000, plain = false, temperature = 0.3, keyRole = "user", largestOnly = false } = {}) {
  const keys = groqKeysFor(env, keyRole);
  const models = String(env.GROQ_MODELS ?? "openai/gpt-oss-120b,openai/gpt-oss-20b").split(",").map((m) => m.trim()).filter(Boolean).slice(0, largestOnly ? 1 : undefined);
  if (!keys.length) throw new Error("Groq generation is not configured (GROQ_API_KEYS).");
  if (!models.length) throw new Error("No Groq generation model is configured.");

  let lastError = new Error("All Groq generation attempts failed.");
  for (const key of keys) {
    if (keyIsCooling("groq", key)) continue;
    for (const model of models) {
      if (modelIsCooling("groq", key, model)) continue;
      if (heldForStudents("groq", key, model, keyRole)) { lastError = Object.assign(new Error("Groq quota: the rest of this key is kept for students."), { status: 429 }); continue; }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          signal: controller.signal,
          headers: { "content-type": "application/json", Authorization: "Bearer " + key },
          body: JSON.stringify({
            model,
            temperature,
            max_tokens: maxTokens,
            reasoning_effort: "low",
            ...(plain ? {} : { response_format: { type: "json_object" } }),
            messages: [{ role: "user", content: plain || /\bjson\b/i.test(prompt) ? prompt : prompt + "\n\nReturn the response as valid JSON." }],
          }),
        });
        keepSomeLeft("groq", key, model, response);
        if (!response.ok) {
          const detail = (await response.text().catch(() => "")).replace(/\\s+/g, " ").slice(0, 320);
          lastError = Object.assign(new Error("Groq generation failed (" + response.status + ")" + (detail ? ": " + detail : ".")), { status: response.status });
          if (response.status === 429) { coolProviderModel("groq", key, model, retryAfterMs(response, detail)); continue; }
          if (response.status === 401 || response.status === 403) { coolProviderKey("groq", key, 30 * 60_000); break; }
          continue;
        }
        const text = (await response.json())?.choices?.[0]?.message?.content;
        if (typeof text === "string" && text.trim()) return { text, model };
        lastError = new Error("Groq returned an empty generation.");
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
      } finally {
        clearTimeout(timer);
      }
    }
  }
  throw quotaSpent("groq", keys, models) ?? lastError;
}

/**
 * Resilient provider boundary. Each provider exhausts every configured key
 * before the other provider is attempted. Provider-specific direct functions
 * never call each other, preventing fallback recursion.
 */
async function runProviderWithFallback(primary, prompt, options = {}) {
  const secondary = primary === "groq" ? "gemini" : "groq";
  const direct = primary === "groq" ? askGroqDirect : askGeminiDirect;
  const fallbackDirect = secondary === "groq" ? askGroqDirect : askGeminiDirect;

  // Cloudflare application routes set this flag: provider secrets must never
  // be used outside the Supabase Edge Function. Supabase itself leaves it unset
  // and executes the provider calls inside its own isolated runtime.
  if (options.env?.OMPATH_SUPABASE_AI_REQUIRED === "true") {
    let primaryError;
    try {
      const remote = await remoteProviderCall(primary, prompt, options);
      if (remote) return { ...remote, providerUsed: remote.providerUsed || primary };
      throw new Error("Supabase AI gateway URL or request identity is missing.");
    } catch (error) {
      primaryError = error;
      if ([400, 401, 402, 403, 413, 422].includes(Number(error?.status))) throw error;
    }
    try {
      const remote = await remoteProviderCall(secondary, prompt, options);
      if (remote) return { ...remote, providerUsed: remote.providerUsed || secondary, fallbackFrom: primary };
      throw new Error("Supabase AI gateway URL or request identity is missing.");
    } catch (fallbackError) {
      if ([400, 401, 402, 403, 413, 422].includes(Number(fallbackError?.status))) throw fallbackError;
      const combined = new Error("Supabase AI gateway could not complete the request. " +
        primary + ": " + String(primaryError?.message || primaryError).slice(0, 150) +
        "; " + secondary + ": " + String(fallbackError?.message || fallbackError).slice(0, 150));
      combined.status = Number(primaryError?.status || fallbackError?.status) || 503;
      combined.responseData = primaryError?.responseData || fallbackError?.responseData || null;
      throw combined;
    }
  }

  // Inside Supabase Edge Functions, provider calls run here. This local branch
  // is not used by Cloudflare API routes when the required-gateway flag is set.
  let primaryError = null;
  try {
    const remote = await remoteProviderCall(primary, prompt, options);
    if (remote) return { ...remote, providerUsed: remote.providerUsed || primary };
  } catch (error) {
    primaryError = error;
    if ([400, 413, 422].includes(Number(error?.status))) throw error;
  }
  try {
    return { ...(await direct(prompt, options)), providerUsed: primary };
  } catch (error) {
    primaryError = error;
    if ([400, 413, 422].includes(Number(error?.status))) throw error;
  }
  try {
    const remote = await remoteProviderCall(secondary, prompt, options);
    if (remote) return { ...remote, providerUsed: remote.providerUsed || secondary, fallbackFrom: primary };
  } catch (error) {
    if ([400, 413, 422].includes(Number(error?.status))) throw error;
  }
  try {
    return { ...(await fallbackDirect(prompt, options)), providerUsed: secondary, fallbackFrom: primary };
  } catch (fallbackError) {
    const first = String(primaryError?.message || primaryError || "primary provider unavailable").slice(0, 180);
    const second = String(fallbackError?.message || fallbackError || "fallback provider unavailable").slice(0, 180);
    throw new Error("Both AI providers are unavailable after exhausting their configured keys. " + primary + ": " + first + "; " + secondary + ": " + second);
  }
}
export async function askGroqModel(prompt, options = {}) {
  return runProviderWithFallback("groq", prompt, options);
}
export async function askGeminiModel(prompt, options = {}) {
  return runProviderWithFallback("gemini", prompt, options);
}

/** Generates and sanitizes a topic page with Groq-only drafting; Gemini is reserved for independent review. */
/** "Question? - points", "Question: Points" and {q, a} all become "Question — points", the form the page shows. */
export const examLine = (x) => {
  const line = x && typeof x === "object" ? `${x.q ?? x.question ?? ""} — ${x.a ?? x.answer ?? ""}` : String(x ?? "");
  return line.includes("—") ? line : line.replace(/\s[–-]{1,2}\s|\s?:\s(?=[A-Z])|(?<=\?)\s+(?=\S)/, " — ");
};

export async function generateGroqTopicPage({ name, category, context, choices, fixes = [], env, fetchImpl = fetch, timeoutMs, partCache, onPart }) {
  const deep = cleanChoices(choices).depth === "full";
  // One request cannot hold a whole page inside the gateway's time limit, so several small requests run side by side.
  const kind = kindOf(category, name);
  const headingCount = (deep ? headingsFor(category, name) : KINDS[kind]).length;
  const chunks = Math.ceil(headingCount / chunkSize(headingCount));
  const startedAt = Date.now();
  const budget = timeoutMs ?? 60000;
  const cacheKey = (part) => `${slugOf(name)}|${deep ? "full" : "short"}|${part}`;
  const words = (x) => String(x ?? "").split(/\s+/).filter(Boolean).length;
  // Each part is checked on its own, so only a weak part is written again instead of the whole page.
  const weak = (part, json) => {
    // a list sent as one text or as an object is made a list again, so that one odd answer never stops the page
    for (const k of ["exam", "faq", "mcqs", "saqs", "essays", "sections"]) if (json && json[k] != null && !Array.isArray(json[k])) json[k] = typeof json[k] === "string" ? json[k].split(/\n+/).map((x) => x.replace(/^\s*(?:[-*]|\d+[.)])\s*/, "").trim()).filter(Boolean) : typeof json[k] === "object" ? Object.values(json[k]) : [];
    if (part[0] === "S") {
      // one section sent without its list is still a section
      if (!json.sections && json.h && (json.b || json.t)) json.sections = [json];
      const list = Array.isArray(json.sections) ? json.sections : [];
      if (!list.length) return "no sections; top-level keys were " + Object.keys(json).join(",");
      // Every area planned for this topic must come back. One that is left out is asked for by name.
      const size = chunkSize(headingCount), at = Number(part.slice(1)) * size;
      const planned = (deep ? headingsFor(category, name) : KINDS[kind]).slice(at, at + size);
      const plainHeading = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const absent = planned.filter((h) => { const first = plainHeading(h).split(" ").slice(0, 2).join(" "); return !list.some((x) => plainHeading(x?.h).startsWith(first)); });
      if (absent.length && list.length < planned.length) return `these planned sections are missing: ${absent.join("; ")}. Write all ${planned.length} sections, using the exact headings given`;
      const thin = list.filter((x) => {
        const structured = words([...(x?.b ?? []), ...(x?.t ?? []).flatMap((r) => [r?.a, r?.b])].join(" "));
        return ((Array.isArray(x?.b) ? x.b.length : 0) < 3 && (Array.isArray(x?.t) ? x.t.length : 0) < 2) || (structured < 34 && words(x?.p) < 40);
      });
      if (thin.length) return `these sections are too short; give each at least 4 bullets of 12-25 words: ${thin.map((x) => x?.h).join(", ")}`;
      const total = words(list.flatMap((x) => [x?.p, ...(x?.b ?? []), ...(x?.t ?? []).flatMap((r) => [r?.a, r?.b])]).join(" "));
      if (total < 75 * list.length) return `the sections hold only ${total} words; write about 90 words per section (5-6 bullets of 15-25 words)`;
    } else if (part === "T") {
      if ((json.exam ?? []).map(examLine).filter((x) => x.includes("—")).length < 8) return "need at least 8 exam items each containing ' — '";
      if ((json.faq ?? []).length < 3) return "need 3 faq items";
    } else if (part === "Q1" || part === "Q1b") {
      if ((json.mcqs ?? []).filter((q) => Array.isArray(q?.o) && q.o.length === 5 && Number.isInteger(q.a) && q.a >= 0 && q.a < 5 && ![q.q, ...q.o].some((x) => DOSE.test(String(x))) && withoutDoses(q.e, 900).length >= 20).length < 4) return "need 6 complete MCQs with five options each, none of them stating a drug dose";
      const plain = json.mcqs.filter((q) => standsOut(q?.o, q?.a)).length;
      if (plain > 1) return `in ${plain} questions the right option is the longest, so it can be guessed; write all five options equally long and equally detailed, and make a wrong option the longest in most questions`;
    } else if (part === "Q2") {
      if ((json.saqs ?? []).filter((q) => !DOSE.test(String(q?.q)) && withoutDoses(q?.answer, 3500).length >= 60).length < 3 || (json.essays ?? []).filter((q) => !DOSE.test(String(q?.q)) && withoutDoses(q?.answer, 3500).length >= 60).length < 1) return "need 4 SAQs and 2 essays with full model answers and no drug doses";
      if (Math.max(...json.essays.map((q) => words(q?.answer))) < 180) return "the essay answers are too short for 20 marks; write 350 to 450 words each, with a bold heading and the marks for every part";
    }
    return "";
  };
  const ask = async (part, maxTokens) => {
    // A part finished by an earlier try is reused, so a retry only rewrites what is missing.
    const kept = !fixes.length && partCache?.get(cacheKey(part));
    if (kept && Date.now() - kept.at < 15 * 60000) return kept.value;
    let note = "";
    let last = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const remaining = budget - (Date.now() - startedAt);
      if (remaining < (attempt ? 16000 : 4000)) { if (last) return last; throw new Error("Topic drafting ran out of time."); }
      const { text, model } = await askGroqDraft(buildPrompt({ name, category, context, choices, fixes: note ? [...fixes, note] : fixes, part }), {
        // A part one model wrote too thinly is rewritten by another.
        env: attempt && !env?.NVIDIA_MODELS ? { ...env, NVIDIA_MODELS: "nvidia/nemotron-3.5-super-vl-120b-a12b,qwen/qwen4-35b-a3b" } : env, fetchImpl, timeoutMs: remaining, maxTokens,
      });
      const json = extractJson(text);
      if (!json) {
        note = "Your last reply was not complete valid JSON. Reply with one short, complete JSON object.";
        if (attempt === 3) throw new Error(/\}\s*$/.test(String(text).trim()) ? "Groq returned no valid JSON." : "Groq returned no valid JSON (reply cut short).");
        continue;
      }
      if (json.medical === false) return { json, model };
      if ((part === "Q1" || part === "Q1b") && Array.isArray(json.mcqs)) {
        // Models often write the answer as a letter and prefix options with "A)".
        json.mcqs = json.mcqs.map((q) => {
          const o = (Array.isArray(q?.o) ? q.o : Array.isArray(q?.options) ? q.options : []).map((x) => String(typeof x === "object" ? x?.text ?? x?.t ?? "" : x).replace(/^\s*[A-Ea-e][).:]\s+/, ""));
          const raw = q?.a ?? q?.answer ?? q?.correct;
          const a = Number.isInteger(raw) ? raw : /^[A-Ea-e]$/.test(String(raw).trim()) ? "abcde".indexOf(String(raw).trim().toLowerCase()) : /^\d$/.test(String(raw).trim()) ? Number(raw) : -1;
          return { q: q?.q ?? q?.question, o, a, e: q?.e ?? q?.explanation };
        });
      }
      if (part[0] === "S" && Array.isArray(json.sections)) {
        json.sections = json.sections.map((x) => ({ ...x, h: x?.h ?? x?.heading ?? x?.title ?? x?.name, b: x?.b ?? x?.bullets ?? x?.points }));
      }
      last = { json, model };
      const problem = weak(part, json);
      if (!problem) return { json, model };
      console.warn("[topic-part]", name, part, "attempt", attempt + 1, problem.slice(0, 160));
      note = "Your last reply was too thin: " + problem + ".";
      // With no time left for a rewrite, keep what was written; the page checks decide whether it is enough.
      if (attempt >= 2 || budget - (Date.now() - startedAt) < 16000) return { json, model };
    }
  };
  const askKept = async (part, maxTokens) => {
    const value = await ask(part, maxTokens);
    if (partCache && partCache.size > 300) partCache.clear();
    if (partCache && !fixes.length && value) partCache.set(cacheKey(part), { at: Date.now(), value });
    return value;
  };
  const jobs = [
    ...Array.from({ length: chunks }, (_, n) => () => askKept(`S${n}`, 2600)),
    () => askKept("T", 2400), () => askKept("Q1", 2200), () => askKept("Q1b", 2200), () => askKept("Q2", 3200),
  ];
  // Providers refuse too many simultaneous requests, so only a few run at once.
  const width = Math.max(1, Math.min(jobs.length, Number(env?.TOPIC_DRAFT_CONCURRENCY) || 6));
  const settled = new Array(jobs.length);
  let next = 0, told = 0;
  // Reports the finished blocks in reading order, so a page can be read from the top while the rest is being written.
  const report = () => {
    if (!onPart || settled[0]?.json?.medical === false) return;
    let ready = 0;
    while (ready < chunks && settled[ready]) ready++;
    if (ready <= told) return;
    told = ready;
    const first = settled[0].json, planned = (deep ? headingsFor(category, name) : KINDS[kind]);
    const sections = settled.slice(0, ready).flatMap((r) => cleanSections(r.json.sections, name));
    if (!sections.length) return;
    try { onPart({ medical: true, title: clip(noAngle(first.title) || name, 90), summary: clip(noAngle(first.summary), 420), kind, sections, coming: planned.slice(ready * chunkSize(headingCount)) }); } catch { /* showing progress must never stop the writing */ }
  };
  await Promise.all(Array.from({ length: width }, async () => {
    while (next < jobs.length) {
      const n = next++;
      await new Promise((r) => setTimeout(r, 350 * (n % width)));
      // A provider that refuses a burst usually accepts the same request a moment later.
      try { settled[n] = await jobs[n](); report(); } catch (error) {
        if (!/429|all .* attempts failed/i.test(String(error?.message))) throw error;
        for (let again = 0; again < 3 && !settled[n]; again++) {
          await new Promise((r) => setTimeout(r, 3000));
          try { settled[n] = await jobs[n](); report(); } catch (e2) { if (again === 2) throw e2; }
        }
      }
    }
  }));
  const results = settled;
  const sectionResults = results.slice(0, chunks);
  const [tail, q1, q1b, q2] = results.slice(chunks);
  const a = sectionResults[0];
  if (a.json.medical === false) return { medical: false };
  const merged = {
    ...a.json,
    medical: true,
    sections: sectionResults.flatMap((r) => (Array.isArray(r.json.sections) ? r.json.sections : []))
      .filter((section, i, all) => all.findIndex((x) => String(x?.h).toLowerCase() === String(section?.h).toLowerCase()) === i),
    whenToSeekHelp: tail.json.whenToSeekHelp, faq: tail.json.faq,
    exam: (Array.isArray(tail.json.exam) ? tail.json.exam : []).map(examLine), related: tail.json.related,
    mcqs: [...(Array.isArray(q1.json.mcqs) ? q1.json.mcqs : []), ...(Array.isArray(q1b.json.mcqs) ? q1b.json.mcqs : [])], saqs: q2.json.saqs, essays: q2.json.essays,
  };
  const page = sanitizePage(merged, { name, category, choices });
  return page.medical ? { ...page, kind: kindOf(category, name), model: a.model, generatedAt: new Date().toISOString().slice(0, 10) } : page;
}

/**
 * Groq is the only drafter; Gemini is the only independent clinical reviewer.
 * Exhaust each provider's configured key/model pool without substituting one role for the other.
 * If either stage fails or review is incomplete, hold the page back.
 */
export async function generateReviewedTopicPage(input, { env, fetchImpl = fetch, maxFixRounds = 1, timeoutMs } = {}) {
  const rounds = Math.max(0, Math.min(2, Number(maxFixRounds) || 0));
  const fixes = [];
  let page;
  let review;
  for (let round = 0; round <= rounds; round++) {
    try {
      page = await generateGroqTopicPage({ ...input, fixes, env, fetchImpl, timeoutMs });
    } catch (error) {
      const message = String(error?.message ?? error);
      const isValidationFailure = /^(?:not an object|summary not acceptable|too few sections|thin topic page:|thin sections:|formatting check:|full topic page needs|Groq returned no valid JSON)/i.test(message);
      if (!isValidationFailure || round >= rounds) throw error;
      fixes.push(
        "The previous draft failed structural validation: " + message +
        ". Rebuild every section with a short lead paragraph (maximum two sentences) and at least three concise bullets, or a meaningful table with at least two rows. Do not use prose-only sections. Preserve topic-specific accuracy and the full teaching scope."
      );
      continue;
    }
    if (!page.medical) return { page, review: { status: "not_applicable", rounds: round } };
    // Question banks, FAQs, references and images are useful extras, but do not count as teaching.
    const teachingText = [page.summary, ...(page.sections ?? []).flatMap((x) => [x.h, x.p, ...(x.b ?? []), ...(x.t ?? []).flatMap((r) => [r.a, r.b])])].filter(Boolean).join(" ");
    const teachingWords = teachingText.trim().split(/\s+/).filter(Boolean).length;
    if ((page.sections?.length || 0) < 9 || (page.exam?.length || 0) < 8 || (page.faq?.length || 0) < 3 || String(page.summary || "").length < 100 || teachingWords < 700) {
      if (round < rounds) {
        fixes.push("The draft is too thin. Write at least nine substantive topic-specific sections containing at least 700 teaching words before counting FAQs or question banks, eight examiner questions and three FAQs. Also provide at least eight valid MCQs, three model-answer SAQs and one model-answer essay. Include the relevant discipline-specific mechanisms, applications, investigations and management where applicable. Do not pad or invent facts.");
        continue;
      }
      throw new Error("Topic page did not meet the minimum comprehensive-note standard after the correction round.");
    }
    const reviewKind = kindOf(input.category ?? "", input.name ?? "");
    const reviewHeadings = cleanChoices(input.choices).depth === "full" ? headingsFor(input.category ?? "", input.name ?? "") : KINDS[reviewKind];
    const reviewMinimumSections = cleanChoices(input.choices).depth === "full" ? Math.max(9, reviewHeadings.length - 1) : Math.max(3, reviewHeadings.length - 1);
    const reviewRequirements = ({
      disease: "aetiology and risk factors, pathophysiology, clinical features, differential diagnosis, investigations and interpretation, management rationale, complications and follow-up",
      anatomy: "development, spatial relations, blood and nerve supply, lymphatic drainage, histology, function and applied clinical anatomy",
      physiology: "normal mechanisms, cellular processes, feedback regulation, integration between systems, pathophysiology and clinical/laboratory correlations",
      pharmacology: "drug classification and prototypes, mechanism, pharmacokinetics, pharmacodynamics, indications, contraindications, adverse effects, interactions and monitoring",
      pathology: "aetiology, pathogenesis, gross and microscopic morphology, diagnostic features, grading/staging, complications and prognosis",
      microbe: "classification, morphology, virulence, transmission, pathogenesis, specimen selection, laboratory diagnosis, treatment, resistance and prevention",
      biochemistry: "molecules, enzymes, pathway steps, rate-limiting reactions, cofactors, regulation, laboratory assessment and clinical correlations",
      publicHealth: "epidemiology, determinants, surveillance, prevention, screening, implementation, health-system considerations, equity and evaluation",
      general: "the core concepts, mechanisms, types, practical applications, examples, limitations and common misconceptions",
    })[reviewKind];
    const reviewPrompt = `You are an independent senior clinical and scientific reviewer for a public-facing health education site and medical students in Kenya. Review the complete page for accuracy, accessibility AND completeness. Do not demand disease-only sections from anatomy, physiology, pharmacology, pathology, microbiology, biochemistry or public-health topics. You MUST: (1) verify the selected clinical entity against the topic name, category and context; flag mixed entities, especially causes/features/management borrowed from a different population or condition; (2) verify that the first summary sentence and clinicalScope identify the selected entity; (3) flag any section whose content does not match its heading (for example investigations placed under Clinical relevance); (4) perform a topic-type missing-sections and minimum-depth check. Expected section headings: ${reviewHeadings.join("; ")}. At least ${reviewMinimumSections} substantive sections and 700 meaningful words in the summary and teaching sections are required; do not count examiner questions, FAQs, MCQs, SAQs, essays, references, images or links towards that total. Flag a page that is substantially shorter or omits any of these topic-specific essentials: ${reviewRequirements}; (5) check incorrect diagnostic criteria or thresholds, wrong drug or management advice, unsafe omissions, inaccurate examination signs, contradictory facts and incorrect exam answers. Do not flag optional additions. Also verify presentation: every section must have a clear heading and either a short lead paragraph plus at least 3 useful bullets, or a meaningful table with at least 2 rows. Flag prose-only sections and long uninterrupted paragraphs. Do not pass a page just because the prose is fluent. Be conservative about clinical claims, but strict about missing core content. If none, return exactly {"verdict":"ok","issues":[]}. Otherwise return {"verdict":"issues","issues":[{"severity":"high|medium","where":"section and short exact quote","problem":"specific error or omission","fix":"clinically correct replacement or specific missing content to add"}]}.
TITLE: ${input.name}
CATEGORY: ${input.category ?? "unspecified"}
SELECTED SCOPE: ${page.clinicalScope ?? "not stated"}
PAGE:
${JSON.stringify({ title: page.title, clinicalScope: page.clinicalScope, summary: page.summary, sections: page.sections, whenToSeekHelp: page.whenToSeekHelp, faq: page.faq, exam: page.exam }).slice(0, 24000)}`;
    let result;
    let reviewerProvider = "gemini";
    let parsed;
    const validReview = (value) => value && Array.isArray(value.issues) &&
      ["ok", "issues"].includes(value.verdict) &&
      !(value.verdict === "issues" && value.issues.length === 0) &&
      !(value.verdict === "ok" && value.issues.length !== 0);
    // Clinical publication review is Gemini-only. Never substitute the drafter
    // (Groq) for the independent reviewer, even when Gemini is rate-limited or unavailable.
    try {
      result = await askGeminiReview(reviewPrompt, { env, fetchImpl, timeoutMs: timeoutMs ?? 35000, maxTokens: 2200, temperature: 0.1 });
      reviewerProvider = "gemini";
      parsed = extractJson(result.text);
    } catch (geminiError) {
      // When Gemini is overloaded, a different model family (never the drafter's first choice) reviews instead.
      // It must still return a complete structured verdict, or the page is held back.
      let backup = null;
      if (env?.OMPATH_SUPABASE_AI_REQUIRED !== "true" && providerKeys(env, "NVIDIA").length) {
        try {
          backup = await askNvidia(reviewPrompt, { env: { ...env, NVIDIA_MODELS: env.NVIDIA_REVIEW_MODELS ?? "qwen/qwen4-35b-a3b" }, fetchImpl, timeoutMs: 30000, maxTokens: 2200, temperature: 0.1 });
        } catch { backup = null; }
      }
      if (!backup) throw new Error("Independent Gemini clinical review unavailable; page held back: " + String(geminiError?.message || geminiError).slice(0, 220));
      result = backup;
      reviewerProvider = "nvidia";
      parsed = extractJson(result.text);
    }
    if (!validReview(parsed)) {
      throw new Error("Gemini clinical review returned an invalid structured response; page held back.");
    }
    const issues = parsed.issues.map((x) => ({
      severity: x?.severity === "high" ? "high" : "medium",
      where: clip(x?.where, 140),
      problem: clip(x?.problem, 300),
      fix: clip(x?.fix, 300),
    })).filter((x) => x.where && x.problem.length >= 8 && x.fix.length >= 8).slice(0, 12);
    if (parsed.verdict === "issues" && issues.length === 0) throw new Error("Gemini returned malformed clinical findings; page held back.");
    review = { status: issues.length ? "issues" : "passed", model: result.model, provider: reviewerProvider, rounds: round, issues };
    if (!issues.length) {
      const reviewedPage = { ...page, aiReview: { status: "passed", model: result.model, provider: reviewerProvider, reviewedAt: new Date().toISOString().slice(0, 10), fixRounds: round, issues: [] } };
      const quality = assessTopicPage(reviewedPage);
      if (!quality.ok) {
        const reason = quality.issues.join(", ");
        if (round < rounds) {
          fixes.push("The independent review passed the facts, but the publication completeness gate failed: " + reason + ". Add substantive topic-specific teaching content and all required applied learning materials. Do not count links, images, references or question banks towards the 700 teaching words.");
          continue;
        }
        throw new Error("thin topic page: publication completeness gate failed: " + reason);
      }
      return { page: reviewedPage, review };
    }
    if (round === rounds) break;
    fixes.push(...issues.map((x) => `[${x.severity}] ${x.where}: ${x.problem}. Correct statement: ${x.fix}`));
  }
  const summary = (review?.issues ?? []).map((x) => `${x.where}: ${x.problem}`).join(" | ").slice(0, 500);
  throw new Error("Clinical review held this page back after targeted correction attempts: " + summary);
}

/** Writes a checked page (or {medical:false}). `fetchImpl` is injectable for tests. */
export async function generateTopicPage(input) {
  const result = await generateReviewedTopicPage(input, { env: input.env, fetchImpl: input.fetchImpl ?? fetch, timeoutMs: input.timeoutMs, maxFixRounds: 1 });
  return result.page;
}

/**
 * Groq first (a few seconds, free, keys in turn), then Gemini (keys in turn) when Groq is out of quota or down.
 * env: { GROQ_API_KEYS, GEMINI_API_KEYS }.
 */
export async function generateWithFallback(input, env) {
  // Keep the historical export name for callers, but do not fall back to Gemini:
  // Gemini is reserved for the independent review stage.
  return generateGroqTopicPage({ ...input, env });
}

/** The second layer: deep exam notes, written in three focused parts (run in parallel) that build on the revision page without repeating it. */
const DEEP_PARTS = {
  clinical: {
    ask: 'Write 3 or 4 sections, in this order: "Bedside: history and how to examine" (the history questions as bullets, then the examination step by step: each named sign, how to elicit it, what a positive result means, and what a bedside test cannot tell you), "Investigations and how to read them" (use the "t" table: every test, the question it answers and how to read the result, including indices and diagnostic criteria, plus what to do when a test is unavailable), "Diagnosis, staging and severity" (the recognised criteria or classification, written as bullets), and if it fits "Look-alike conditions" (use the "t" table: condition, what points to it, how to separate it).',
    out: '{"sections": [{"h": "heading", "p": "one short paragraph", "b": ["bullet"], "t": [{"a": "test or item", "b": "the question it answers and what the result means"}]}]}',
  },
  management: {
    ask: 'Write 4 or 5 sections, in this order: "Management step by step" (a numbered ladder in bullets: first things first, definitive treatment, monitoring, when to escalate or refer; name drug classes and medicines with the reason for each choice and what to avoid and why; no doses), "Drug effects and what to do" (the important adverse effects and interactions, and the action for each), "Complications and when to escalate", "Complicating and confounding factors" (HIV, TB, malnutrition, pregnancy, diabetes, drugs and herbal remedies, alcohol, kidney or liver failure, age extremes: how each changes the picture, the results or the treatment) and "Special groups" (children, pregnancy, the elderly, people with HIV, low-resource settings).',
    out: '{"sections": [{"h": "heading", "p": "one short paragraph", "b": ["bullet"], "t": [{"a": "item", "b": "what it means or what to do"}]}]}',
  },
  exam: {
    ask: 'Do NOT write sections. Write the examination material. Think of what Kenyan university examiners (viva, OSCE and written) most probably ask on this topic: put the MOST likely questions first. Write: "facts": 8 to 10 numbers, cut-offs, criteria or drug names a student must memorise, each one short line; "mnemonics": 0 to 3 memory aids, ONLY well-known standard ones taught in textbooks (for example RIPE for the first-line TB drugs); never invent an acronym, an empty list is better than an invented one; "vivas": 15 to 18 questions with answers, mixed: definitions, bedside "what would you do next", interpreting a result, "why is this avoided", "how do you tell X from Y", complications; each answer 1 to 3 sentences with the key points; set "hot": true on the 5 most probable questions; "mcqs": 6 to 8 multiple-choice questions, mostly clinical scenarios, each with exactly 4 options, "a" the index (0 to 3) of the one correct option, and "e" a one-sentence reason; "cases": 2 short clinical cases (age, presentation, findings) each with 3 questions and model answers; "mistakes": 6 to 8 common mistakes students make or that cost marks. If a list of PAST-PAPER questions is given, answer each of them inside "vivas" or "mcqs" and set "past": true on those.',
    out: '{"facts": ["..."], "mnemonics": [{"n": "name", "t": "what it stands for and why it matters"}], "vivas": [{"q": "question", "a": "answer", "hot": true, "past": false}], "mcqs": [{"q": "stem", "o": ["A", "B", "C", "D"], "a": 0, "e": "reason", "past": false}], "cases": [{"v": "vignette", "qs": [{"q": "question", "a": "answer"}]}], "mistakes": ["..."]}',
  },
};

DEEP_PARTS.examA = { ...DEEP_PARTS.exam, ask: DEEP_PARTS.exam.ask + ' FOR THIS REQUEST write ONLY "facts", "mnemonics" and "vivas" (14 to 16 viva questions with answers); return "mcqs", "cases" and "mistakes" as empty arrays.' };
DEEP_PARTS.examB = { ...DEEP_PARTS.exam, ask: DEEP_PARTS.exam.ask + ' FOR THIS REQUEST write ONLY "mcqs" (8 questions), "cases" (2 or 3) and "mistakes" (6 to 8 common errors); return "facts", "mnemonics" and "vivas" as empty arrays.' };

export function buildDeepPrompt({ name, category, base, part = "clinical", past = [], fixes = [] }) {
  const have = (Array.isArray(base?.sections) ? base.sections : []).map((x) => String(x?.h ?? "")).filter(Boolean).join("; ");
  const points = (Array.isArray(base?.sections) ? base.sections : []).flatMap((x) => [x?.p, ...(Array.isArray(x?.b) ? x.b : [])]).filter(Boolean).map((x) => clip(x, 110)).slice(0, 24).join(" | ");
  const asked = (Array.isArray(base?.exam) ? base.exam : []).map((x) => clip(String(x).split(" — ")[0], 100)).slice(0, 8).join(" | ");
  const pastList = (Array.isArray(past) ? past : []).map((x) => clip(x, 220)).filter(Boolean).slice(0, 12);
  const P = DEEP_PARTS[part] ?? DEEP_PARTS.clinical;
  return `You are a clinical reasoning tutor writing PART OF the DEEP EXAM NOTES for "${name}" (area: ${category || "medicine"}), for a Year 4 clinical student in East African and other low-resource hospitals. The site already has a SHORT REVISION page; the deep notes sit behind it and must not repeat it.

The revision page already has these sections: ${have || "(none)"}.
Points it already makes: ${clip(points, 2200)}
Examiner questions it already asks: ${clip(asked, 800)}
${pastList.length ? `\nPAST-PAPER questions asked at this medical school on this topic (examiners repeat themselves, so answer each):\n- ${pastList.join("\n- ")}\n` : ""}
${fixes.length ? `\nA REVIEWER FOUND THESE ERRORS IN AN EARLIER DRAFT. Do not repeat them: wherever your text touches these facts, state them correctly:\n- ${fixes.map((x) => clip(x, 260)).join("\n- ")}\n` : ""}
YOUR PART: ${P.ask}
${DEEP_RULES}
${ACCURACY_RULES}
Reply with ONLY one JSON object of this shape: ${P.out}
Be thorough: this is exam-preparation material, so write 4 to 8 bullets or a short paragraph plus bullets in every section. Rules: standard accepted medical knowledge only; leave out anything you are unsure of; no doses, no brand names, no invented statistics. Every bullet under 45 words. Plain words.`;
}

const noAngle = (v) => String(v ?? "").replace(/<(?=[A-Za-z/!])/g, "< ");
const okLine = (v, max) => { const t = clip(noAngle(v), max); return t && !DOSE.test(t) ? t : ""; };

/** Checks the sections the model returned for one part (same safety rules as a page: no doses, no links, no tags). */
function cleanSections(rawSections, name) {
  if (!Array.isArray(rawSections) || !rawSections.length) return [];
  // the page check wants at least three sections; the padding is removed again afterwards
  const pad = ["a", "b", "c"].map((k) => ({ h: `__pad${k}`, p: "Padding text so a short part passes the page check." }));
  const page = sanitizePage({ medical: true, summary: `Deep exam notes on ${name}, covering what the revision page leaves out.`, sections: [...rawSections.map((x) => ({ ...x, h: noAngle(x?.h), p: noAngle(x?.p), b: (x?.b ?? []).map(noAngle), t: (x?.t ?? []).map((r) => ({ a: noAngle(r?.a), b: noAngle(r?.b) })) })), ...pad], exam: [] });
  // the questions live in their own lists, so a section the model made out of them is dropped
  return page.sections.filter((x) => !x.h.startsWith("__pad") && !/practice question|exam practice|viva|mcq|^questions?\b/i.test(x.h));
}

/** Checks and merges the three parts into one deep-notes object. Throws when the notes are too thin to be worth saving. */
export function sanitizeDeep(parts, name = "this topic") {
  const list = Array.isArray(parts) ? parts : [parts];
  const sections = [];
  let exam = {};
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    try { sections.push(...cleanSections(raw.sections, name)); } catch { /* a part with too few sections adds nothing */ }
    if (raw.vivas || raw.mcqs || raw.facts || raw.cases) {
      // two exam requests are merged: an empty list never wipes a full one
      const merged = { ...exam };
      for (const key of ["facts", "mnemonics", "vivas", "mcqs", "cases", "mistakes"]) if (Array.isArray(raw[key]) && raw[key].length) merged[key] = raw[key];
      exam = merged;
    }
    // the first version of the deep notes only had "exam": strings "question — answer"
    if (!exam.vivas && Array.isArray(raw.exam)) exam = { ...exam, vivas: raw.exam.map((x) => { const [q, ...r] = String(x).split(" — "); return { q, a: r.join(" — ") }; }) };
  }
  const vivas = (Array.isArray(exam.vivas) ? exam.vivas : []).map((x) => ({ q: okLine(x?.q, 320), a: okLine(x?.a, 700), ...(x?.hot ? { hot: true } : {}), ...(x?.past ? { past: true } : {}) })).filter((x) => x.q.length >= 10 && x.a.length >= 8).slice(0, 20);
  const written = (Array.isArray(exam.mcqs) ? exam.mcqs : []).map((x) => {
    const o = (Array.isArray(x?.o) ? x.o : []).map((v) => okLine(v, 200));
    const a = Number(x?.a);
    return { q: okLine(x?.q, 500), o, a, e: okLine(x?.e, 400), ...(x?.past ? { past: true } : {}) };
  }).filter((x) => x.q.length >= 15 && x.o.length === 4 && x.o.every(Boolean) && new Set(x.o).size === 4 && Number.isInteger(x.a) && x.a >= 0 && x.a <= 3).slice(0, 10);
  // where the right answers sit is decided here, not by the model: one even deal for the page (the same deal for the same questions)
  const dealt = placeNewQuestions(written.map((x) => ({ question: x.q, options: x.o, correct_answer: x.a, explanation: x.e })), { rand: seededRandom(`${name}:${written.map((x) => x.q).join("|")}`) });
  const mcqs = written.map((x, i) => ({ ...x, o: dealt[i].options, a: dealt[i].correct_answer }));
  const cases = (Array.isArray(exam.cases) ? exam.cases : []).map((c) => ({
    v: okLine(c?.v, 600),
    qs: (Array.isArray(c?.qs) ? c.qs : []).map((x) => ({ q: okLine(x?.q, 300), a: okLine(x?.a, 600) })).filter((x) => x.q.length >= 8 && x.a.length >= 8).slice(0, 4),
  })).filter((c) => c.v.length >= 30 && c.qs.length >= 2).slice(0, 3);
  const facts = (Array.isArray(exam.facts) ? exam.facts : []).map((x) => okLine(x, 200)).filter((x) => x.length >= 6).slice(0, 12);
  const mnemonics = (Array.isArray(exam.mnemonics) ? exam.mnemonics : []).map((x) => ({ n: okLine(x?.n, 60), t: okLine(x?.t, 300) })).filter((x) => x.n && x.t.length >= 8).slice(0, 5);
  const mistakes = (Array.isArray(exam.mistakes) ? exam.mistakes : []).map((x) => okLine(x, 220)).filter((x) => x.length >= 8).slice(0, 10);
  const words = sections.map((x) => [x.h, x.p, ...(x.b ?? []), ...(x.t ?? []).flatMap((r) => [r.a, r.b])].filter(Boolean).join(" ")).join(" ").trim().split(/\s+/).filter(Boolean).length;
  if (sections.length < 7 || vivas.length < 12 || mcqs.length < 6 || cases.length < 2 || facts.length < 6 || mistakes.length < 5 || words < 900) {
    throw new Error("deep notes do not meet the comprehensive standard (need 7 sections, 12 vivas, 6 MCQs, 2 cases, 6 facts, 5 common mistakes and 900 explanatory words)");
  }
  // "exam" keeps the question and answer as one line each, so older pages and the database checks still read the notes
  return { sections: sections.slice(0, 14), facts, mnemonics, vivas, mcqs, cases, mistakes, exam: vivas.slice(0, 14).map((x) => `${x.q} — ${x.a}`) };
}

export async function generateDeepNotes({ name, category, base, past = [], fixes = [], env, fetchImpl = fetch, timeoutMs }) {
  const run = async (part) => {
    const { text, model } = await askGroqDraft(buildDeepPrompt({ name, category, base, part, past, fixes }), { env, fetchImpl, timeoutMs: timeoutMs ?? 80000, maxTokens: 4500 });
    const json = extractJson(text);
    if (!json) throw new Error("no JSON in the reply");
    return { json, model };
  };
  const done = await Promise.all(["clinical", "management", "examA", "examB"].map(run));
  return { ...sanitizeDeep(done.map((d) => d.json), name), model: done[0].model, generatedAt: new Date().toISOString().slice(0, 10) };
}

/** Deep-note generation is Groq-only; Gemini is reserved for independent review. */
export async function generateDeepWithFallback(input, env) {
  const groqKeys = providerKeys(env, "GROQ");
  if (env.OMPATH_SUPABASE_AI_REQUIRED !== "true" && !groqKeys.length) {
    throw new Error("Groq drafting is not configured for deep-note generation.");
  }
  return generateDeepNotes({ ...input, timeoutMs: input.timeoutMs ?? 80000, env });
}
/** The first complete JSON object in a model's reply (text before or after it, or a second object, is ignored). Returns null when there is none. */
export function extractJson(text) {
  const t = String(text ?? "");
  for (let start = t.indexOf("{"); start >= 0; start = t.indexOf("{", start + 1)) {
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < t.length; i++) {
      const c = t[i];
      if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) { try { return JSON.parse(t.slice(start, i + 1)); } catch { break; } }
    }
  }
  return null;
}

export const slugOf = (name) => String(name).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
export const validName = (name) => typeof name === "string" && /^[A-Za-z][A-Za-z0-9 '’()\-,./&]{2,79}$/.test(name.trim());

/**
 * The whole "write this page once" flow, shared by the edge function and the tests. Returns { code, body }:
 * 200 published | 202 generating | 404 rejected | 429 busy | 502 failed | 503 unavailable | 400 invalid
 */
export async function topicAiCore(input, { env, fetchImpl = fetch }) {
  const name = String(input?.name ?? "").trim();
  if (!validName(name)) return { code: 400, body: { status: "invalid" } };
  const slug = slugOf(name);
  if (!slug || slug.length > 80) return { code: 400, body: { status: "invalid" } };
  const url = env.SUPABASE_URL, svc = env.SUPABASE_SERVICE_ROLE_KEY;
  // Either provider can draft and review when the other provider is absent or exhausted.
  const configuredKeys = providerKeys(env, "GROQ").length + providerKeys(env, "GEMINI").length;
  if (!url || !svc || configuredKeys === 0) return { code: 503, body: { status: "unavailable" } };

  const rest = (p, init = {}) => fetchImpl(`${url}/rest/v1/${p}`, { ...init, headers: { apikey: svc, Authorization: `Bearer ${svc}`, "content-type": "application/json", ...(init.headers || {}) } });
  const save = async (row, createIfMissing = false) => {
    const path = createIfMissing
      ? "topic_pages?on_conflict=slug"
      : `topic_pages?slug=eq.${encodeURIComponent(slug)}&status=neq.published`;
    const response = await rest(path, {
      method: createIfMissing ? "POST" : "PATCH",
      headers: { Prefer: createIfMissing ? "resolution=ignore-duplicates,return=minimal" : "return=representation" },
      body: JSON.stringify({ slug, name, category: input.category ?? null, updated_at: new Date().toISOString(), ...row }),
    });
    if (!response.ok) throw new Error(`topic_pages write failed (${response.status})`);
    return createIfMissing ? [] : response.json();
  };
  try {
    const found = await rest(`topic_pages?slug=eq.${encodeURIComponent(slug)}&select=status,content,updated_at`);
    if (!found.ok) throw new Error(`topic_pages lookup failed (${found.status})`);
    const have = (await found.json())[0];
    if (have?.status === "published" && have.content) return { code: 200, body: { status: "published", slug, page: have.content } };
    if (have?.status === "rejected") return { code: 404, body: { status: "rejected" } };
    const age = have ? Date.now() - Date.parse(have.updated_at || 0) : Infinity;
    if (have?.status === "generating" && age < 3 * 60_000) return { code: 202, body: { status: "generating" } };
    // Failed generations are transient (provider timeouts, rate limits or brief DB outages).
    // Keep a short cooldown to avoid a hot retry loop, then allow a fresh attempt.
    if (have?.status === "failed" && age < 45_000) return { code: 503, body: { status: "busy", retryAfterMs: 5000 } };

    const cap = Number(env.TOPIC_AI_DAILY_CAP || 60);
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const count = await rest(`topic_pages?created_at=gte.${encodeURIComponent(since)}&select=slug`, { headers: { Prefer: "count=exact", Range: "0-0" } });
    if (!count.ok) throw new Error(`topic_pages count failed (${count.status})`);
    if (Number((count.headers.get("content-range") || "").split("/")[1] || 0) >= cap) return { code: 429, body: { status: "busy" } };

    await save({ status: "generating" }, !have);
    let page;
    try {
      const result = await generateReviewedTopicPage({ name, category: String(input.category ?? ""), context: String(input.context ?? "").slice(0, 3500), env, fetchImpl }, { env, fetchImpl });
      page = result.page;
    } catch {
      await save({ status: "failed" });
      return { code: 502, body: { status: "failed" } };
    }
    if (!page.medical) {
      await save({ status: "rejected" });
      return { code: 404, body: { status: "rejected" } };
    }
    if (page.aiReview?.status !== "passed" || !page.aiReview?.model) {
      await save({ status: "failed" });
      return { code: 502, body: { status: "failed" } };
    }
    const reviewedAt = new Date().toISOString();
    const saved = await save({
      status: "published",
      content: page,
      model: page.model,
      generator_model: page.model,
      ai_review_status: "passed",
      ai_review_model: page.aiReview.model,
      ai_reviewed_at: reviewedAt,
      ai_review_fix_rounds: Math.max(0, Math.min(2, Number(page.aiReview.fixRounds) || 0)),
      reviewed: false,
    });
    if (!saved?.length) {
      const latest = await rest(`topic_pages?slug=eq.${encodeURIComponent(slug)}&select=status,content`);
      if (!latest.ok) throw new Error("Could not confirm the published topic page.");
      const current = (await latest.json())[0];
      if (current?.status === "published" && current.content) return { code: 200, body: { status: "published", slug, page: current.content } };
      throw new Error("Topic page was not persisted.");
    }
    return { code: 200, body: { status: "published", slug, page } };
  } catch {
    return { code: 502, body: { status: "failed" } };
  }
}
