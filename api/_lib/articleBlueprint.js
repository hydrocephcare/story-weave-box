import { planSections, sectionBrief } from "../../supabase/functions/_shared/topicPlan.js";
import { LAYOUT_RULES } from "../../src/lib/noteClean.js";
const DISEASE_TERMS = /\b(disease|disorder|syndrome|cancer|carcinoma|malignancy|infection|failure|ulcer|pneumonia|hepatitis|nephritis|stroke|diabetes|asthma|tuberculosis|pre-?eclampsia|eclampsia|sepsis|shock|PUD|COPD|CKD|AKI|CHF|ACS|MI|TB|HIV)\b/i;
const FOCUSED_TERMS = /\b(score|scale|sign|symptom|tenderness|rigidity|guarding|reflex|test|criteria|grading|staging|index|formula|range|maneuver|manoeuvre|single procedure|single investigation|interpretation|comparison)\b/i;

const AREAS = {
  clinical: [
    "definition and classification",
    "epidemiology, aetiology and risk factors",
    "relevant normal physiology and pathophysiology",
    "clinical features, history and examination",
    "differential diagnosis and diagnostic criteria",
    "investigations with interpretation",
    "management with rationale and relevant pharmacology",
    "complications, prognosis, follow-up and prevention"
  ],
  anatomy: [
    "orientation, location and anatomical boundaries",
    "relations, attachments and important landmarks",
    "arterial supply, venous drainage, lymphatic drainage and innervation",
    "embryological development and histology where relevant",
    "function and applied clinical anatomy",
    "common anatomical variations and exam-relevant correlations"
  ],
  physiology: [
    "normal function and purpose",
    "underlying mechanisms and sequential steps",
    "regulation, feedback loops and controlling factors",
    "normal values or measurements where relevant",
    "physiological responses to change",
    "clinical applications and pathophysiological correlations"
  ],
  pharmacology: [
    "drug class and representative agents",
    "mechanism of action and pharmacodynamics",
    "pharmacokinetics and routes of administration",
    "indications and therapeutic rationale",
    "contraindications, adverse effects and interactions",
    "dose principles, monitoring and special populations"
  ],
  pathology: [
    "definition and classification",
    "aetiology and pathogenesis",
    "gross and microscopic morphology",
    "molecular or cellular mechanisms where relevant",
    "clinical manifestations and diagnostic pathology",
    "complications, prognosis and clinicopathological correlations"
  ],
  microbiology: [
    "organism classification, morphology and characteristics",
    "reservoirs, transmission and epidemiology",
    "virulence factors and pathogenesis",
    "clinical syndromes and host response",
    "laboratory diagnosis and specimen interpretation",
    "treatment, antimicrobial resistance and prevention"
  ],
  biochemistry: [
    "biological role and pathway overview",
    "substrates, products, enzymes and cofactors",
    "rate-limiting steps and regulation",
    "normal physiology and integration with other pathways",
    "relevant laboratory tests and interpretation",
    "metabolic disorders and clinical correlations"
  ],
  surgery: [
    "relevant surgical anatomy and pathology",
    "indications, contraindications and treatment alternatives",
    "preoperative assessment, optimisation and consent",
    "operative principles and key procedural steps",
    "postoperative care and monitoring",
    "complications, their management and follow-up"
  ],
  obstetrics: [
    "maternal physiology and relevant gestational context",
    "maternal and fetal risk factors and consequences",
    "history, examination and maternal/fetal assessment",
    "investigations and diagnostic criteria",
    "management by gestational age or trimester where relevant",
    "timing and mode of delivery where applicable",
    "maternal, fetal and neonatal complications and follow-up"
  ],
  paediatrics: [
    "age-specific and developmental physiology",
    "neonatal, infant or childhood presentation as applicable",
    "growth, nutrition and developmental considerations",
    "age-appropriate assessment, red flags and differential diagnosis",
    "investigations and interpretation",
    "management, weight-based dosing where applicable and safeguarding",
    "complications, prevention, immunisation and follow-up where relevant"
  ],
  psychiatry: [
    "definition, classification and diagnostic criteria",
    "epidemiology and biopsychosocial aetiology",
    "clinical presentation and mental state examination",
    "differential diagnosis and medical mimics",
    "risk assessment, capacity and safeguarding",
    "psychological, social and pharmacological management",
    "prognosis, relapse prevention and follow-up"
  ],
  publicHealth: [
    "definition, burden and distribution of the problem",
    "determinants and risk factors at individual and population levels",
    "surveillance, screening and measurement",
    "primary, secondary and tertiary prevention",
    "intervention design and implementation",
    "health systems, equity and relevant policy",
    "monitoring, evaluation and limitations"
  ],
  investigation: [
    "purpose, clinical question and underlying principle",
    "indications, contraindications and patient preparation",
    "specimen, equipment or procedure requirements",
    "reference ranges and factors affecting results",
    "interpretation of normal, abnormal and pattern-based results",
    "diagnostic performance, limitations and common pitfalls",
    "clinical decision-making and follow-up"
  ]
};

