// Which sections a topic must have. There is no fixed template: the plan is put together from what the topic is.
// An infection gets its organism, spread and life cycle; a cancer gets grading and staging; a disease treated with
// medicines gets the pharmacology of those medicines; a procedure gets its indications and steps.
// Topic pages and blog articles both use this file, so the two always cover the same ground.

const has = (re, text) => re.test(text);
const PARASITE = /malaria|plasmodi|schistosom|leishman|trypanosom|toxoplasm|amoeb|ameb|giardia|filaria|onchocerc|hookworm|ascari|taenia|echinococc|hydatid|strongyl|trichur|enterobi|helminth|worm\b|parasit|cryptosporid|trichomon|babesi|loa ?loa|dracuncul|fluke|cysticerc/;
const VIRUS = /\bhiv\b|\baids\b|virus|viral|hepatitis [a-e]\b|herpes|influenza|covid|measles|mumps|rubella|varicella|chickenpox|zoster|dengue|ebola|yellow fever|rabies|poliomyelitis|\bhpv\b|\bcmv\b|\bebv\b|retrovir/;
const BACTERIA = /tubercul|\btb\b|lepros|cholera|typhoid|salmonell|shigell|brucell|syphilis|gonorr|chlamyd|tetanus|diphther|pertuss|anthrax|plague|leptospir|meningococc|staphylo|strepto|bacteri|clostrid|mycobacter|mycoplasma|rickett|botulism|trachoma/;
const FUNGUS = /candid|cryptococc|aspergill|histoplasm|pneumocystis|mycosis|mycoses|tinea|fungal|fungus|mycetoma/;
const INFECTION = /infection|infective|sepsis|septic|pneumonia|meningitis|encephalitis|osteomyelitis|cellulitis|abscess|gastroenteritis|pyelonephritis|endocarditis|sexually transmitted|\bsti\b/;
const CANCER = /cancer|carcinoma|sarcoma|lymphoma|leuk[a]?emia|melanoma|myeloma|blastoma|glioma|malignan|neoplas|tumou?r|metasta/;
const BENIGN = /lipoma\b|fibroid|leiomyoma\b|(?<!carcin|cyst)adenoma\b|papilloma\b|ha?emangioma|osteochondroma|chondroma\b|fibroadenoma|neurofibroma|schwannoma|meningioma|\bcysts?\b|\bnaev|\bnev(?:us|i)\b|\bpolyps?\b|osteoma\b|dermoid|benign (?:tumou?r|neoplas)/;
const BLOOD_CANCER = /leuk[a]?emia|lymphoma|myeloma|myelodysplas|myeloproliferat|polycyth/;
const SARCOMA = /sarcoma/;
const TRAUMA = /fracture|dislocat|trauma|injur|\bburns?\b|laceration|sprain|rupture of|wound|ha?ematoma|concussion/;
const POISON = /poison|overdose|toxicity|intoxication|envenom|snake ?bite|\bbites?\b|\bstings?\b/;
const ENDOCRINE = /diabet|thyroid|cushing|addison|acromegal|hyperaldosteron|ph(?:a)?eochromocytoma|pituitar|prolactin|hypogonad|hypoglyc|ketoacidosis|goit|graves|insipidus|metabolic syndrome|obesity|porphyria|gout|rickets|osteomalacia|osteoporosis/;
const AUTOIMMUNE = /lupus|rheumatoid|sjogren|sjögren|scleroderma|systemic sclerosis|vasculitis|myasthenia|autoimmune|multiple sclerosis|coeliac|celiac|psoria|pemphig|spondyl|dermatomyositis|polymyositis|guillain|crohn|ulcerative colitis|goodpasture|arteritis|polyangiitis/;
const SURGICAL = /appendicitis|hernia|obstruction|volvulus|intussuscept|cholecystitis|gallstone|cholelithiasis|perforat|peritonitis|h(?:a)?emorrhoid|fissure|fistula|varicose|torsion|hydrocele|varicocele|pancreatitis|diverticul|pyloric stenosis|hirschsprung|undescended|cryptorchid|atresia|abscess|aneurysm|urolithiasis|kidney stone|prostatic hyperplasia/;
const GENETIC = /genetic|inherit|congenital|albinism|storage disease|phenylketonuria|galactos|hereditary|sickle|thalass|haemophilia|hemophilia|cystic fibrosis|down syndrome|turner|marfan|dystrophy|trisomy/;
const EMERGENCY = /shock|arrest|emergency|acute|status|crisis|ketoacidosis|haemorrhage|hemorrhage|eclampsia|poison|burn|trauma|injur|torsion|embol|infarct|obstruction|perforat|dissection|anaphyla|stroke/;
const PREGNANCY = /pregnan|obstet|eclampsia|antenatal|placenta|labou?r|postpartum|gestation|abortion|miscarriage|ectopic/;
const CHILD = /neonat|newborn|infant|child|paediatr|pediatr/;
const MIND = /psychiat|schizo|depress|bipolar|psychosis|anxiety|mania|dementia|delirium|autism|adhd|personality|substance use|addict/;

