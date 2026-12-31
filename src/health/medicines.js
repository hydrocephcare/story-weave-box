// Common medicines: [name used in Kenya, name on US labels when different, what it is for, group]. The label text itself comes from openFDA (public domain).
const M = `Paracetamol|acetaminophen|Pain and fever|Pain
Ibuprofen||Pain, swelling and fever|Pain
Diclofenac|diclofenac sodium|Pain and swelling|Pain
Aspirin||Pain, fever and preventing clots|Pain
Naproxen||Pain and swelling|Pain
Tramadol|tramadol hydrochloride|Strong pain|Pain
Morphine|morphine sulfate|Severe pain|Pain
Codeine|codeine sulfate|Pain|Pain
Celecoxib||Pain and arthritis|Pain
Amoxicillin||Bacterial infections|Infection
Amoxicillin and clavulanic acid|amoxicillin and clavulanate potassium|Bacterial infections|Infection
Azithromycin||Bacterial infections|Infection
Erythromycin||Bacterial infections|Infection
Clarithromycin||Bacterial infections and stomach ulcers|Infection
Ciprofloxacin||Bacterial infections|Infection
Levofloxacin||Bacterial infections|Infection
Doxycycline|doxycycline hyclate|Bacterial infections and malaria prevention|Infection
Metronidazole||Infections by some bacteria and parasites|Infection
Cefuroxime|cefuroxime axetil|Bacterial infections|Infection
Ceftriaxone|ceftriaxone sodium|Serious bacterial infections|Infection
Cephalexin||Bacterial infections|Infection
Co-trimoxazole|sulfamethoxazole and trimethoprim|Infections, and prevention in HIV|Infection
Nitrofurantoin||Urine infections|Infection
Clindamycin|clindamycin hydrochloride|Bacterial infections|Infection
Artemether and lumefantrine||Malaria|Infection
Atovaquone and proguanil|atovaquone and proguanil hydrochloride|Malaria and its prevention|Infection
Quinine|quinine sulfate|Malaria|Infection
Mefloquine|mefloquine hydrochloride|Malaria prevention|Infection
Albendazole||Worms|Infection
Praziquantel||Bilharzia and tapeworm|Infection
Ivermectin||Some worms and scabies|Infection
Fluconazole||Fungal infections|Infection
Terbinafine|terbinafine hydrochloride|Fungal infections of skin and nails|Infection
Nystatin||Thrush|Infection
Acyclovir||Herpes and shingles|Infection
Isoniazid||Tuberculosis|Infection
Rifampicin|rifampin|Tuberculosis|Infection
Ethambutol|ethambutol hydrochloride|Tuberculosis|Infection
Pyrazinamide||Tuberculosis|Infection
Dolutegravir|dolutegravir sodium|HIV|Infection
Efavirenz||HIV|Infection
Lamivudine||HIV and hepatitis B|Infection
Tenofovir|tenofovir disoproxil fumarate|HIV and hepatitis B|Infection
Zidovudine||HIV|Infection
Amlodipine|amlodipine besylate|High blood pressure|Heart
Nifedipine||High blood pressure|Heart
Enalapril|enalapril maleate|High blood pressure and heart failure|Heart
Lisinopril||High blood pressure and heart failure|Heart
Losartan|losartan potassium|High blood pressure|Heart
Telmisartan||High blood pressure|Heart
Hydrochlorothiazide||High blood pressure and swelling|Heart
Furosemide||Swelling and heart failure|Heart
Spironolactone||Heart failure and high blood pressure|Heart
Atenolol||High blood pressure and chest pain|Heart
Bisoprolol|bisoprolol fumarate|High blood pressure and heart failure|Heart
Carvedilol||Heart failure and high blood pressure|Heart
Propranolol|propranolol hydrochloride|High blood pressure, migraine prevention and tremor|Heart
Methyldopa||High blood pressure, also in pregnancy|Heart
Hydralazine|hydralazine hydrochloride|High blood pressure|Heart
Digoxin||Heart failure and uneven heartbeat|Heart
Amiodarone|amiodarone hydrochloride|Uneven heartbeat|Heart
Atorvastatin|atorvastatin calcium|High cholesterol|Heart
Simvastatin||High cholesterol|Heart
Rosuvastatin|rosuvastatin calcium|High cholesterol|Heart
Clopidogrel|clopidogrel bisulfate|Preventing clots|Heart
Warfarin|warfarin sodium|Treating and preventing clots|Heart
Rivaroxaban||Treating and preventing clots|Heart
Enoxaparin|enoxaparin sodium|Treating and preventing clots|Heart
Metformin|metformin hydrochloride|Type 2 diabetes|Diabetes and hormones
Glibenclamide|glyburide|Type 2 diabetes|Diabetes and hormones
Gliclazide||Type 2 diabetes|Diabetes and hormones
Glimepiride||Type 2 diabetes|Diabetes and hormones
Sitagliptin||Type 2 diabetes|Diabetes and hormones
Empagliflozin||Type 2 diabetes and heart failure|Diabetes and hormones
Levothyroxine|levothyroxine sodium|Underactive thyroid|Diabetes and hormones
Carbimazole|methimazole|Overactive thyroid|Diabetes and hormones
Prednisolone||Swelling, asthma attacks and allergies|Diabetes and hormones
Prednisone||Swelling, asthma attacks and allergies|Diabetes and hormones
Dexamethasone||Severe swelling and allergies|Diabetes and hormones
Hydrocortisone||Swelling, allergies and adrenal problems|Diabetes and hormones
Levonorgestrel||Contraception|Women's health
Medroxyprogesterone|medroxyprogesterone acetate|Contraception injection and period problems|Women's health
Folic acid||Preventing birth defects and anaemia|Women's health
Misoprostol||Ulcers, and bleeding after birth in hospital|Women's health
Clomifene|clomiphene citrate|Fertility treatment|Women's health
Tranexamic acid||Heavy bleeding|Women's health
Omeprazole||Acid reflux and ulcers|Stomach
Esomeprazole|esomeprazole magnesium|Acid reflux and ulcers|Stomach
Pantoprazole|pantoprazole sodium|Acid reflux and ulcers|Stomach
Famotidine||Acid reflux and ulcers|Stomach
Metoclopramide|metoclopramide hydrochloride|Feeling sick and vomiting|Stomach
Ondansetron||Vomiting|Stomach
Loperamide|loperamide hydrochloride|Diarrhoea in adults|Stomach
Lactulose||Constipation|Stomach
Bisacodyl||Constipation|Stomach
Salbutamol|albuterol sulfate|Asthma attacks|Breathing and allergy
Budesonide||Preventing asthma attacks|Breathing and allergy
Beclometasone|beclomethasone dipropionate|Preventing asthma attacks|Breathing and allergy
Montelukast|montelukast sodium|Asthma and allergy|Breathing and allergy
Cetirizine|cetirizine hydrochloride|Allergy|Breathing and allergy
Loratadine||Allergy|Breathing and allergy
Chlorphenamine|chlorpheniramine maleate|Allergy|Breathing and allergy
Promethazine|promethazine hydrochloride|Allergy and vomiting|Breathing and allergy
Amitriptyline|amitriptyline hydrochloride|Depression, nerve pain and migraine prevention|Mind and nerves
Fluoxetine|fluoxetine hydrochloride|Depression and anxiety|Mind and nerves
Sertraline|sertraline hydrochloride|Depression and anxiety|Mind and nerves
Escitalopram|escitalopram oxalate|Depression and anxiety|Mind and nerves
Diazepam||Severe anxiety and seizures|Mind and nerves
Haloperidol||Psychosis|Mind and nerves
Olanzapine||Psychosis and bipolar disorder|Mind and nerves
Risperidone||Psychosis and bipolar disorder|Mind and nerves
Carbamazepine||Epilepsy and nerve pain|Mind and nerves
Phenytoin|phenytoin sodium|Epilepsy|Mind and nerves
Sodium valproate|divalproex sodium|Epilepsy|Mind and nerves
Levetiracetam||Epilepsy|Mind and nerves
Phenobarbital||Epilepsy|Mind and nerves
Gabapentin||Nerve pain and epilepsy|Mind and nerves
Pregabalin||Nerve pain and epilepsy|Mind and nerves
Levodopa and carbidopa|carbidopa and levodopa|Parkinson's disease|Mind and nerves
Allopurinol||Preventing gout|Bones and joints
Colchicine||Gout attacks|Bones and joints
Methotrexate||Arthritis, psoriasis and some cancers|Bones and joints
Hydroxychloroquine|hydroxychloroquine sulfate|Lupus and arthritis|Bones and joints
Alendronic acid|alendronate sodium|Weak bones|Bones and joints
Tamsulosin|tamsulosin hydrochloride|Enlarged prostate|Kidney and bladder
Finasteride||Enlarged prostate and hair loss|Kidney and bladder
Sildenafil||Erection problems|Kidney and bladder
Tamoxifen|tamoxifen citrate|Breast cancer|Cancer
Ferrous sulfate||Low iron|Vitamins and blood`;
export const slugOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const MEDICINES = M.split("\n").map((l) => { const [name, us, use, group] = l.split("|"); return { name, slug: slugOf(name), us: us || name.toLowerCase(), use, group }; });