function detectDomain(title, category) {
  const t = String(title || "").toLowerCase();
  const c = String(category || "").toLowerCase();
  const all = t + " " + c;
  if (/\b(anatomy|histology|embryology|gross structure|anatomical)\b/.test(all)) return "anatomy";
  if (/\b(pharmacology|pharmacokinetics|pharmacodynamics|drug|medication|antibiotic|anticoagulant|analgesic)\b/.test(all)) return "pharmacology";
  if (/\b(microbiology|bacteri|virus|viral|fung|parasite|protozo|organism)\b/.test(all)) return "microbiology";
  if (/\b(biochemistry|metabolism|metabolic|enzyme|enzymatic|biochemical|lipid pathway)\b/.test(all)) return "biochemistry";
  if (/\b(physiology|physiological|homeostasis|feedback mechanism)\b/.test(all)) return "physiology";
  if (/\b(pathology|histopathology|morphology|neoplasm|tumou?r pathology)\b/.test(all)) return "pathology";
  if (/\b(obstetric|gynaec|gynecol|pregnan|antenatal|intrapartum|postpartum|labour|labor|preeclampsia|pre-eclampsia)\b/.test(all)) return "obstetrics";
  if (/\b(paediatric|pediatric|paediatrics|pediatrics|neonat|newborn|infant|child health)\b/.test(all)) return "paediatrics";
  if (/\b(psychiatr|psychosis|schizophren|depression|bipolar|mental health)\b/.test(all)) return "psychiatry";
  if (/\b(public health|epidemiolog|health promotion|screening programme|population health)\b/.test(all)) return "publicHealth";
  if (/\b(surgery|surgical|operative|operation|procedure|postoperative|preoperative)\b/.test(all)) return "surgery";
  if (/\b(investigation|laboratory test|diagnostic test|liver function tests|renal function tests|blood gas|ecg|electrocardiogram|spirometry|assay)\b/.test(all)) return "investigation";
  return "clinical";
}

export function getArticleBlueprint(title, category = "") {
  const titleText = String(title || "").trim();
  const categoryText = String(category || "").trim();
  const domain = detectDomain(titleText, categoryText);
  const categoryDomain = detectDomain("", categoryText);
  const disease = DISEASE_TERMS.test(titleText + " " + categoryText);
  const focused = !disease && FOCUSED_TERMS.test(titleText);
  const scope = disease ? "comprehensive" : focused ? "focused" : "standard";
  const minimum = scope === "comprehensive"
    ? { words: 1200, sections: 10, questions: 8, questionRange: "8–10" }
    : scope === "focused"
      ? { words: 350, sections: 4, questions: 4, questionRange: "4–6" }
      : { words: 550, sections: 6, questions: 6, questionRange: "6–8" };
  const domains = [domain];
  if (categoryDomain !== "clinical" && categoryDomain !== domain) domains.push(categoryDomain);
  if (disease && !domains.includes("clinical")) domains.push("clinical");
  const requiredAreas = [];
  for (const key of domains) {
    for (const area of AREAS[key] || AREAS.clinical) if (!requiredAreas.includes(area)) requiredAreas.push(area);
  }
  // the same key areas a topic page on this subject has, chosen from what it is (life cycle for a parasite, staging for a cancer…)
  const plan = focused ? null : planSections(disease || domain === "clinical" ? "disease" : domain, titleText, categoryText);
  const labels = domains.map((key) => key === "publicHealth" ? "public health" : key === "obstetrics" ? "obstetrics and gynaecology" : key === "paediatrics" ? "paediatrics and neonatology" : key === "investigation" ? "clinical investigation" : key);
  return {
    domain: labels.join(" + "),
    scope,
    minimumWords: minimum.words,
    minimumSections: minimum.sections,
    minimumQuestions: minimum.questions,
    questionRange: minimum.questionRange,
    requiredAreas,
    plan
  };
}

export function formatArticleBlueprint(blueprint, { layout = false } = {}) {
  return [
    ...(layout ? [LAYOUT_RULES] : []),
    "Primary subject: " + blueprint.domain + ". Scope: " + blueprint.scope + ".",
    "Minimum quality gate: " + blueprint.minimumWords + " meaningful words, " + blueprint.minimumSections + " substantive numbered sections and " + blueprint.minimumQuestions + " answered exam questions.",
    "Cover the relevant areas: " + blueprint.requiredAreas.join("; ") + ".",
    ...(blueprint.plan ? ["Key sections for this topic, in this order (leave one out only when it truly does not apply): " + blueprint.plan.map((h, i) => (i + 1) + ". " + h).join("; ") + ". " + sectionBrief(blueprint.plan)] : []),
    "Combine overlapping areas naturally. Omit genuinely irrelevant areas rather than adding empty headings or padding."
  ].join("\n");
}
