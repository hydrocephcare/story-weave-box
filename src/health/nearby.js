// Outbreaks seen from where the reader is: their own country first, then the countries of the same region, then the rest of the world.
import { REGIONS, placeNamed, placesIn } from "../lib/world.js";

/** Who reports outbreaks in a country, or for its region. */
const NATIONAL = {
  Kenya: ["Ministry of Health, Kenya", "https://www.health.go.ke/"], Nigeria: ["Nigeria Centre for Disease Control", "https://ncdc.gov.ng/"], "South Africa": ["National Institute for Communicable Diseases", "https://www.nicd.ac.za/"], Ghana: ["Ghana Health Service", "https://ghs.gov.gh/"],
  Ethiopia: ["Ethiopian Public Health Institute", "https://ephi.gov.et/"], Rwanda: ["Rwanda Biomedical Centre", "https://rbc.gov.rw/"], Zambia: ["Ministry of Health, Zambia", "https://www.moh.gov.zm/"], "United States": ["CDC", "https://www.cdc.gov/outbreaks/"],
  "United Kingdom": ["UK Health Security Agency", "https://www.gov.uk/government/organisations/uk-health-security-agency"], Ireland: ["Health Service Executive", "https://www.hse.ie/"], India: ["National Centre for Disease Control", "https://ncdc.mohfw.gov.in/"], Pakistan: ["National Institute of Health", "https://www.nih.org.pk/"],
  Singapore: ["Communicable Diseases Agency", "https://www.cda.gov.sg/"], Philippines: ["Department of Health", "https://doh.gov.ph/"],
};
const REGIONAL = { africa: ["Africa CDC", "https://africacdc.org/disease-outbreak/"], americas: ["Pan American Health Organization", "https://www.paho.org/en/epidemiological-alerts-and-updates"], europe: ["European Centre for Disease Prevention and Control", "https://www.ecdc.europa.eu/en/threats-and-outbreaks"] };
const WORLD = ["World Health Organization", "https://www.who.int/emergencies/disease-outbreak-news"];
/** { name, url } of the authority that reports for a country. */
export function authorityOf(country) { const p = placeNamed(country), [name, url] = NATIONAL[p?.name] ?? REGIONAL[p?.region] ?? WORLD; return { name, url }; }

/** Every outbreak with how near it is: 0 in the reader's country, 1 in the same region, 2 elsewhere. `where` names the places, the nearest first. */
export function nearby(outbreaks, country) {
  const here = placeNamed(country);
  return outbreaks.map((o) => {
    const at = placesIn(o.reports.map((r) => r.title).join(". ")), ring = (p) => (here && p.name === here.name ? 0 : here && p.region === here.region ? 1 : 2);
    const where = [...at].sort((a, b) => ring(a) - ring(b));
    return { ...o, ring: where.length ? ring(where[0]) : 2, where: where.map((p) => p.name) };
  }).sort((a, b) => a.ring - b.ring || Date.parse(b.at) - Date.parse(a.at));
}
export const RINGS = (country) => { const p = placeNamed(country), r = p && REGIONS[p.region]; return [p ? `In ${p.name}` : "", r ? `Elsewhere in ${/^(Americas|Middle East)$/.test(r) ? `the ${r}` : r}` : "", "Around the world"]; };
