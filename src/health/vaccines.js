// Kenya National Immunization Schedule 2025, Ministry of Health. at: [weeks, months] after birth. [English, Kiswahili]
export const VISITS = [
  { id: "birth", age: ["At birth", "Kuzaliwa"], at: [0, 0], give: [["BCG", "Tuberculosis", "Kifua kikuu"], ["Polio drops (OPV)", "Polio", "Polio"]] },
  { id: "w6", age: ["6 weeks", "Wiki 6"], at: [6, 0], give: [["Polio drops (OPV)", "Polio", "Polio"], ["Pentavalent 1", "Diphtheria, whooping cough, tetanus, hepatitis B and Hib", "Dondakoo, kifaduro, pepopunda, homa ya ini B na Hib"], ["PCV10 1", "Pneumonia", "Nimonia"], ["Rotavirus 1", "Severe diarrhoea", "Kuharisha kukali"]] },
  { id: "w10", age: ["10 weeks", "Wiki 10"], at: [10, 0], give: [["Polio drops (OPV)", "Polio", "Polio"], ["Pentavalent 2", "Diphtheria, whooping cough, tetanus, hepatitis B and Hib", "Dondakoo, kifaduro, pepopunda, homa ya ini B na Hib"], ["PCV10 2", "Pneumonia", "Nimonia"], ["Rotavirus 2", "Severe diarrhoea", "Kuharisha kukali"]] },
  { id: "w14", age: ["14 weeks", "Wiki 14"], at: [14, 0], give: [["Polio drops (OPV)", "Polio", "Polio"], ["Polio injection (IPV) 1", "Polio", "Polio"], ["Pentavalent 3", "Diphtheria, whooping cough, tetanus, hepatitis B and Hib", "Dondakoo, kifaduro, pepopunda, homa ya ini B na Hib"], ["PCV10 3", "Pneumonia", "Nimonia"], ["Rotavirus 3", "Severe diarrhoea", "Kuharisha kukali"]] },
  { id: "m6", age: ["6 months", "Miezi 6"], at: [0, 6], give: [["Vitamin A", "Helps the body fight infection. Again every 6 months until 5 years", "Husaidia mwili kupambana na maambukizi. Tena kila miezi 6 hadi miaka 5"], ["Malaria 1", "Malaria", "Malaria", "malaria"]] },
  { id: "m7", age: ["7 months", "Miezi 7"], at: [0, 7], give: [["Malaria 2", "Malaria", "Malaria", "malaria"]] },
  { id: "m9", age: ["9 months", "Miezi 9"], at: [0, 9], give: [["Measles and rubella (MR) 1", "Measles and rubella", "Surua na rubela"], ["Polio injection (IPV) 2", "Polio", "Polio"], ["Typhoid (TCV)", "Typhoid", "Homa ya matumbo"], ["Malaria 3", "Malaria", "Malaria", "malaria"], ["Yellow fever", "Yellow fever", "Homa ya manjano", "yellow"]] },
  { id: "m18", age: ["18 months", "Miezi 18"], at: [0, 18], give: [["Measles and rubella (MR) 2", "Measles and rubella", "Surua na rubela"]] },
  { id: "m24", age: ["2 years", "Miaka 2"], at: [0, 24], give: [["Malaria 4", "Malaria", "Malaria", "malaria"]] },
  { id: "y10", age: ["10 years, girls", "Miaka 10, wasichana"], at: [0, 120], give: [["HPV, one dose", "Cancer of the cervix", "Saratani ya mlango wa kizazi"]] },
];
// What WHO recommends for every child. Countries choose their own ages and add vaccines, so the national schedule always comes first.
const FIVE = ["Five-in-one (DTP, hepatitis B, Hib)", "Diphtheria, tetanus, whooping cough, hepatitis B and Hib", "Dondakoo, pepopunda, kifaduro, homa ya ini B na Hib"], POLIO = ["Polio", "Polio", "Polio"], PCV = ["Pneumococcal (PCV)", "Pneumonia, meningitis and ear infections", "Nimonia, uti wa mgongo na maambukizi ya sikio"], ROTA = ["Rotavirus", "Severe diarrhoea", "Kuhara sana"];
export const WHO_VISITS = [
  { id: "birth", age: ["At birth", "Kuzaliwa"], at: [0, 0], give: [["Hepatitis B, first dose", "Hepatitis B passed from mother to baby", "Homa ya ini B kutoka kwa mama"], ["BCG, where tuberculosis is common", "Severe tuberculosis in children", "Kifua kikuu kikali kwa watoto"]] },
  { id: "w6", age: ["6 weeks", "Wiki 6"], at: [6, 0], give: [FIVE, POLIO, PCV, ROTA] },
  { id: "w10", age: ["10 weeks", "Wiki 10"], at: [10, 0], give: [FIVE, POLIO, PCV, ROTA] },
  { id: "w14", age: ["14 weeks", "Wiki 14"], at: [14, 0], give: [FIVE, POLIO, PCV] },
  { id: "m9", age: ["9 to 12 months", "Miezi 9 hadi 12"], at: [0, 9], give: [["Measles and rubella, first dose", "Measles and rubella", "Surua na rubela"]] },
  { id: "m18", age: ["15 to 18 months", "Miezi 15 hadi 18"], at: [0, 15], give: [["Measles and rubella, second dose", "Measles and rubella", "Surua na rubela"], ["DTP, first booster", "Diphtheria, tetanus and whooping cough", "Dondakoo, pepopunda na kifaduro"]] },
  { id: "y4", age: ["4 to 7 years", "Miaka 4 hadi 7"], at: [0, 48], give: [["Tetanus and diphtheria, second booster", "Tetanus and diphtheria", "Pepopunda na dondakoo"]] },
  { id: "y9", age: ["9 to 14 years", "Miaka 9 hadi 14"], at: [0, 108], give: [["HPV, for girls", "Cancer of the cervix", "Saratani ya mlango wa kizazi"], ["Tetanus and diphtheria, third booster", "Tetanus and diphtheria", "Pepopunda na dondakoo"]] },
];
export const MALARIA_COUNTIES = ["Bungoma", "Busia", "Homa Bay", "Kakamega", "Kisumu", "Migori", "Siaya", "Vihiga"];
export const YELLOW_COUNTIES = ["Baringo", "Elgeyo Marakwet", "Turkana", "West Pokot"];