const plain = (t) => String(Array.isArray(t) ? t.join(" ") : t ?? "").replace(/\s+/g, " ").trim();
export const labelUrl = (us) => `https://api.fda.gov/drug/label.json?${new URLSearchParams({ search: `openfda.generic_name:"${us}" AND _exists_:indications_and_usage`, limit: "5" })}`;
/** The label that is about this medicine alone, before a mixture that only contains it. */
export function bestLabel(data, us) {
  const parts = us.split(" and ").length, list = (data?.results ?? []).map((r) => ({ r, names: (r.openfda?.generic_name ?? []).join(", ").toLowerCase() }));
  const size = (n) => n.split(/,| and /).filter((x) => x.trim()).length;
  return (list.filter((x) => x.names.includes(us.split(" ")[0]) && size(x.names) <= Math.max(parts, 1) + (parts > 1 ? 1 : 0)).sort((a, b) => Number(Boolean(b.r.drug_interactions)) - Number(Boolean(a.r.drug_interactions)))[0] ?? list[0])?.r ?? null;
}
// Words by which labels speak of a whole family of medicines instead of each name.
const FAMILY = [
  [/^(ibuprofen|diclofenac|naproxen|aspirin|celecoxib)$/i, /\bNSAIDs?\b|non-?steroidal anti-?inflammatory/i], [/^(enalapril|lisinopril)$/i, /\bACE[- ]inhibitors?\b|angiotensin[- ]converting enzyme inhibitors?/i],
  [/^(losartan|telmisartan)$/i, /angiotensin (?:II )?receptor (?:blockers?|antagonists?)|\bARBs?\b/i], [/^(warfarin|rivaroxaban|enoxaparin)$/i, /\banticoagulants?\b/i],
  [/^(fluoxetine|sertraline|escitalopram)$/i, /\bSSRIs?\b|selective serotonin reuptake inhibitors?|serotonergic/i], [/^(atenolol|bisoprolol|carvedilol|propranolol)$/i, /beta[- ]?(?:adrenergic )?block(?:ers?|ing)/i],
  [/^(hydrochlorothiazide|furosemide|spironolactone)$/i, /\bdiuretics?\b/i], [/^(morphine|codeine|tramadol)$/i, /\bopioids?\b/i], [/^(diazepam)$/i, /\bbenzodiazepines?\b|CNS depressants?/i],
  [/^(azithromycin|erythromycin|clarithromycin)$/i, /\bmacrolides?\b/i], [/^(ciprofloxacin|levofloxacin)$/i, /\b(?:fluoro)?quinolones?\b/i], [/^(atorvastatin|simvastatin|rosuvastatin)$/i, /\bstatins?\b|HMG[- ]CoA reductase inhibitors?/i],
  [/^(prednisolone|prednisone|dexamethasone|hydrocortisone)$/i, /\bcorticosteroids?\b/i], [/^(omeprazole|esomeprazole|pantoprazole)$/i, /proton pump inhibitors?/i], [/^(tenofovir|lamivudine|zidovudine|efavirenz|dolutegravir)$/i, /\bantiretrovirals?\b/i],
  [/^(amitriptyline)$/i, /tricyclic antidepressants?/i], [/^(metformin|glibenclamide|gliclazide|glimepiride|sitagliptin|empagliflozin)$/i, /(?:oral )?(?:hypoglycemic|antidiabetic) (?:agents?|drugs?)/i],
];
const wordsFor = (m) => { const first = (n) => n.toLowerCase().split(" ")[0]; return [...new Set([...m.us.split(" and "), ...m.name.split(" and ")].map(first))].filter((w) => w.length > 4 && !/^(sodium|folic|ferrous)$/.test(w)).concat(/ferrous/i.test(m.us) ? ["iron"] : [], /folic/i.test(m.us) ? ["folic"] : [], /sodium valproate/i.test(m.name) ? ["valproate"] : []); };
const tableText = (t) => plain(t).replace(/<\/(?:td|th|tr|item|list|paragraph)>/g, ". ").replace(/<[^>]+>/g, " ").replace(/(?:\s*\.\s*){2,}/g, ". ");