/** What is special about this topic. More than one can be true. */
export function topicTraits(name = "", category = "") {
  const n = String(name).toLowerCase(), all = `${n} ${String(category).toLowerCase()}`;
  const parasite = has(PARASITE, n), virus = has(VIRUS, n), bacteria = has(BACTERIA, n), fungus = has(FUNGUS, n);
  return {
    parasite, virus, bacteria, fungus,
    infection: parasite || virus || bacteria || fungus || has(INFECTION, n),
    cancer: has(CANCER, n) && !has(BENIGN, n), benign: has(BENIGN, n) && !/carcinoma|sarcoma|malignan/.test(n), bloodCancer: has(BLOOD_CANCER, n), sarcoma: has(SARCOMA, n),
    trauma: has(TRAUMA, n), poison: has(POISON, n), endocrine: has(ENDOCRINE, n), autoimmune: has(AUTOIMMUNE, n), surgical: has(SURGICAL, n), genetic: has(GENETIC, n), emergency: has(EMERGENCY, n),
    pregnancy: has(PREGNANCY, all), child: has(CHILD, all), mind: has(MIND, all),
  };
}

const NOT_ILLNESS = /homeostasis|haemostasis|hemostasis|mitosis|meiosis|cytosis\b|apoptosis|autophagy|osmosis|diagnosis|prognosis|poiesis|biosynthesis|anatomy|embryology|histology|physiology|antibod|vaccin|receptors?\b|\bdrugs?\b|\bgenes?\b|\btests?\b|necrosis\b/;
const ILLNESS = /itis\b|osis\b|a?emia\b|opath(?:y|ies)\b|oma(?:s|ta)?\b|algia\b|uria\b|plegia|paresis|palsy|syndromes?\b|diseases?\b|disorders?\b|deficien|infections?\b|\bfever\b|cancer|tumou?rs?\b|neoplasms?\b|albinism|diabetes|asthma|epilepsy|porphyria|dystrophy|sclerosis|atresia|malformation|anomal|gigantism|dwarfism|acromegaly|hypertension|hypotension|hypertrophy|infarct|\bfailure\b|fracture|dislocation|ulcers?\b|thrombo(?:sis|embol)|embolism|aneurysm|hernia|obstruction|poisoning|overdose|pox\b|influenza|malaria|measles|mumps|rubella|rabies|tetanus|cholera|typhoid|syphilis|gonorrh|leprosy|plague|anthrax|botulism|polio|diphtheria|pertussis|erysipelas|gangrene|eclampsia|miscarriage|abortion|schizophreni|depression|mania\b|autism|dementia|stroke\b|\bshock\b|sepsis|cirrhosis|jaundice|gout\b|rickets|goitre|goiter|leukoplakia|contracture|\bburns?\b|trisomy|thalass|haemophilia|hemophilia/;
const MEDICINE = /(?:cillin|mycin|micin|floxacin|conazole|vir|pril|sartan|olol|statin|dipine|zepam|zolam|prazole|tidine|cycline|sulfa\w*|thiazide|semide|formin|gliptin|gliflozin|caine|curium|triptan|setron|mab|nib|profen|fenac|oxetine|barbital|azepine|quine)s?\b|\b(?:drugs?|antibiotics?|antifungals?|antivirals?|antiretroviral|anticoagulants?|diuretics?|opioids?|steroids?|corticosteroids?|nsaids?|vaccines?|insulin|aspirin|paracetamol|warfarin|heparin|digoxin|morphine|contraceptives?|pharmaco\w+)\b/;
const PARTS = /\b(?:anatomy|artery|arteries|veins?|nerves?|muscles?|bones?|ligaments?|fossa|canal|triangle|plexus|foramen|gland|joint|lobes?|ventricles?|embryology|development of the)\b/;
/** What the name itself says the topic is. The unit it is filed under comes second: albinism filed under Biochemistry is still a disease. */
export function subjectKind(name = "") {
  const n = String(name).toLowerCase();
  if (has(ILLNESS, n) && !has(NOT_ILLNESS, n)) return "disease";
  if (has(MEDICINE, n)) return "pharmacology";
  if (/(?<!dise)ase\b|pathway|glycoly|cycle\b/.test(n) && !/cell cycle|menstrual|cardiac cycle|life cycle/.test(n)) return "biochemistry";
  if (/cytosis\b|\b(?:cells?|platelets?|neutrophils?|lymphocytes?|receptors?|hormones?|reflex(?:es)?|homeostasis|metabolism)\b/.test(n) && !/cell (?:injury|wall)|sickle/.test(n)) return "physiology";
  if (has(PARTS, n)) return "anatomy";
  return null;
}

