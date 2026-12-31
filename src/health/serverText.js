// The health pages as search engines receive them: the same text a reader sees, without the app.
import { FIRST_AID } from "./firstAid.js";
import { SYMPTOMS } from "./triage.js";
import { MEDICINES, knownDanger } from "./medicines.js";
import { HEALTH_PAGES } from "./pages.js";
import { CONSULTANT } from "./contact.js";
import { CHECKS } from "./wellbeing.js";
import { VISITS, WHO_VISITS, MALARIA_COUNTIES, YELLOW_COUNTIES } from "./vaccines.js";
import { BRING, REASONS } from "./visit.js";
import { KNOWN } from "./outbreaks.js";
import { LABS, LAB_GROUPS, rangeText } from "./labs.js";
import { POLICY } from "./policy.js";
import { addressOf } from "../lib/hosts.js";
import { COUNTRIES, FIND_LISTENER, LISTENERS, countryOf } from "./countries.js";

const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ul = (l) => `<ul>${l.map((x) => `<li>${x}</li>`).join("")}</ul>`, both = (x) => esc(x[0]);
const link = (to, t) => `<a href="${to}">${esc(t)}</a>`;
const at = (path) => addressOf(path);
const talk = `<h2>Someone to talk to</h2>${ul(Object.entries(LISTENERS).map(([id, [name, , shown]]) => `${esc(countryOf(id).name)}: ${esc(name)}, ${esc(shown)}`))}<p><a href="${FIND_LISTENER}">Free helplines in other countries</a></p>`;
const visits = (list) => `<table><thead><tr><th>Age</th><th>Vaccines</th><th>Protects against</th></tr></thead><tbody>${list.map((v) => `<tr><td>${both(v.age)}</td><td>${v.give.map((g) => esc(g[0])).join(", ")}</td><td>${[...new Set(v.give.map((g) => esc(g[1])))].join("; ")}</td></tr>`).join("")}</tbody></table>`;