// Pairs that every pharmacist watches for, whatever a label's wording. [one, other, what can happen]
const NSAID = "ibuprofen diclofenac naproxen aspirin celecoxib", THINNER = "warfarin rivaroxaban enoxaparin clopidogrel", SSRI = "fluoxetine sertraline escitalopram", PRIL = "enalapril lisinopril losartan telmisartan", STATIN = "simvastatin atorvastatin", OPIOID = "tramadol morphine codeine";
const SERIOUS = [
  [THINNER, NSAID, "Serious bleeding, also inside the stomach."], [THINNER, THINNER, "Serious bleeding."], ["warfarin", "metronidazole co-trimoxazole fluconazole ciprofloxacin levofloxacin erythromycin clarithromycin azithromycin amiodarone", "The blood becomes too thin and may bleed."], ["warfarin", "rifampicin carbamazepine phenytoin phenobarbital", "Warfarin may stop working well, and clots can form."], [THINNER, SSRI, "Bleeding becomes more likely."],
  [NSAID, NSAID, "Two medicines of the same kind: stomach bleeding and kidney damage."], [NSAID, PRIL, "Kidney damage, and blood pressure that stays high."], [NSAID, "furosemide hydrochlorothiazide spironolactone", "Kidney damage, and swelling that stays."], [NSAID, "methotrexate", "Methotrexate can build up to a poisonous level."], ["methotrexate", "co-trimoxazole", "Dangerous fall in blood cells."],
  [PRIL, "spironolactone co-trimoxazole", "Potassium can rise to a level that stops the heart."], ["enalapril lisinopril", "losartan telmisartan", "Kidney damage and high potassium."], [STATIN, "clarithromycin erythromycin fluconazole", "Severe muscle damage."], ["simvastatin", "amlodipine amiodarone", "Muscle damage at higher doses of simvastatin."],
  ["digoxin", "amiodarone clarithromycin erythromycin quinine", "Digoxin can rise to a poisonous level."], ["digoxin", "furosemide hydrochlorothiazide", "Low potassium makes digoxin dangerous."], ["amiodarone", "azithromycin clarithromycin erythromycin levofloxacin ciprofloxacin haloperidol ondansetron escitalopram quinine", "A dangerous heart rhythm."],
  [SSRI, "tramadol amitriptyline", "Too much serotonin: shaking, fever, confusion, seizures."], [SSRI, SSRI, "Too much serotonin: shaking, fever, confusion."], [OPIOID, "diazepam phenobarbital gabapentin pregabalin promethazine", "Deep sleep and slow breathing that can kill."], [OPIOID, OPIOID, "Slow breathing that can kill."], ["diazepam", "phenobarbital olanzapine", "Deep sleep and slow breathing."],
  ["rifampicin", "dolutegravir efavirenz levonorgestrel nifedipine prednisolone carbamazepine", "Rifampicin can stop the other medicine from working; doses need changing."], ["dolutegravir", "metformin", "Metformin can build up; its dose may need lowering."], ["dolutegravir", "carbamazepine phenytoin phenobarbital ferrous-sulfate", "The HIV medicine may not work."], ["levonorgestrel", "efavirenz carbamazepine phenytoin phenobarbital", "The contraceptive may fail."],
  ["allopurinol", "enalapril lisinopril", "Severe allergic reaction is more likely."], ["colchicine", "clarithromycin erythromycin", "Colchicine can rise to a poisonous level."], ["sodium-valproate", "carbamazepine phenytoin", "Levels of both change and need checking."], ["glibenclamide glimepiride gliclazide", "fluconazole co-trimoxazole ciprofloxacin levofloxacin clarithromycin", "Blood sugar can fall too low."],
  ["sildenafil", "clarithromycin erythromycin", "Blood pressure can fall too low."], ["atenolol bisoprolol carvedilol propranolol", "salbutamol", "The asthma medicine may not work."], ["levothyroxine", "ferrous-sulfate", "Iron blocks the thyroid medicine: take them 4 hours apart."], ["ciprofloxacin levofloxacin doxycycline", "ferrous-sulfate", "Iron blocks the antibiotic: take them hours apart."],
].map(([a, b, why]) => [a.split(" "), b.split(" "), why]);
/** The known danger of two medicines together, or an empty string. */
export const knownDanger = (a, b) => (a.slug === b.slug ? "" : SERIOUS.find(([x, y]) => (x.includes(a.slug) && y.includes(b.slug)) || (x.includes(b.slug) && y.includes(a.slug)))?.[2] ?? "");

