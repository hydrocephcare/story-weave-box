// Gives a better first picture to articles whose picture has nothing to do with them. A few in every run of the news desk, so the search service is never pressed.
import { pathToFileURL } from "node:url";
import { findPictures } from "./pictures.mjs";
import { maintenanceRequest } from "../topics/maintenance-client.mjs";

/** What an article is about, what its picture must name, and what to search for. */
const SUBJECTS = [
  [/trachoma/i, /trachoma(?!.*(?:flower|brevi))/i, ["trachoma patient eye", "trachoma"]],
  [/stunting|wasting|malnutrition/i, /malnu|muac|nutrition|feeding|weigh/i, ["child malnutrition MUAC", "malnutrition"]],
  [/road injur|road crash|road accident/i, /road|crash|motorcycle|traffic|ambulance|helmet/i, ["motorcycle helmet Kenya", "road traffic Nairobi", "traffic crash"]],
  [/pneumonia/i, /pneumonia|x-?ray|lung/i, ["pneumonia chest X-ray"]],
  [/obesity|overweight/i, /obes|overweight|waist|scale|weigh/i, ["obesity waist", "obesity"]],
  [/epilep|seizure/i, /eeg|encephalogra|seizure/i, ["electroencephalography EEG", "EEG cap"]],
  [/breast cancer/i, /mammogra|breast(?!.*gala)/i, ["mammography", "breast cancer screening"]],
  [/c.section|caesarean|cesarean/i, /c(?:ae|e)sar/i, ["caesarean section operation"]],
  [/snake ?bite/i, /adder|snake(?!bite.deaths)|cobra|mamba|antivenom|bitis/i, ["puff adder Bitis arietans"]],
  [/high blood pressure|hypertension/i, /blood.pressure|sphygmo/i, ["blood pressure measurement"]],
  [/heart disease|heartbeat|heart attack/i, /heart|cardi|electrocard|ecg/i, ["electrocardiogram recording", "electrocardiography"]],
  [/cervical cancer|\bhpv\b/i, /cerv|hpv|papillom/i, ["cervical cancer screening", "HPV vaccine"]],
  [/h(?:a)?emodialysis|dialysis|kidney/i, /dialysis|kidney/i, ["hemodialysis machine", "dialysis"]],
  [/liver disease|cirrhosis/i, /liver|cirrhosis|hepat/i, ["liver cirrhosis", "liver ultrasound"]],
  [/blood (?:shortage|donor|donation)/i, /blood.don|donor|blood.bag/i, ["blood donation", "blood donor"]],
  [/stroke/i, /stroke|brain|optic|retina|eye/i, ["brain MRI stroke", "ischemic stroke CT"]],
  [/pharmac|medicines regulation/i, /pharmac|medicine|tablet|drug/i, ["pharmacy medicines shelves", "pharmacist"]],
  [/kenyatta national hospital|\bknh\b/i, /kenyatta/i, ["Kenyatta National Hospital"]],
  [/refugee/i, /refugee|camp|darfur|sudan/i, ["refugee camp Sudan"]],
];
/** Pictures that fit no health article at all. */
const NOWHERE = /construction_in|state_of_indiana|marriage|gala_ball|flower|keeps_airmen|careflight/i;
const nameIn = (url) => { try { return decodeURIComponent(url).split("/").pop(); } catch { return url; } };

/** The articles that need another picture: { slug, own } when one of their own fits better, { slug, search, must } otherwise. */
export function weakPictures(reports) {
  const out = [];
  for (const r of reports) {
    if (!r.pictures?.length) continue;
    const [first, ...rest] = r.pictures, s = SUBJECTS.find(([about]) => about.test(r.title));
    if (s ? s[1].test(nameIn(first)) : !NOWHERE.test(nameIn(first))) continue;
    const own = s && rest.find((u) => s[1].test(nameIn(u)));
    out.push(own ? { slug: r.slug, own } : { slug: r.slug, search: s ? s[2] : ["hospital Kenya", "health clinic Kenya"], must: s?.[1] });
  }
  return out;
}

export async function repicture({ ask = maintenanceRequest, find = findPictures, most = 4, note = console.log } = {}) {
  const { reports = [], pictures = [] } = await ask("news-known");
  const used = new Set(pictures), weak = weakPictures(reports), start = weak.length > most ? new Date().getUTCHours() % weak.length : 0;
  let done = 0;
  // a different place in the list every time, so that one article without a picture does not hold the others back
  for (const w of [...weak.slice(start), ...weak.slice(0, start)].slice(0, most)) {
    const found = w.own ? [{ url: w.own }] : await find(w.search, used), picture = found.find((p) => w.own || !w.must || w.must.test(`${nameIn(p.url)} ${p.caption}`));
    if (!picture) { note(`- No better picture yet for ${w.slug}`); continue; }
    const r = await ask("news-picture", { slug: w.slug, picture }).catch((e) => ({ error: String(e.message).slice(0, 120) }));
    if (r.saved) done++;
    note(r.saved ? `New picture for ${w.slug}` : `- ${w.slug}: ${r.error || r.skipped}`);
  }
  note(`${weak.length} articles need a better picture, ${done} got one.`);
  return done;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await repicture();
