// Reads what a note really holds: its own title, multiple-choice questions, written questions, stray symbols. Used by the admin clean-up tools.
import { balanceBank } from "../../supabase/functions/_shared/mcqPositions.js";

const CATEGORY_KEYWORDS = {
  "Year 1: Carbohydrate Metabolism and Bioenergetics": ["carbohydrate", "glycolysis", "krebs", "bioenergetics", "atp", "electron transport"],
  "Year 1: Lipid Metabolism": ["lipid metabolism", "fatty acid", "beta oxidation", "cholesterol synthesis", "lipoprotein"],
  "Year 1: Nitrogen Metabolism": ["nitrogen metabolism", "urea cycle", "amino acid catabolism", "ammonia"],
  "Year 1: Respiratory Physiology": ["respiratory physiology", "lung volume", "gas exchange", "ventilation", "spirometry"],
  "Year 1: Neurophysiology I": ["neurophysiology", "synapse", "action potential", "neurotransmitter", "reflex arc"],
  "Year 1: Gross Anatomy Head and Neck": ["head and neck", "cranial nerve", "pharynx", "larynx", "orbit", "nasal cavity", "skull", "face anatomy"],
  "Year 1: Histology Head and Neck": ["histology head", "salivary gland histology", "thyroid histology"],
  "Year 1: Anatomy": ["anatomy", "limb", "dissection", "upper limb", "lower limb", "thorax", "abdomen", "musculoskeletal", "osteology", "brachial plexus"],
  "Year 1: Embryology": ["embryology", "embryo", "fetal", "teratogen", "organogenesis", "gastrulation"],
  "Year 1: Cardiovascular Physiology": ["cardiac output", "heart rate", "blood pressure physiology", "ecg physiology", "cardiovascular physiology"],
  "Year 1: Behavioural Sciences and Ethics": ["behavioural science", "ethics", "doctor-patient", "consent", "confidentiality"],
  "Year 2: Neurochemistry": ["neurochemistry", "neurotransmitter metabolism", "dopamine synthesis", "serotonin pathway"],
  "Year 2: Biochemistry of Microorganisms": ["biochemistry of microorganism", "bacterial metabolism", "microbial biochemistry"],
  "Year 2: Gross Anatomy of Pelvis and Perineum": ["pelvis", "perineum", "pelvic floor", "urogenital triangle"],
  "Year 2: Physiology": ["physiology", "renal physiology", "endocrine physiology"],
  "Year 2: Complement and Immunoglobulin": ["complement", "immunoglobulin", "antibod", "immune complex", "opsonization"],
  "Year 2: Neurophysiology II": ["neurophysiology ii", "special senses", "motor system", "autonomic"],
  "Year 2: Parasitology": ["parasitology", "parasite", "helminth", "protozoa", "malaria", "plasmodium", "schistosom"],
  "Year 2: Microbiology": ["microbiology", "bacteriology", "bacteria", "gram-positive", "gram-negative", "staphylococ", "streptococ", "antibiotic"],
  "Year 2: Epidemiology and Statistics": ["epidemiology", "statistics", "prevalence", "incidence", "study design", "odds ratio"],
  "Year 3: Basic Pharmacology III": ["pharmacology", "pharmacokinetic", "pharmacodynamic", "drug", "receptor", "agonist", "antagonist", "basic pharmacology"],
  "Year 3: Blood Transfusion": ["blood transfusion", "blood group", "cross-match", "transfusion reaction"],
  "Year 3: Medical Virology": ["virology", "virus", "hiv", "hepatitis virus", "herpes virus", "viral replication"],
  "Year 3: Medical Mycology": ["mycology", "fungal", "candida", "aspergill", "dermatophyte"],
  "Year 3: Introduction to Clinical Techniques": ["clinical technique", "physical examination", "history taking", "clinical skill"],
  "Year 3: Neuropathology": ["neuropathology", "brain tumour", "meningitis pathology", "cns pathology", "demyelinat"],
  "Year 3: Bone and Soft Tissue Pathology": ["bone pathology", "soft tissue pathology", "osteosarcoma", "fracture pathology"],
  "Year 3: Breast Pathology": ["breast pathology", "breast cancer", "fibroadenoma", "breast mass"],
  "Year 3: Male Reproductive and Urinary System Pathology": ["prostate", "testicular", "renal pathology", "bladder pathology", "urinary system pathology"],
  "Year 3: Hematopathology": ["hematopathology", "lymphoma", "leukemia", "anemia", "hemoglobin", "coagulation", "platelet"],
  "Year 3: General Pathology": ["general pathology", "inflammation", "neoplasia", "cell injury", "wound healing", "thrombosis", "pathology", "necrosis", "apoptosis", "edema pathology", "embolism", "infarction", "granuloma", "female reproductive pathology", "respiratory pathology", "cardiovascular pathology", "gastrointestinal pathology", "liver pathology", "endocrine pathology", "skin pathology"],
  "Year 3: Junior Clerkship/Practicals in General Pathology I": ["junior clerkship pathology", "practicals in pathology"],
  "Year 4: Obstetrics and Gynaecology": ["obstetric", "gynaecolog", "pregnancy", "labour", "cesarean", "antenatal"],
  "Year 4: General Surgery": ["general surgery", "surgical", "appendicitis", "hernia", "cholecystectomy", "wound management"],
  "Year 4: Mental Health/Psychiatry": ["psychiatry", "mental health", "depression", "schizophrenia", "anxiety disorder", "psychosis"],
  "Year 4: Internal Medicine": ["internal medicine", "diabetes", "hypertension", "heart failure", "pneumonia", "chronic kidney"],
  "Year 4: Pediatrics and Child Health": ["pediatric", "child health", "neonatal", "immunization", "growth", "malnutrition"],
  "Year 4: Clinical Pharmacology II": ["clinical pharmacology", "drug interaction", "adverse drug", "prescribing"],
  "Year 5: Dermatology": ["dermatology", "skin", "rash", "eczema", "psoriasis"],
  "Year 5: Dental Health": ["dental", "oral health", "tooth", "caries"],
  "Year 5: Orthopedics and Trauma": ["orthopedic", "fracture", "dislocation", "trauma", "bone"],
  "Year 5: Ophthalmology": ["ophthalmology", "eye", "glaucoma", "cataract", "retina"],
  "Year 5: ENT": ["ent", "ear", "nose", "throat", "tonsil", "sinusitis", "otitis"],
  "Year 5: Public Health": ["public health", "vaccination", "disease prevention", "health promotion"]
};
export function normalizeTitle(title) {
  const trimmed = (title || "").replace(/\s+/g, " ").trim();
  const withoutNoise = trimmed.replace(/^\d{4}\s+(end\s+year|mid\s+year|supplementary)\s+/i, "").replace(/^yr\s*\d+\s+/i, "").replace(/\s*\|\s*complete\s*set$/i, "").trim();
  const likelyAllCaps = withoutNoise.length > 10 && withoutNoise === withoutNoise.toUpperCase();
  if (!likelyAllCaps) return withoutNoise || trimmed || "Untitled Study Note";
  return (withoutNoise || trimmed).toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\bMcq\b/g, "MCQ").replace(/\bMcu\b/g, "MCU").replace(/\bCvs\b/g, "CVS");
}
export function inferTitleFromContent(content) {
  const firstLine = (content || "").split("\n").map((l) => l.trim()).find((l) => l.length > 0);
  const cleaned = (firstLine || "Untitled Study Note").replace(/^#+\s*/, "").replace(/^[\-*\d.)\s]+/, "").replace(/\*\*/g, "").slice(0, 90).trim();
  return normalizeTitle(cleaned || "Untitled Study Note");
}
export function detectBestCategory(title, content) {
  const text = `${title} ${content.slice(0, 3e3)}`.toLowerCase();
  let bestMatch = null;
  let bestScore = 0;
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    let score = 0;
    for (const kw of keywords) {
      if (text.includes(kw.toLowerCase())) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      bestMatch = category;
    }
  }
  return bestScore >= 2 ? bestMatch : null;
}
export function looksLikeEssayContent(content) {
  const text = content || "";
  const longEssaySignals = (text.match(/\blong\s+essay\s+question\b/gi) || []).length;
  const shortAnswerSignals = (text.match(/\bshort\s+answer\s+questions?\b/gi) || []).length;
  const marksSignals = (text.match(/\(\s*\d+\s*marks?\s*\)/gi) || []).length;
  const subQuestionSignals = (text.match(/^\s*[a-e][\).]\s+.+$/gim) || []).length;
  const essayDirectiveSignals = (text.match(/\b(?:discuss|outline|describe|explain|classify|differentiate|calculate)\b/gi) || []).length;
  const explicitEssayKeywords = /\b(?:essay|saq|laq|short\s+answer|long\s+answer)\b/i.test(text);
  return explicitEssayKeywords || longEssaySignals >= 1 || shortAnswerSignals >= 1 || marksSignals >= 5 && subQuestionSignals >= 5 && essayDirectiveSignals >= 4;
}
export function isMcqContent(content) {
  const text = content || "";
  const lines = text.split("\n");
  const questionHeadings = (text.match(/^\s*(?:#+\s*)?(?:\*\*)?question\s*\d+/gim) || []).length;
  const answerLines = (text.match(/^\s*\*{0,2}answer\s*[:\-]\s*[A-E](?:[\).]|\b)/gim) || []).length;
  const optionLines = lines.filter((line) => {
    const trimmed = line.trim();
    return /^[A-Ea-e][\).]\s+/.test(trimmed) && trimmed.length <= 140 && !/\bmarks?\b/i.test(trimmed);
  }).length;
  const inlineOptionRuns = (text.match(/\b[a-e][\).]\s+[^\n]{2,120}(?=\s+[b-e][\).]\s+)/gi) || []).length;
  const hasMcqKeywords = /\bmcq|multiple choice|choose the (?:best|correct) answer\b/i.test(text);
  return questionHeadings >= 3 && (optionLines >= 12 || answerLines >= 3) || questionHeadings >= 5 && optionLines >= 8 || answerLines >= 5 && optionLines >= 10 || hasMcqKeywords && optionLines >= 6 || inlineOptionRuns >= 2;
}
function isLikelyValidMcqItem(item) {
  if (!item.question || item.question.trim().length < 8 || item.question.trim().length > 320) return false;
  if (!(item.correct_answer >= 0)) return false;
  if (!Array.isArray(item.options) || item.options.length < 4 || item.options.length > 6) return false;
  const optionLengths = item.options.map((opt) => opt.trim().length);
  const avgOptionLength = optionLengths.reduce((acc, len) => acc + len, 0) / optionLengths.length;
  const maxOptionLength = Math.max(...optionLengths);
  const essayishText = `${item.question} ${item.options.join(" ")}`;
  if (maxOptionLength > 180 || avgOptionLength > 90) return false;
  if (/\b(?:long\s+essay|short\s+answer|\(\s*\d+\s*marks?\s*\)|discuss|describe|outline|explain)\b/i.test(essayishText)) return false;
  return true;
}
export function extractMcqs(content) {
  const found = extractMcqsFromContentRaw(content);
  return balanceBank(found, { seed: String(found[0]?.question || "") }).questions;
}
function extractMcqsFromContentRaw(content) {
  const questions = [];
  const seenQuestions = /* @__PURE__ */ new Set();
  const normalizedContent = (content || "").replace(/\r/g, "");
  const pushQuestion = (item) => {
    if (!item || !isLikelyValidMcqItem(item)) return;
    const key = item.question.toLowerCase().replace(/\s+/g, " ").trim();
    if (!key || seenQuestions.has(key)) return;
    seenQuestions.add(key);
    questions.push(item);
  };
  const parseInlineMcqBlock = (rawBlock) => {
    const compact = rawBlock.replace(/\*\*/g, " ").replace(/\r?\n+/g, " ").replace(/\s+/g, " ").trim();
    if (compact.length < 20) return null;
    const normalized = compact.replace(/^[-*]\s*/, "").replace(/^question\s*\d+\s*[:\-.]?\s*/i, "").replace(/^\d+\.\s*/, "");
    const firstOptionIndex = normalized.search(/\b[A-Ea-e][\).]\s+/);
    if (firstOptionIndex < 0) return null;
    const questionText = normalized.slice(0, firstOptionIndex).replace(/[:\-]\s*$/, "").trim();
    if (questionText.length < 8) return null;
    const optionsPart = normalized.slice(firstOptionIndex);
    const optionRegex = /([A-Ea-e])[\).]\s*([\s\S]*?)(?=(?:\s*[A-Ea-e][\).]\s)|(?:\s*Answer\s*[:\-])|(?:\s*Explanation\s*[:\-])|$)/g;
    const optionEntries = [];
    let match;
    while ((match = optionRegex.exec(optionsPart)) !== null) {
      optionEntries.push([match[1].toUpperCase(), match[2].trim()]);
    }
    if (optionEntries.length < 4) return null;
    const answerLetter = optionsPart.match(/answer\s*[:\-]\s*([A-Ea-e])/i)?.[1]?.toUpperCase() || null;
    const correctAnswer = answerLetter ? optionEntries.findIndex(([key]) => key === answerLetter) : -1;
    const explanation = optionsPart.match(/explanation\s*[:\-]\s*(.+)$/i)?.[1]?.trim();
    return {
      question: questionText,
      options: optionEntries.map(([, value]) => value),
      correct_answer: correctAnswer,
      explanation: explanation || void 0
    };
  };
  const headingBlocks = normalizedContent.split(/(?=^\s*(?:#+\s*)?(?:\*\*)?question\s*\d+\b)/gim).filter((b) => /question\s*\d+/i.test(b));
  const qBlocks = headingBlocks.length > 0 ? headingBlocks : normalizedContent.split(/(?=^\s*\d+\.\s+)/gm).filter((b) => /^\s*\d+\.\s+/.test(b));
  for (const block of qBlocks) {
    if (block.trim().length < 20) continue;
    const lines = block.split("\n");
    const questionParts = [];
    const optionMap = {};
    const explanationParts = [];
    let currentOption = null;
    let answerLetter = null;
    let inExplanation = false;
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (/^(?:#+\s*)?(?:\*\*)?question\s*\d+/i.test(line)) continue;
      const answerMatch = line.match(/^\*{0,2}answer\s*[:\-]\s*([A-Ea-e])/i);
      if (answerMatch) {
        answerLetter = answerMatch[1].toUpperCase();
        currentOption = null;
        inExplanation = false;
        continue;
      }
      if (/^\*{0,2}explanation\s*[:\-]/i.test(line)) {
        inExplanation = true;
        currentOption = null;
        explanationParts.push(line.replace(/^\*{0,2}explanation\s*[:\-]\s*/i, ""));
        continue;
      }
      const optionMatch = line.match(/^([A-Ea-e])[\).]\s*(.+)$/);
      if (optionMatch) {
        currentOption = optionMatch[1].toUpperCase();
        optionMap[currentOption] = optionMatch[2].trim();
        inExplanation = false;
        continue;
      }
      if (inExplanation) {
        explanationParts.push(line);
        continue;
      }
      if (currentOption) {
        optionMap[currentOption] = `${optionMap[currentOption]} ${line}`.trim();
        continue;
      }
      questionParts.push(line.replace(/^\d+\.\s*/, ""));
    }
    const optionEntries = Object.entries(optionMap).sort(([a], [b]) => a.localeCompare(b));
    if (optionEntries.length < 4) {
      pushQuestion(parseInlineMcqBlock(block));
      continue;
    }
    const questionText = questionParts.join(" ").replace(/\s+/g, " ").trim();
    if (questionText.length < 8) {
      pushQuestion(parseInlineMcqBlock(block));
      continue;
    }
    const options = optionEntries.map(([, value]) => value);
    let correctAnswer = -1;
    if (answerLetter) {
      const index = optionEntries.findIndex(([key]) => key === answerLetter);
      if (index >= 0) correctAnswer = index;
    }
    const explanation = explanationParts.join(" ").replace(/\s+/g, " ").trim() || void 0;
    pushQuestion({ question: questionText, options, correct_answer: correctAnswer, explanation });
  }
  if (questions.length < 5) {
    const inlineCandidates = normalizedContent.split("\n").filter((line) => /\b[A-Ea-e][\).]\s/.test(line) && /answer\s*[:\-]\s*[A-Ea-e]/i.test(line));
    for (const line of inlineCandidates) {
      pushQuestion(parseInlineMcqBlock(line));
    }
  }
  return questions;
}
export function extractEssays(content) {
  const blocks = content.replace(/\r/g, "").split(/(?=^\s*(?:question\s*)?\d+[.)\-:])/gim).map((b) => b.trim()).filter((b) => b.length > 20);
  const saqs = [];
  const laqs = [];
  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    const q = lines[0].replace(/^question\s*/i, "").replace(/^\d+[.)\-:]\s*/, "").trim();
    const answer = lines.slice(1).join(" ").trim();
    const marksMatch = block.match(/(\d+)\s*marks?/i);
    const marks = marksMatch ? Number(marksMatch[1]) : 5;
    const longSignal = /(long answer|essay|discuss|describe in detail|explain in detail)/i.test(block);
    if (longSignal || marks >= 12) {
      laqs.push({ question: q, answer: answer || "Model answer pending", marks: marks || 20 });
    } else {
      saqs.push({ question: q, answer: answer || "Model answer pending", marks: marks || 5 });
    }
  }
  return { saqs: saqs.slice(0, 20), laqs: laqs.slice(0, 10) };
}
export function cleanContent(content) {
  let cleaned = content || "";
  cleaned = cleaned.replace(/!\[[^\]]*\]\(data:image\/[^)]+\)\s*/gi, "");
  cleaned = cleaned.replace(/[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]|[\u{1F600}-\u{1F64F}]|[\u{1F680}-\u{1F6FF}]|[\u{1F1E0}-\u{1F1FF}]|[\u{2702}-\u{27B0}]|[\u{FE00}-\u{FE0F}]|[\u{1F900}-\u{1F9FF}]|[\u{200D}]|[\u{20E3}]|[\u{FE0F}]/gu, "");
  cleaned = cleaned.replace(/\b(?:as an ai|ai-generated|chatgpt|how can i help|how do you want us to help you)\b[^\n.]*[\n.]?/gi, "");
  cleaned = cleaned.replace(/([A-E]\))\s*([^\n]{3,}?)(?=\s*[B-E]\))/g, "$1 $2\n");
  cleaned = cleaned.replace(/\n{4,}/g, "\n\n\n");
  cleaned = cleaned.replace(/[ \t]+$/gm, "");
  return cleaned.trim();
}