/** The sentences in one label that name the other medicine or its family. An empty list is not proof that the two are safe together. */
export function mentions(label, other) {
  const text = [label?.boxed_warning, label?.contraindications, label?.drug_interactions, tableText(label?.drug_interactions_table), label?.warnings_and_cautions ?? label?.warnings, label?.ask_doctor_or_pharmacist, label?.ask_doctor, label?.do_not_use].map(plain).filter(Boolean).join(" ");
  const names = wordsFor(other).map((w) => new RegExp(`\\b${w}\\b`, "i")), family = FAMILY.filter(([m]) => m.test(other.name)).map(([, re]) => re);
  const sentences = text.split(/(?<=[.;])\s+(?=[A-Z(\u2022])/).map((s) => s.trim()).filter((s) => s.length > 25);
  // a long list without full stops is cut to the words around the name
  const around = (s, re) => { if (s.length <= 420) return s; const at = s.search(re), from = Math.max(0, at - 160), to = Math.min(s.length, at + 240); return `${from ? "\u2026" : ""}${s.slice(from, to).replace(/^\S*\s|\s\S*$/g, "")}${to < s.length ? "\u2026" : ""}`; };
  const pick = (res, by) => sentences.flatMap((s) => { const re = res.find((x) => x.test(s)); return re ? [{ text: around(s, re), by }] : []; });
  const seen = new Set();
  return [...pick(names, "name"), ...pick(family, "family")].filter((x) => { const k = x.text.slice(0, 60).toLowerCase(); return !seen.has(k) && seen.add(k); }).slice(0, 4);
}
/** The parts of a label a reader needs, each cut at the end of a sentence. */
export function labelParts(label) {
  const cut = (t, max) => { const p = plain(t).replace(/^\d+(?:\.\d+)?\s+/, "").replace(/^(?:INDICATIONS (?:AND|&) USAGE|ADVERSE REACTIONS|CONTRAINDICATIONS|WARNINGS(?: AND PRECAUTIONS)?|DRUG INTERACTIONS|Uses?|Warnings)\s*:?\s*/i, ""); if (p.length <= max) return p; const s = p.slice(0, max); return s.slice(0, Math.max(s.lastIndexOf(". ") + 1, max * 0.6)).trim(); };
  return [["Used for", label.indications_and_usage, 600], ["Serious warning", label.boxed_warning, 600], ["Do not take it if", label.contraindications ?? label.do_not_use, 500], ["Side effects", label.adverse_reactions ?? label.stop_use, 600], ["Pregnancy and breastfeeding", label.pregnancy ?? label.pregnancy_or_breast_feeding, 450]].map(([h, t, n]) => ({ h, t: cut(t, n) })).filter((x) => x.t.length > 20);
}
