/** What a student can say about their studies, the same on the sign-up form and on the account page. */
export const COURSES = [
  "MBChB / MBBS / MD — Medicine & Surgery",
  "BDS — Dental Surgery",
  "Diploma — Dental Health / Community Oral Health",
  "BSc Nursing",
  "Diploma — Nursing",
  "BSc Midwifery",
  "BSc Clinical Medicine",
  "Diploma — Clinical Medicine",
  "BSc Pharmacy",
  "Diploma — Pharmaceutical Technology",
  "BSc Medical Laboratory Sciences",
  "BSc Radiography / Medical Imaging",
  "BSc Public Health",
  "BSc Physiotherapy",
  "BSc Occupational Therapy",
  "BSc Optometry",
  "BSc Nutrition & Dietetics",
  "BSc Biomedical Sciences",
  "Another health course",
  "A course outside health",
];
/** Saved as the year itself, or as nothing for people who are past it. */
export const STAGES: [string, string][] = [...[1, 2, 3, 4, 5, 6].map((y): [string, string] => [String(y), `Year ${y}`]), ["done", "Internship, postgraduate or qualified"]];
export const stageToYear = (stage: string): number | null => { const n = Number(stage); return n >= 1 && n <= 6 ? n : null; };

const CODES = "AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI CV KH CM CA CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HK HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG MK NO OM PK PW PS PA PG PY PE PH PL PT QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VE VN YE ZM ZW".split(" ");
let names: { code: string; name: string }[] | null = null;
/** Every country by its English name, A to Z. */
export function allCountries(): { code: string; name: string }[] {
  if (names) return names;
  let say = (c: string): string => c;
  try { const d = new Intl.DisplayNames(["en"], { type: "region" }); say = (c) => d.of(c) || c; } catch { /* an old browser shows the code */ }
  names = CODES.map((code) => ({ code, name: say(code) })).sort((a, b) => a.name.localeCompare(b.name));
  return names;
}
export const countryCalled = (code: string): string => allCountries().find((c) => c.code === code)?.name ?? "";

/** "  KENYATTA university " is kept as it was typed, only tidied; the well-known short names become the full one, so one place is one place. */
const FULL: Record<string, string> = { mku: "Mount Kenya University", "mount kenya": "Mount Kenya University", uon: "University of Nairobi", ku: "Kenyatta University", jkuat: "Jomo Kenyatta University of Agriculture and Technology", kemu: "Kenya Methodist University", kmtc: "Kenya Medical Training College", mmust: "Masinde Muliro University of Science and Technology", kcmc: "KCMC University", muhas: "Muhimbili University of Health and Allied Sciences", must: "Mbarara University of Science and Technology" };
export const tidyUniversity = (typed: string): string => { const t = typed.trim().replace(/\s+/g, " ").slice(0, 120); return FULL[t.toLowerCase()] ?? t; };