/** Finer kinds than "disease": a symptom, a procedure and a test each need a page of their own shape. */
export function finerKind(name = "") {
  const n = String(name).toLowerCase();
  if (/ectomy\b|ostomy\b|otomy\b|plasty\b|catheteri[sz]|intubation|lumbar puncture|chest tube|suturing|\bprocedure|caesarean|cesarean|amputation|biopsy|transfusion|dialysis|resuscitation|centesis\b/.test(n)) return "procedure";
  if (/\btests?\b|\becg\b|\bekg\b|electrocardio|x-?ray|radiograph|\bct\b|\bmri\b|ultrasound|blood count|blood gas|spirometry|\bscore\b|\bscale\b|imaging|endoscopy|audiometry/.test(n)) return "investigation";
  if (/^(?:the )?(?:approach to |acute |chronic )?(?:jaundice|fever|cough|headache|chest pain|abdominal pain|dyspnoea|dyspnea|breathlessness|vomiting|diarrh\w+|constipation|haematuria|hematuria|haemoptysis|hemoptysis|haematemesis|hematemesis|melaena|melena|oedema|edema|ascites|syncope|dizziness|vertigo|palpitations?|convulsions?|seizures?|coma|weight loss|pallor|cyanosis|clubbing|hepatomegaly|splenomegaly|lymphadenopathy|joint pain|back pain|dysphagia|dysuria|polyuria|epistaxis|rash|pruritus|vaginal bleeding|vaginal discharge|breast lump|neck swelling|scrotal swelling)s?$/.test(n)) return "symptom";
  return null;
}

const FINER = {
  procedure: ["What it is and why it is done", "Indications", "Contraindications and risks to weigh", "Anatomy you must know first", "Preparing the patient and consent", "Equipment and anaesthesia", "Steps in order", "Care afterwards", "Complications and what to do", "Reading the result", "Alternatives", "Exam approach"],
  investigation: ["What it measures and the principle behind it", "When to ask for it", "Preparation and how it is done", "Normal values and normal appearance", "How to read it step by step", "Abnormal patterns and what they mean", "What can give a false result", "How good the test is", "What to do with the result", "Risks and contraindications", "Exam approach"],
  symptom: ["What it means", "How it is produced (mechanism)", "Causes, most likely first", "Causes that must not be missed", "History to take", "Examination", "Red flags", "Investigations and how to read them", "Reaching the diagnosis", "Management", "Pharmacology of the drugs used", "Children, pregnancy and older people", "Exam approach"],
};

