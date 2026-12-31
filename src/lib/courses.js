// Every course whose students add papers. The upload page, the courses site and the server read this list, so a paper is filed the same way everywhere.
// Everything on the main site is for students of every health course. A course page gathers the subjects that course studies; nothing is written twice.
const U = {
  anatomy: ["Anatomy", "Anatomy"], physiology: ["Physiology", "Physiology"], biochem: ["Biochemistry", "Biochemistry & genetics"], pharm: ["Pharmacology", "Pharmacology"], micro: ["Microbiology", "Microbiology & immunology"],
  path: ["Pathology", "Pathology"], medicine: ["Internal medicine", "Medicine"], surgery: ["Surgery", "Surgery"], paeds: ["Paediatrics", "Paediatrics"], obs: ["Midwifery and gynaecology", "Obstetrics & gynaecology"], mind: ["Mental health", "Psychiatry"], public: ["Public health", "Public health"],
};
const units = (t) => t.split(" ").map((k) => ({ name: U[k][0], to: `/topics?subject=${encodeURIComponent(U[k][1])}` }));
/** `find` is looked for in the heading of a paper and in the name of its file. */
export const HEALTH_COURSES = [
  { slug: "nursing", name: "Nursing", learn: "Bedside care, midwifery, community health and the science behind them.", units: units("anatomy physiology pharm medicine surgery paeds obs mind public"), find: /\bnursing\b|\bmidwi(?:fe|ves|fery)\b|\bB\.?Sc\.?N\b|\bKRCHN\b|\bNCLEX\b/i },
  { slug: "clinical-medicine", name: "Clinical medicine", learn: "Seeing patients, making a diagnosis and starting treatment as a clinical officer.", units: units("anatomy physiology path pharm medicine surgery paeds obs mind"), find: /\bclinical medicine\b|\bclinical officers?\b|\bclinical medicine and surgery\b|\bBCM\b|\bDCM\b/i },
  { slug: "pharmacy", name: "Pharmacy", learn: "How medicines are made, how they act, and how to give them out safely.", units: units("pharm biochem physiology micro path medicine"), find: /\bpharmac(?:y|ist|eutics|eutical|ognosy)\b|\bB\.?Pharm\b|\bdispensing\b/i },
  { slug: "medical-laboratory", name: "Medical laboratory", learn: "Taking samples, running tests and knowing what each result means.", units: units("micro biochem path physiology anatomy"), find: /\bmedical lab(?:oratory)?\b|\blaboratory (?:science|technology|techniques)\b|\bBMLS\b|\bMLT\b|\bMLS\b/i },
  { slug: "public-health", name: "Public health", learn: "Preventing disease in whole communities: outbreaks, statistics, food, water and policy.", units: units("public micro medicine paeds"), find: /\bpublic health\b|\bcommunity health\b|\benvironmental health\b|\bhealth promotion\b|\bMPH\b/i },
  { slug: "nutrition", name: "Nutrition and dietetics", learn: "Food, growth and diets that treat disease.", units: units("biochem physiology medicine paeds public"), find: /\bnutrition\b|\bdietetics?\b/i },
  { slug: "physiotherapy", name: "Physiotherapy", learn: "Movement, exercise and recovery after injury, surgery or a stroke.", units: units("anatomy physiology path surgery medicine"), find: /\bphysiotherap\w+|\bphysical therapy\b|\bkinesiology\b|\boccupational therapy\b/i },
  { slug: "radiography", name: "Radiography", learn: "X-ray, ultrasound, CT and MRI, and working safely with radiation.", units: units("anatomy path surgery medicine"), find: /\bradiograph(?:y|er|ic)\b|\bmedical imaging\b|\bsonography\b/i },
];
/** All choices on the upload page. `to` is the page where the papers of a course are kept. */
export const COURSES = [
  { slug: "medicine", name: "Medicine (MBChB, MBBS, MD)", to: "/papers", find: /\bM\.?B\.?Ch\.?B\b|\bMBBS\b|(?<!clinical )\bmedicine and surgery\b/i },
  ...HEALTH_COURSES.map((c) => ({ ...c, to: `/course/${c.slug}` })),
  { slug: "dental", name: "Dentistry and oral health", to: "/dental", find: /\bdent(?:al|istry)\b|\boral health\b|\bBDS\b/i },
  { slug: "it", name: "IT and computing", to: "/it", find: /\binformation technology\b|\bcomput(?:er|ing)\b|\bprogramming\b|\bsoftware\b|\bdatabases?\b/i },
  { slug: "business", name: "Business, commerce and economics", to: "/business", find: /\bcommerce\b|\baccounting\b|\beconomics\b|\bmarketing\b|\bbusiness\b|\bfinance\b/i },
  { slug: "hospitality", name: "Hospitality and tourism", to: "/hospitality", find: /\bhospitality\b|\btourism\b|\bcatering\b|\bhotel\b/i },
  { slug: "social", name: "Social sciences, law and education", to: "/social", find: /\bbachelor of laws\b|\bLL\.?B\b|\bsociology\b|\bcriminology\b|\bdevelopment studies\b|\bbachelor of education\b|\bsocial work\b/i },
  { slug: "science", name: "Science and engineering", to: "/science", find: /\bengineering\b|\bmathematics\b|\bphysics\b|\bactuarial\b|\bagricultur\w+\b/i },
];
const BY = new Map(COURSES.map((c) => [c.slug, c]));
export const courseBySlug = (slug) => BY.get(slug);
export const isCourse = (slug) => BY.has(slug);
/** The course a paper is from, read from the name of the file and the heading of the paper. Medicine when nothing else is named, as most papers are. */
export function guessCourse(text, fileName = "") {
  const name = String(fileName).replace(/[_-]+/g, " "), head = String(text).slice(0, 900);
  // the degree in the heading says more than the subject: "Bachelor of Science in Nursing: Pharmacology" is a nursing paper
  const degree = /\b(?:bachelor|diploma|certificate|degree|higher diploma|BSc|B\.Sc\.?)\b[^\n]{0,110}/gi, said = (head.match(degree) ?? []).join(" ");
  for (const place of [said, name, head]) { if (!place) continue; const hit = place === said || place === name ? [...COURSES].filter((c) => c.find.test(place)) : COURSES.filter((c) => ["medicine", "nursing", "clinical-medicine"].includes(c.slug) && c.find.test(place)); if (hit.length) return hit[0].slug; }
  return "medicine";
}
