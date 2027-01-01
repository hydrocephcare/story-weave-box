// The world health days, as WHO, the United Nations and the organisations behind them fix them. `date` is month-day, or a rule for the days that move.
/** [id, name, date, what it is about, subject, topic on the site, organiser, address] */
export const HEALTH_DAYS = [
  ["ntd", "World Neglected Tropical Diseases Day", "01-30", "Diseases such as bilharzia, elephantiasis and trachoma that reach the poorest people first.", "infection", "", "WHO", "https://www.who.int/campaigns/world-ntd-day"],
  ["cancer", "World Cancer Day", "02-04", "Prevention, early signs and fair access to treatment.", "cancer", "", "UICC", "https://www.worldcancerday.org/"],
  ["fgm", "Day of Zero Tolerance for Female Genital Mutilation", "02-06", "Ending a practice that harms girls and women for life.", "women", "", "United Nations", "https://www.un.org/en/observances/female-genital-mutilation-day"],
  ["epilepsy", "International Epilepsy Day", "2nd Monday 02", "What a seizure is, how to help, and the end of stigma.", "mental-health", "epilepsy", "ILAE and IBE", "https://internationalepilepsyday.org/"],
  ["hearing", "World Hearing Day", "03-03", "Protecting hearing and finding its loss early.", "public-health", "", "WHO", "https://www.who.int/campaigns/world-hearing-day"],
  ["women", "International Women's Day", "03-08", "The health, rights and work of women.", "women", "", "United Nations", "https://www.un.org/en/observances/womens-day"],
  ["kidney", "World Kidney Day", "2nd Thursday 03", "Finding kidney disease before it needs dialysis.", "public-health", "", "World Kidney Day", "https://www.worldkidneyday.org/"],
  ["oral", "World Oral Health Day", "03-20", "Healthy teeth and gums, for life.", "public-health", "", "FDI World Dental Federation", "https://www.worldoralhealthday.org/"],
  ["down", "World Down Syndrome Day", "03-21", "Inclusion and good care for people with Down syndrome.", "children", "down-syndrome", "United Nations", "https://www.un.org/en/observances/down-syndrome-day"],
  ["tb", "World Tuberculosis Day", "03-24", "Finding, treating and preventing tuberculosis.", "infection", "tuberculosis", "WHO", "https://www.who.int/campaigns/world-tb-day"],
  ["autism", "World Autism Awareness Day", "04-02", "Understanding autism and supporting families.", "children", "", "United Nations", "https://www.un.org/en/observances/autism-day"],
  ["health", "World Health Day", "04-07", "WHO's birthday, with one health subject for the whole world each year.", "public-health", "", "WHO", "https://www.who.int/campaigns/world-health-day"],
  ["haemophilia", "World Haemophilia Day", "04-17", "Bleeding disorders and access to treatment.", "public-health", "", "World Federation of Hemophilia", "https://wfh.org/world-hemophilia-day/"],
  ["malaria", "World Malaria Day", "04-25", "Nets, vaccines, testing and treatment.", "infection", "malaria", "WHO", "https://www.who.int/campaigns/world-malaria-day"],
  ["hands", "World Hand Hygiene Day", "05-05", "Clean hands in every place of care.", "infection", "", "WHO", "https://www.who.int/campaigns/world-hand-hygiene-day"],
  ["midwife", "International Day of the Midwife", "05-05", "The people who make birth safer.", "women", "", "International Confederation of Midwives", "https://internationalmidwives.org/"],
  ["nurses", "International Nurses Day", "05-12", "Florence Nightingale's birthday, and a day for every nurse.", "leadership", "", "International Council of Nurses", "https://www.icn.ch/"],
  ["hypertension", "World Hypertension Day", "05-17", "Know your blood pressure.", "public-health", "hypertension", "World Hypertension League", "https://www.whleague.org/"],
  ["fistula", "Day to End Obstetric Fistula", "05-23", "An injury of childbirth that can be prevented and repaired.", "women", "", "United Nations", "https://www.un.org/en/observances/end-fistula-day"],
  ["tobacco", "World No Tobacco Day", "05-31", "Life without tobacco and nicotine.", "public-health", "", "WHO", "https://www.who.int/campaigns/world-no-tobacco-day"],
  ["environment", "World Environment Day", "06-05", "Air, water, waste and a planet that keeps people well.", "climate", "", "United Nations", "https://www.worldenvironmentday.global/"],
  ["blood", "World Blood Donor Day", "06-14", "Thanking donors, and finding new ones.", "public-health", "", "WHO", "https://www.who.int/campaigns/world-blood-donor-day"],
  ["sickle", "World Sickle Cell Day", "06-19", "Early testing and lifelong care for sickle cell disease.", "children", "", "United Nations", "https://www.un.org/en/observances/sickle-cell-day"],
  ["drugs", "Day Against Drug Abuse", "06-26", "Prevention, treatment and recovery.", "mental-health", "", "United Nations", "https://www.un.org/en/observances/end-drug-abuse-day"],
  ["hepatitis", "World Hepatitis Day", "07-28", "Testing, vaccination and treatment of viral hepatitis.", "infection", "", "WHO", "https://www.who.int/campaigns/world-hepatitis-day"],
  ["breastfeeding", "World Breastfeeding Week", "08-01", "Support for mothers in the first months. It runs to 7 August.", "women", "", "WABA", "https://worldbreastfeedingweek.org/"],
  ["humanitarian", "World Humanitarian Day", "08-19", "Aid and health workers who work where others leave.", "leadership", "", "United Nations", "https://www.un.org/en/observances/humanitarian-day"],
  ["suicide", "World Suicide Prevention Day", "09-10", "How to notice, ask and stay with someone.", "mental-health", "", "IASP", "https://www.iasp.info/wspd/"],
  ["sepsis", "World Sepsis Day", "09-13", "Recognising sepsis in time.", "infection", "sepsis", "Global Sepsis Alliance", "https://www.worldsepsisday.org/"],
  ["safety", "World Patient Safety Day", "09-17", "Care that does not cause harm.", "education", "", "WHO", "https://www.who.int/campaigns/world-patient-safety-day"],
  ["alzheimer", "World Alzheimer's Day", "09-21", "Memory, dementia and the people who care.", "mental-health", "", "Alzheimer's Disease International", "https://www.alzint.org/"],
  ["pharmacists", "World Pharmacists Day", "09-25", "What pharmacists do for health.", "leadership", "", "FIP", "https://www.fip.org/"],
  ["rabies", "World Rabies Day", "09-28", "Dog vaccination, wound washing and vaccine after a bite.", "infection", "rabies", "Global Alliance for Rabies Control", "https://rabiesalliance.org/world-rabies-day"],
  ["heart", "World Heart Day", "09-29", "Protecting the heart, at every age.", "public-health", "", "World Heart Federation", "https://world-heart-federation.org/world-heart-day/"],
  ["breast", "Breast Cancer Awareness Month", "10-01", "All of October: knowing the signs and finding it early.", "cancer", "breast-cancer", "WHO", "https://www.who.int/health-topics/breast-cancer"],
  ["mental", "World Mental Health Day", "10-10", "Mental health is part of health, for students too.", "mental-health", "", "World Federation for Mental Health", "https://www.who.int/campaigns/world-mental-health-day"],
  ["sight", "World Sight Day", "2nd Thursday 10", "Preventing blindness that need not happen.", "public-health", "", "IAPB", "https://www.iapb.org/world-sight-day/"],
  ["handwashing", "Global Handwashing Day", "10-15", "Soap, water and fewer infections.", "infection", "", "Global Handwashing Partnership", "https://globalhandwashing.org/"],
  ["polio", "World Polio Day", "10-24", "The last steps to end polio.", "infection", "poliomyelitis", "Rotary and partners", "https://www.endpolio.org/world-polio-day"],
  ["stroke", "World Stroke Day", "10-29", "Every minute counts: signs and first steps.", "public-health", "stroke", "World Stroke Organization", "https://www.world-stroke.org/world-stroke-day-campaign"],
  ["pneumonia", "World Pneumonia Day", "11-12", "A leading killer of small children that can be prevented.", "children", "pneumonia", "Every Breath Counts", "https://stoppneumonia.org/"],
  ["diabetes", "World Diabetes Day", "11-14", "Living well with diabetes, and preventing it.", "public-health", "", "International Diabetes Federation", "https://worlddiabetesday.org/"],
  ["prematurity", "World Prematurity Day", "11-17", "Care for babies born too soon.", "children", "", "Partners worldwide", "https://www.who.int/campaigns/world-prematurity-day"],
  ["amr", "World AMR Awareness Week", "11-18", "Keeping antibiotics working. It runs to 24 November.", "infection", "", "WHO", "https://www.who.int/campaigns/world-amr-awareness-week"],
  ["aids", "World AIDS Day", "12-01", "Remembering, testing, treating and preventing HIV.", "infection", "", "UNAIDS and WHO", "https://www.who.int/campaigns/world-aids-day"],
  ["disability", "Day of Persons with Disabilities", "12-03", "Health services that work for everyone.", "public-health", "", "United Nations", "https://www.un.org/en/observances/day-of-persons-with-disabilities"],
  ["uhc", "Universal Health Coverage Day", "12-12", "Care for all, without money troubles.", "public-health", "", "United Nations", "https://www.un.org/en/observances/universal-health-coverage-day"],
  ["epidemic", "Day of Epidemic Preparedness", "12-27", "Being ready for the next outbreak, from Ebola to influenza.", "infection", "", "United Nations", "https://www.un.org/en/observances/epidemic-preparedness-day"],
].map(([id, name, date, about, topic, study, by, url]) => ({ id, name, date, about, topic, study, by, url }));

const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** The day in one year, as YYYY-MM-DD. */
export function dayIn(date, year) {
  const m = /^(\d)(?:st|nd|rd|th) (\w+) (\d\d)$/.exec(date); if (!m) return `${year}-${date}`;
  const first = new Date(Date.UTC(year, Number(m[3]) - 1, 1)).getUTCDay();
  return `${year}-${m[3]}-${String(1 + ((WEEK.indexOf(m[2]) - first + 7) % 7) + (Number(m[1]) - 1) * 7).padStart(2, "0")}`;
}
/** The days still to come, soonest first: one full year from today. */
export function comingDays(today, count = HEALTH_DAYS.length) {
  const year = Number(today.slice(0, 4));
  return HEALTH_DAYS.map((d) => { const now = dayIn(d.date, year); return { ...d, on: now >= today ? now : dayIn(d.date, year + 1) }; }).sort((a, b) => a.on.localeCompare(b.on)).slice(0, count);
}