/** The key areas for a disease, in teaching order. The list changes with the disease; at most 16, the most a page can hold. */
function diseasePlan(t) {
  if (t.benign) return ["Definition, types and tissue of origin", "Who gets it and why", "How it grows", "Pathology: gross and microscopic appearance", "Clinical features by site", "Examination of the lump or lesion", "Features that suggest malignancy", "Investigations and how to read them", "Differential diagnosis", "When to leave it and when to treat it", "Removal: the operation and its risks", "Medicines, where they have a place", "Complications, recurrence and malignant change", "Exam approach"];
  if (t.cancer) return [
    "Definition and classification", "Epidemiology and risk factors",
    t.bloodCancer ? "Cell of origin, markers and cytogenetics" : t.sarcoma ? "Tissue of origin, subtypes and genetics" : "Precursor lesions and the steps to cancer",
    t.bloodCancer ? "Pathogenesis: how it develops" : "Molecular pathogenesis",
    t.bloodCancer ? "Pathology: blood film, marrow and node" : "Pathology: gross and microscopic appearance",
    t.bloodCancer ? "Clinical features: marrow failure and infiltration" : "Clinical features: local, spread and general",
    t.bloodCancer ? null : t.sarcoma ? "How it spreads (mainly by blood)" : "How it spreads: direct, lymphatic and blood",
    "Investigations and how to read them", t.sarcoma ? "Biopsy: planning and pitfalls" : null, "Differential diagnosis",
    t.bloodCancer ? "Staging and risk groups" : "Grading and staging",
    t.bloodCancer ? "Management by risk group" : t.sarcoma ? "Management: limb salvage, surgery, chemotherapy, radiotherapy" : "Management by stage: surgery, radiotherapy and drugs",
    "Pharmacology of the anticancer drugs used", "Complications and oncological emergencies", t.child ? "Late effects and family support" : null, "Screening, follow-up and prognosis",
  ].filter(Boolean);
  if (t.poison) return ["Definition and common exposures", "Epidemiology and circumstances", "Toxic mechanism and what the body does to the poison", "Clinical features over time", "First steps in an emergency", "History and risk assessment", "Investigations and how to read them", "Differential diagnosis", "Decontamination and enhanced elimination", "Pharmacology of the antidote", "Supportive management, step by step", "Complications and red flags", "Special groups", "Prevention and psychiatric or social follow-up"];
  if (t.trauma && !t.infection) return ["Definition and classification", "Epidemiology and mechanism of injury", "Anatomy you must know first", "What the injury does to the tissues", "First steps in an emergency", "Clinical features and examination", "Investigations and how to read them", "Differential diagnosis and injuries often missed", "Management, step by step", "Operation: indications and options", "Pharmacology of the drugs used", "Early and late complications", "Healing and rehabilitation", "Special groups", "Prevention and prognosis"];
  const organism = t.virus || t.bacteria || t.fungus || t.parasite;
  return [
    "Definition and classification",
    t.infection ? "Epidemiology, transmission and risk factors" : "Epidemiology",
    t.surgical ? "Surgical anatomy" : t.endocrine ? "Normal hormone and metabolic control" : null,
    t.mind ? null : t.genetic ? "Genetics and inheritance" : organism ? "Cause: the organism and its structure" : "Aetiology and risk factors",
    t.parasite ? "Life cycle, step by step" : t.virus ? "Viral life cycle (replication), step by step" : null,
    t.mind ? "Biological, psychological and social causes" : "Pathogenesis: how it develops",
    t.autoimmune ? "Immunology and autoantibodies" : null,
    !t.mind && "Pathology and organ changes",
    t.infection ? "Clinical features and stages" : "Clinical features",
    t.mind ? "Mental state examination and risk assessment" : "History and examination",
    "Investigations and how to read them",
    "Differential diagnosis",
    t.infection ? null : t.autoimmune ? "Classification criteria and disease activity" : "Severity and staging",
    t.emergency ? "First steps in an emergency" : null,
    "Management, step by step",
    t.surgical ? "Operation: indications, steps and care afterwards" : null,
    "Pharmacology of the drugs used",
    "Complications and red flags",
    t.pregnancy || t.child ? "Mother, baby and child" : "Special groups",
    t.infection ? "Prevention and control" : "Prevention, follow-up and prognosis",
  ].filter(Boolean).slice(0, 16);
}