/** { html, schema } for a health page, or null. */
export function healthText(path, outbreaks = []) {
  const also = `<h2>More for your health</h2>${ul(HEALTH_PAGES.filter((p) => p.to !== path).map((p) => `${link(p.to, p.name[0])}: ${esc(p.short[0])}`))}`;
  if (path === "/health") return { html: `<h2>What is bothering you?</h2>${ul(SYMPTOMS.map((s) => link(`/symptom-checker?for=${s.id}`, s.name[0])))}<h2>First aid</h2>${ul(FIRST_AID.map((f) => link(`/first-aid#${f.id}`, f.name[0])))}${also}` };
  if (path === "/first-aid") return { html: FIRST_AID.map((f) => `<section><h2>${both(f.name)}</h2><ol>${f.steps.map((s) => `<li>${esc(s[0])}</li>`).join("")}</ol><p><strong>Never</strong></p>${ul(f.stop.map((s) => esc(s[0])))}</section>`).join("") + also,
    schema: FIRST_AID.map((f) => ({ "@context": "https://schema.org", "@type": "HowTo", name: `First aid: ${f.name[0]}`, step: f.steps.map((s, i) => ({ "@type": "HowToStep", position: i + 1, text: s[0] })) })) };
  if (path === "/symptom-checker") return { html: SYMPTOMS.map((s) => `<section><h2>${both(s.name)}</h2><h3>Go to hospital now if there is</h3>${ul(s.now.map((x) => esc(x[0])))}<h3>See a health worker today if</h3>${ul(s.today.map((x) => esc(x[0])))}<h3>What often causes it</h3>${ul(s.causes.map((x) => esc(x[0])))}<h3>What helps</h3>${ul(s.home.map((x) => esc(x[0])))}</section>`).join("") + also };
  if (path === "/medicines") return { html: `<h2>All medicines</h2>${ul(MEDICINES.map((m) => `${link(`/medicines/${m.slug}`, m.name)}: ${esc(m.use)}`))}${also}` };
  if (path === "/get-help") return { html: `<h2>Emergency numbers by country</h2><table><thead><tr><th>Country</th><th>Ambulance</th><th>Police</th></tr></thead><tbody>${COUNTRIES.map((c) => `<tr><td>${esc(c.name)}</td><td>${c.ambulance}</td><td>${c.police}</td></tr>`).join("")}</tbody></table><p>In most other countries 112 works from a mobile phone.</p>${talk}<h2>Student consultant</h2><p>A medical student who can explain what you read and tell you where to get care: ${CONSULTANT.shown} (call or WhatsApp). Not a doctor.</p>${also}` };
  if (path === "/health-calculators") return { html: `<h2>Calculators</h2>${ul(["Body mass index (BMI) and healthy weight for your height", "What your blood pressure reading means", "What your blood sugar level means, in mmol/L and mg/dL", "Due date and weeks of pregnancy", "Next period and fertile days", "Heart rate for exercise", "Daily energy need"].map(esc))}<h2>Healthy limits for adults</h2>${ul(["BMI: 18.5 to 24.9", "Blood pressure: below 120/80 is normal; 140/90 or more is high", "Fasting blood sugar: 4.0 to 6.0 mmol/L is normal; 7.0 or more is in the range of diabetes"].map(esc))}${also}` };
  if (path === "/wellbeing") return { html: CHECKS.map((c) => `<h2>${esc(c.name[0])} (${c.tool})</h2><ol>${c.ask.map((q) => `<li>${esc(q[0])}</li>`).join("")}</ol>`).join("") + `${talk}${also}` };
  if (path === "/vaccines") return { html: `<h2>Vaccines WHO recommends for every child</h2>${visits(WHO_VISITS)}<p>Every country sets its own ages and may add vaccines.</p><h2>Kenya National Immunization Schedule 2025</h2>${visits(VISITS)}<p>The malaria vaccine is given in ${MALARIA_COUNTIES.join(", ")}. Yellow fever vaccine is given in ${YELLOW_COUNTIES.join(", ")}. Source: Ministry of Health, Kenya.</p>${also}` };
  if (path === "/outbreaks") {
    const facts = (k) => `<p><strong>How it spreads:</strong> ${esc(k.spread[0])} <strong>Signs:</strong> ${esc(k.signs[0])} <strong>Stay safe:</strong> ${esc(k.safe[0])} ${link(`/topic/${k.topic}`, `More about ${k.name[0]}`)}</p>`, day = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    const now = new Set(outbreaks.map((o) => o.id));
    return { html: `${outbreaks.length ? `<h2>Reported by WHO in the last 90 days</h2>${outbreaks.map((o) => `<section><h3>${esc(o.name[0])}${o.places.length ? `: ${esc(o.places.join(", "))}` : ""}</h3><p>Last report: <time datetime="${o.at}">${day(o.at)}</time>. <a href="${esc(o.reports[0].url)}">${esc(o.reports[0].title)} (WHO)</a></p>${o.known ? facts(o.known) : ""}</section>`).join("")}` : ""}<h2>${outbreaks.length ? "Other outbreak diseases" : "Outbreak diseases"}</h2>${KNOWN.filter((k) => !now.has(k.id)).map((k) => `<h3>${both(k.name)}</h3>${facts(k)}`).join("")}${also}`,
      schema: outbreaks.length ? [{ "@context": "https://schema.org", "@type": "ItemList", name: "Outbreaks reported by WHO", itemListElement: outbreaks.map((o, i) => ({ "@type": "ListItem", position: i + 1, name: o.name[0], url: at(`/outbreaks#${o.id}`) })) }] : [] };
  }
  if (path === "/lab-results") {
    const range = (l) => (l.f.join() === l.m.join() ? rangeText(l.f)[0] : `women ${rangeText(l.f)[0]}, men ${rangeText(l.m)[0]}`);
    return { html: Object.entries(LAB_GROUPS).map(([g, n]) => `<h2>${both(n)}</h2>${LABS.filter((l) => l.group === g).map((l) => `<h3>${esc(l.name[0])}</h3><p>${esc(l.what[0])} Usual range for adults: ${esc(range(l))} ${esc(l.unit)}.${l.low ? ` <strong>Low:</strong> ${esc(l.low[0])}` : ""}${l.high ? ` <strong>High:</strong> ${esc(l.high[0])}` : ""}</p>`).join("")}`).join("") + also };
  }
  if (path === "/visit-plan") return { html: REASONS.map((r) => `<h2>${both(r.name)}</h2>${ul(r.ask.map((q) => esc(q[0])))}`).join("") + `<h2>Take with you</h2>${ul(BRING.map((b) => esc(b[0])))}${also}` };
  if (path === "/how-we-write") return { html: POLICY.map((s) => `<h2>${esc(s.h[0])}</h2>${s.p.map((p) => `<p>${esc(p[0])}</p>`).join("")}`).join("") + also };
  const m = MEDICINES.find((x) => path === `/medicines/${x.slug}`);
  if (!m) return null;
  const clash = MEDICINES.filter((o) => knownDanger(m, o));
  return { title: `${m.name}: Uses, Warnings and Interactions | OmpathStudy`, description: `${m.name}: used for ${m.use.toLowerCase()}. Warnings, side effects, pregnancy, and the medicines it should not be taken with.`,
    html: `<p>${esc(m.name)} is used for: ${esc(m.use.toLowerCase())}.${m.us !== m.name.toLowerCase() ? ` On US labels it is called ${esc(m.us)}.` : ""}</p>${clash.length ? `<h2>Dangerous with</h2>${ul(clash.map((o) => `${link(`/medicines/${o.slug}`, o.name)}: ${esc(knownDanger(m, o))}`))}` : ""}<h2>Other medicines of this kind</h2>${ul(MEDICINES.filter((o) => o.group === m.group && o !== m).slice(0, 12).map((o) => `${link(`/medicines/${o.slug}`, o.name)}: ${esc(o.use)}`))}${also}`,
    schema: [{ "@context": "https://schema.org", "@type": "Drug", name: m.name, ...(m.us !== m.name.toLowerCase() ? { alternateName: m.us } : {}), url: at(`${path}`), description: `Used for ${m.use.toLowerCase()}.` }, { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [["Medicines", at(`/medicines`)], [m.name, at(`${path}`)]].map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) }] };
}
export const HEALTH_PATHS = ["/health", "/symptom-checker", "/first-aid", "/medicines", "/health-calculators", "/lab-results", "/vaccines", "/outbreaks", "/visit-plan", "/wellbeing", "/get-help", "/how-we-write", ...MEDICINES.map((m) => `/medicines/${m.slug}`)];
