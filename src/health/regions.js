// The counties, states and provinces of the countries most readers come from, and how to find out which of them a report says an illness is in.
// A name with a star is also an ordinary word or another place ("Georgia", "Central"), so it counts only with its kind behind it: "Rivers State".
import { KNOWN } from "./outbreaks.js";
import { MALARIA_COUNTIES, YELLOW_COUNTIES } from "./vaccines.js";

const R = {
  KE: ["county", "counties", "Baringo|Bomet|Bungoma|Busia|Elgeyo Marakwet|Embu|Garissa|Homa Bay|Isiolo|Kajiado|Kakamega|Kericho|Kiambu|Kilifi|Kirinyaga|Kisii|Kisumu|Kitui|Kwale|Laikipia|Lamu|Machakos|Makueni|Mandera|Marsabit|Meru|Migori|Mombasa|Murang'a|Nairobi|Nakuru|Nandi|Narok|Nyamira|Nyandarua|Nyeri|Samburu|Siaya|Taita Taveta|Tana River|Tharaka Nithi|Trans Nzoia|Turkana|Uasin Gishu|Vihiga|Wajir|West Pokot"],
  TZ: ["region", "regions", "Arusha|Dar es Salaam|Dodoma|Geita|Iringa|Kagera|Katavi|Kigoma|Kilimanjaro|Lindi|Manyara|Mara*|Mbeya|Morogoro|Mtwara|Mwanza|Njombe|Pwani|Rukwa|Ruvuma|Shinyanga|Simiyu|Singida|Songwe|Tabora|Tanga|Zanzibar"],
  UG: ["district", "districts", "Arua|Bundibugyo|Bushenyi|Gulu|Hoima|Iganga|Jinja|Kabale|Kampala|Kasese|Kitgum|Kyegegwa|Lira|Luwero|Masaka|Masindi|Mbale|Mbarara|Mityana|Moroto|Mubende|Mukono|Nakasongola|Ntungamo|Soroti|Tororo|Wakiso"],
  NG: ["state", "states", "Abia|Adamawa|Akwa Ibom|Anambra|Bauchi|Bayelsa|Benue|Borno|Cross River|Delta*|Ebonyi|Edo*|Ekiti|Enugu|Abuja|Gombe|Imo*|Jigawa|Kaduna|Kano|Katsina|Kebbi|Kogi|Kwara|Lagos|Nasarawa|Niger*|Ogun|Ondo|Osun|Oyo|Plateau*|Rivers*|Sokoto|Taraba|Yobe|Zamfara"],
  GH: ["region", "regions", "Ahafo|Ashanti|Bono|Bono East|Central*|Eastern*|Greater Accra|North East*|Northern*|Oti*|Savannah*|Upper East|Upper West|Volta*|Western*|Western North"],
  ZA: ["province", "provinces", "Eastern Cape|Free State|Gauteng|KwaZulu-Natal|Limpopo|Mpumalanga|North West*|Northern Cape|Western Cape"],
  AU: ["state", "states", "Australian Capital Territory|New South Wales|Northern Territory|Queensland|South Australia|Tasmania|Victoria*|Western Australia"],
  CA: ["province", "provinces", "Alberta|British Columbia|Manitoba|New Brunswick|Newfoundland and Labrador|Nova Scotia|Ontario|Prince Edward Island|Quebec|Saskatchewan|Yukon|Nunavut|Northwest Territories"],
  GB: ["nation", "nations", "England|Scotland|Wales|Northern Ireland"],
  IN: ["state", "states", "Andhra Pradesh|Arunachal Pradesh|Assam|Bihar|Chhattisgarh|Delhi|Goa|Gujarat|Haryana|Himachal Pradesh|Jharkhand|Karnataka|Kerala|Madhya Pradesh|Maharashtra|Manipur|Meghalaya|Mizoram|Nagaland|Odisha|Punjab|Rajasthan|Sikkim|Tamil Nadu|Telangana|Tripura|Uttar Pradesh|Uttarakhand|West Bengal"],
  US: ["state", "states", "Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia*|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington*|West Virginia|Wisconsin|Wyoming"],
};
/** { one, many, names } of a country's counties or states; null for a country without a list here. */
export function regionsOf(id) { const r = R[id]; return r ? { one: r[0], many: r[1], names: r[2].split("|").map((n) => n.replace("*", "")).sort() } : null; }