/** What each of these sections must contain. Sent with the prompt, so a heading is never filled with general remarks. */
const MUST = [
  [/^Features that suggest malignancy/, "the size, depth, growth, pain, fixity and imaging signs that mean urgent referral, and the malignant tumour it may be mistaken for"],
  [/^When to leave it/, "clear criteria for reassurance, watching and treating"],
  [/^Removal: the operation|^Operation: /, "indications, options, main steps, and the structures at risk"],
  [/^Tissue of origin|^Cell of origin|^Precursor lesions/, "the cell the tumour comes from, its named subtypes, key mutations or translocations and markers"],
  [/^How it spreads/, "local, lymphatic and blood spread, and the usual sites of metastasis"],
  [/^Biopsy: planning/, "imaging before biopsy, who should do it, the track being removed with the tumour, and mistakes to avoid"],
  [/^Grading and staging|^Staging and risk/, "the named system used for this tumour, what each stage means and how it changes treatment"],
  [/^Pharmacology of the anticancer/, "for each main drug or class: mechanism, kinetics that matter, characteristic toxicity, how it is prevented and what to monitor. No doses"],
  [/^Pharmacology of the antidote/, "how the antidote works, when it helps most, its kinetics, adverse effects and the end point of treatment. No doses"],
  [/^Normal hormone/, "the normal axis with its feedback, so that the abnormal results make sense"],
  [/^Surgical anatomy|^Anatomy you must/, "the relations, blood supply, nerves and landmarks that explain the signs and the operation"],
  [/^Immunology and auto/, "the immune mechanism, each autoantibody, and what it is useful for"],
  [/^Life cycle/, "every stage in order as numbered steps, the host and organ where it happens, which stage infects people, which stage causes symptoms and which stage each drug acts on"],
  [/^Viral life cycle/, "attachment and receptors, entry, replication of the genome, integration or latency if it happens, assembly and release; name the drug class that blocks each step"],
  [/^Pharmacology of the drugs/, "for every main drug or class: mechanism of action, pharmacokinetics (absorption, metabolism, elimination, half-life only if certain), important adverse effects, contraindications, interactions and what to monitor. No doses"],
  [/^Pathogenesis/, "the sequence from cause to symptom, linking each step to a clinical sign or laboratory finding"],
  [/^Pathology/, "gross and microscopic appearance and the organs affected"],
  [/^Epidemiology/, "who gets it, how it spreads or what puts people at risk, where, and the pattern in Kenya and East Africa; give figures only when certain"],
  [/^Investigations/, "a table: test, the question it answers, what the result means"],
  [/^Prevention/, "primary, secondary and tertiary prevention, vaccination, screening and public health measures that apply"],
  [/^Special groups|^Mother/, "pregnancy, breastfeeding, newborns and children, older people, kidney and liver disease, and HIV where relevant"],
];

/** The sections for one topic, or null when the standard list for its kind already fits. */
export function planSections(kind, name = "", category = "") {
  const finer = finerKind(name);
  if (finer) return FINER[finer];
  if (kind !== "disease") return null;
  return diseasePlan(topicTraits(name, category));
}
const OWN = "Before writing, decide the key points that belong to this exact topic and to no other (its named signs, scores, classic findings, drug of choice, the point examiners always ask) and make sure each one appears under the right heading. Do not write anything that would read the same on a page about a different disease. \"glance\" holds the four facts a student must leave with, each under a label of one to three words chosen for this topic (for an infection: Organism, Spread, Key test, First-line treatment; for a tumour: Arises from, Red flag, Confirmed by, Treatment; for a genetic disease: Inheritance, Defect, Main risk, Care).";
export const sectionBrief = (headings) => headings.map((h) => { const m = MUST.find(([re]) => re.test(h)); return m ? `"${h}" must give ${m[1]}.` : ""; }).filter(Boolean).concat(OWN).join(" ");
