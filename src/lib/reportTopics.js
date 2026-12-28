// Topics that the public reads about as much as students do. Their pages are laid out like a news report, and they are written in full first.
// Plain JavaScript: the topic page, the nightly writer and the tests all read this one list.
export const REPORT_TOPICS = new Set(`malaria cholera hiv-aids hiv tuberculosis pulmonary-tuberculosis typhoid-fever typhoid measles diabetes-mellitus type-2-diabetes type-1-diabetes gestational-diabetes
hypertension asthma sickle-cell-disease anaemia iron-deficiency-anaemia pneumonia covid-19 ebola-virus-disease ebola mpox hepatitis-b hepatitis-c rabies poliomyelitis cervical-cancer breast-cancer prostate-cancer
oesophageal-cancer colorectal-cancer lung-cancer malnutrition severe-acute-malnutrition kwashiorkor marasmus tetanus neonatal-tetanus meningitis syphilis gonorrhoea dengue-fever stroke depression epilepsy snake-bite snakebite brucellosis
schistosomiasis visceral-leishmaniasis leishmaniasis pre-eclampsia postpartum-haemorrhage albinism chickenpox pertussis diphtheria obesity heart-failure influenza yellow-fever rift-valley-fever
diarrhoea diarrhoeal-disease rickets jaundice neonatal-jaundice peptic-ulcer-disease chronic-kidney-disease gout osteoarthritis family-planning contraception breastfeeding immunisation vaccination antimicrobial-resistance alcohol-use-disorder suicide postpartum-depression`.split(/\s+/));

const list = (words) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);
/** "Malaria: causes, symptoms, treatment and prevention", made only from the parts the page really has. */
export function reportHeadline(name, headings = []) {
  const has = (rule) => headings.some((h) => rule.test(String(h)));
  const parts = [[/cause|aetiolog|etiolog|risk/i, "causes"], [/symptom|sign|present|feature/i, "symptoms"], [/investigat|diagnos|test/i, "tests"], [/treat|manage/i, "treatment"], [/prevent|public health|vaccin/i, "prevention"]].filter(([rule]) => has(rule)).map(([, word]) => word);
  return parts.length > 1 ? `${name}: ${list(parts)}` : name;
}