const loose = (n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[ -]/g, "[\\s\u2011-]").replace(/'/g, "['\u2019]");
const FINDERS = Object.fromEntries(Object.entries(R).map(([id, [one, many, list]]) => [id, list.split("|").map((raw) => { const name = raw.replace("*", ""), kind = raw.endsWith("*") ? `\\s(?:${one}|${many})\\b` : "(?![\\w])"; return { name, re: new RegExp(`(?<![\\w])${loose(name)}${kind}`, raw.endsWith("*") ? "i" : "") }; }).sort((a, b) => b.name.length - a.name.length)]));
/** The regions of a country that a text names. "West Virginia" is not Virginia. */
export function regionsNamed(text, id) {
  let rest = String(text); const got = [];
  for (const { name, re } of FINDERS[id] ?? []) { if (!re.test(rest)) continue; got.push(name); rest = rest.replace(new RegExp(re.source, re.flags + "g"), " \u0000 "); }
  return got.sort();
}

const LOCAL = [
  { id: "malaria", find: /malaria/i, name: ["Malaria"], topic: "malaria" }, { id: "typhoid", find: /typhoid/i, name: ["Typhoid fever"], topic: "typhoid-fever" }, { id: "anthrax", find: /anthrax/i, name: ["Anthrax"], topic: "anthrax" },
  { id: "rabies", find: /rabies/i, name: ["Rabies"], topic: "rabies" }, { id: "kala-azar", find: /kala[\s\u2011-]?azar|visceral leishmaniasis/i, name: ["Kala-azar"], topic: "visceral-leishmaniasis" },
  { id: "diphtheria", find: /diphtheria/i, name: ["Diphtheria"], topic: "diphtheria" }, { id: "whooping-cough", find: /whooping cough|pertussis/i, name: ["Whooping cough"], topic: "pertussis" },
];
const ILL = [...KNOWN, ...LOCAL];
const CASES = /\b(cases?|outbreaks?|confirmed|deaths?|died|dead|infected|infections?|admitted|admissions|spread(ing)?|epidemic|killed|patients)\b/i;
const OVER = /\b(is|are|now|officially|declared) over\b|\b(has|have) ended\b|\bdeclare[sd]? (the )?end\b|\bend of (the |its |an? )?([a-z-]+ ){0,3}(outbreak|epidemic)\b/i;
const QUIET = /\b(no (new |confirmed |further )?(cases?|deaths?|outbreaks?)|is over|has ended|declared (the )?end|eliminat|eradicat|trained|funding|spoke|hospitals? in|laborator(y|ies) in|(first|launched|started|began) (in|giving)|vaccination began)\b/i;
const plain = (html) => String(html ?? "").replace(/<\/(p|li|h\d|td|tr)>/gi, ". ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&#0?39;|&rsquo;/g, "'").replace(/\s+/g, " ");
/** Which illness a report is about, and the regions in which it says people are ill. A region counts only when a sentence about cases names it. */
export function alertOf(story, id) {
  const ill = ILL.find((k) => k.find.test(story.title)); if (!ill || !R[id]) return null;
  const got = new Set();
  for (const s of [story.title, ...plain(story.content).split(/(?<=[.!?;])\s+/)]) if (CASES.test(s) && !QUIET.test(s)) { const other = ILL.find((k) => k !== ill && k.find.test(s)); if (other && !ill.find.test(s)) continue; regionsNamed(s, id).forEach((n) => got.add(n)); }
  // a list of nearly every region says nothing about where to be careful
  return got.size && got.size <= 12 ? { id: ill.id, name: ill.name[0], topic: ill.topic, regions: [...got].sort() } : null;
}
/** One entry for each illness, the newest report first, with every region its reports name. */
export function alertsFrom(stories, id) {
  const by = new Map(), closed = new Set();
  for (const s of [...stories].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))) {
    // a report that an outbreak has ended closes it, together with every older report of the same illness
    if (OVER.test(s.title)) { const ill = ILL.find((k) => k.find.test(s.title)); if (ill && !by.has(ill.id)) closed.add(ill.id); continue; }
    const a = alertOf(s, id); if (!a || closed.has(a.id)) continue;
    const had = by.get(a.id);
    if (had) had.regions = [...new Set([...had.regions, ...a.regions])].sort(); else by.set(a.id, { ...a, title: s.title, to: `/news/${s.slug}`, at: s.created_at });
  }
  return [...by.values()];
}
/** What is always a risk in a region, whatever the news says. Kenya: the counties where the Ministry of Health gives these vaccines. */
export function standingIn(id, region) {
  if (id !== "KE") return [];
  return [MALARIA_COUNTIES.includes(region) && { id: "malaria", name: "Malaria", topic: "malaria", why: "Malaria is common here all year, so children get the malaria vaccine." }, YELLOW_COUNTIES.includes(region) && { id: "yellow-fever", name: "Yellow fever", topic: "yellow-fever", why: "Yellow fever vaccine is part of the child's schedule here." }].filter(Boolean);
}