/** The day of a visit. Months are counted on the calendar; a day that a month does not have becomes its last day. */
export function visitDay(born, [weeks, months]) {
  const [y, m, d] = born.split("-").map(Number);
  if (weeks) return new Date(Date.UTC(y, m - 1, d + weeks * 7)).toISOString().slice(0, 10);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}
/** The visits of one child, with only the vaccines given in the county. */
export function plan(born, county, today, visits = VISITS) {
  const area = MALARIA_COUNTIES.includes(county) ? "malaria" : YELLOW_COUNTIES.includes(county) ? "yellow" : "";
  return visits.map((v) => ({ ...v, day: visitDay(born, v.at), give: v.give.filter((g) => !g[3] || g[3] === area) })).filter((v) => v.give.length).map((v) => ({ ...v, past: v.day < today }));
}
const text = (s) => String(s).replace(/[\\;,]/g, (c) => `\\${c}`);
/** A calendar file with one day for each visit to come, and a reminder the day before. */
export const calendar = (visits, name) => ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//OmpathStudy//Vaccines//EN", ...visits.filter((v) => !v.past).flatMap((v) => ["BEGIN:VEVENT", `UID:${v.id}-${v.day}@ompathstudy.com`, `DTSTAMP:${v.day.replace(/-/g, "")}T060000Z`, `DTSTART;VALUE=DATE:${v.day.replace(/-/g, "")}`, `SUMMARY:${text(`${name}: ${v.age[0]}`)}`, `DESCRIPTION:${text(v.give.map((g) => g[0]).join(", "))}`, "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:Vaccines tomorrow", "END:VALARM", "END:VEVENT"]), "END:VCALENDAR", ""].join("\r\n");
