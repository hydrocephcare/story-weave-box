// The health pages as search engines receive them: the same text a reader sees, without the app.
import { FIRST_AID } from "./firstAid.js";
import { conditionPage } from "./conditionPage.js";
import { CONDITION_PAGES, SIGN_GROUPS, TOGETHER_LIST, conditionPath, linked, symptomPage } from "./signPages.js";
import { SIGN_PAGES, calm } from "./think.js";
import { MED_FACTS, describeMedicine, medicineFaq, medicineTitle } from "./medFacts.js";
import { cardOf } from "./drugLink.js";
import { MEDICINES, knownDanger } from "./medicines.js";
import { HEALTH_PAGES } from "./pages.js";
import { CONSULTANT } from "./contact.js";
import { CHECKS } from "./wellbeing.js";
import { VISITS, WHO_VISITS, MALARIA_COUNTIES, YELLOW_COUNTIES } from "./vaccines.js";
import { BRING, REASONS } from "./visit.js";
import { KNOWN } from "./outbreaks.js";
import { LABS, LAB_GROUPS, rangeText } from "./labs.js";
import { POLICY } from "./policy.js";
import { CARE_FAQ } from "./careFaq.js";
import { NOTE_FAQ } from "./noteFaq.js";
import { SHORTHAND, SHORTHAND_GROUPS } from "./shorthand.js";
import { addressOf } from "../lib/hosts.js";
import { COUNTRIES, FIND_LISTENER, LISTENERS, countryOf } from "./countries.js";

const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ul = (l) => `<ul>${l.map((x) => `<li>${x}</li>`).join("")}</ul>`, both = (x) => esc(x[0]);
const link = (to, t) => `<a href="${to}">${esc(t)}</a>`;
const at = (path) => addressOf(path);
const talk = `<h2>Someone to talk to</h2>${ul(Object.entries(LISTENERS).map(([id, [name, , shown]]) => `${esc(countryOf(id).name)}: ${esc(name)}, ${esc(shown)}`))}<p><a href="${FIND_LISTENER}">Free helplines in other countries</a></p>`;
const visits = (list) => `<table><thead><tr><th>Age</th><th>Vaccines</th><th>Protects against</th></tr></thead><tbody>${list.map((v) => `<tr><td>${both(v.age)}</td><td>${v.give.map((g) => esc(g[0])).join(", ")}</td><td>${[...new Set(v.give.map((g) => esc(g[1])))].join("; ")}</td></tr>`).join("")}</tbody></table>`;

const crumbs = (list) => ({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [["Health", "/health"], ...list].map(([name, to], i) => ({ "@type": "ListItem", position: i + 1, name, item: at(to) })) });
const faqSchema = (faq) => ({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) });
const faqHtml = (faq) => `<h2>Common questions</h2>${faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")}`;
const words = (text, used) => linked(String(text), used).map((x) => (typeof x === "string" ? esc(x) : link(x.to, x.text))).join("");
const named = (r) => (r.to ? link(r.to, r.name) : esc(r.name));
/** One part of a symptom or condition page, the same words as in the app. */
function block(b, used) {
  if (b.kind === "p") return `<p>${words(b.text, used)}</p>`;
  if (b.kind === "ul" || b.kind === "ol") return `<${b.kind}>${b.items.map((x) => `<li>${words(x, used)}</li>`).join("")}</${b.kind}>`;
  if (b.kind === "urgent") return `<h3>${esc(b.title)}</h3>${ul(b.items.map(esc))}`;
  if (b.kind === "causes") return b.rows.map((r) => `<h3>${named(r)}</h3><p>${esc(r.what)} ${esc(r.clue)}</p><p><strong>What is done:</strong> ${esc(r.plan)}</p>`).join("");
  if (b.kind === "signs") return ul(b.rows.map((r) => `${named(r)}: ${esc(r.how.toLowerCase())}`));
  if (b.kind === "alike") return `<table><thead><tr><th>Condition</th><th>What both have</th><th>What points to it</th></tr></thead><tbody>${b.rows.map((r) => `<tr><td>${named(r)}</td><td>${esc(r.both)}</td><td>${esc(r.other)}</td></tr>`).join("")}</tbody></table>`;
  return "";
}
function article(page, also) {
  const used = new Set([page.path]), symptom = page.kind === "symptom";
  const notes = symptom ? (page.likely ?? []).filter((c) => c.topic).slice(0, 5).map((c) => link(`/topic/${c.topic}`, `${c.name}: OmpathStudy notes`)) : page.topic ? [link(page.topic, `Read more on ${page.name}: OmpathStudy notes`)] : [];
  const about = symptom ? { "@type": "MedicalSignOrSymptom", name: page.name } : { "@type": "MedicalCondition", name: page.name, signOrSymptom: page.sections.find((x) => x.id === "symptoms")?.blocks.find((b) => b.kind === "signs")?.rows.slice(0, 8).map((r) => ({ "@type": "MedicalSymptom", name: r.name })), possibleTreatment: { "@type": "MedicalTherapy", name: page.plan }, typicalTest: { "@type": "MedicalTest", name: page.test } };
  return { title: page.title, description: page.description, image: page.name,
    html: `<p>${words(page.lead, used)}</p><h2>In short</h2>${ul(page.key.map(esc))}${page.sections.map((x) => `<section id="${x.id}"><h2>${esc(x.h)}</h2>${x.blocks.map((b) => block(b, used)).join("")}</section>`).join("")}${faqHtml(page.faq)}${notes.length ? `<h2>Read more</h2>${ul(notes)}` : ""}${page.related.length ? `<h2>Related pages</h2>${ul(page.related.map((r) => link(r.to, r.name)))}` : ""}<h2>Sources</h2>${ul(page.sources.map((x) => `<a href="${esc(x.url)}" rel="noopener">${esc(x.name)}</a>`))}<p>This page is information. It does not replace a health worker who can examine you.</p>${also}`,
    schema: [{ "@context": "https://schema.org", ...about, url: at(page.path), description: page.lead }, faqSchema(page.faq), crumbs([[page.crumb?.label ?? "Conditions", page.crumb?.to ?? "/conditions"], [page.name, page.path]])] };
}

/** { html, schema } for a health page, or null. */
export function healthText(path, outbreaks = []) {
  const also = `<h2>More for your health</h2>${ul(HEALTH_PAGES.filter((p) => p.to !== path).map((p) => `${link(p.to, p.name[0])}: ${esc(p.short[0])}`))}`;
  if (path === "/health") return { html: `<h2>What do you feel?</h2>${ul(TOGETHER_LIST.slice(0, 24).map((x) => link(x.to, x.name)))}<p>${link("/symptoms", "All symptoms")} ${link("/conditions", "All conditions")}</p><h2>First aid</h2>${ul(FIRST_AID.map((f) => link(`/first-aid#${f.id}`, f.name[0])))}${also}` };
  if (path === "/first-aid") return { html: FIRST_AID.map((f) => `<section><h2>${both(f.name)}</h2><ol>${f.steps.map((s) => `<li>${esc(s[0])}</li>`).join("")}</ol><p><strong>Never</strong></p>${ul(f.stop.map((s) => esc(s[0])))}</section>`).join("") + also,
    schema: FIRST_AID.map((f) => ({ "@context": "https://schema.org", "@type": "HowTo", name: `First aid: ${f.name[0]}`, step: f.steps.map((s, i) => ({ "@type": "HowToStep", position: i + 1, text: s[0] })) })) };
  if (path === "/symptoms") return { html: `<h2>Symptoms that come together</h2>${ul(TOGETHER_LIST.map((x) => link(x.to, x.name)))}${SIGN_GROUPS.map((g) => `<h2>${esc(g.name)}</h2>${ul(g.list.map((x) => link(x.to, x.name)))}`).join("")}${also}`, schema: [crumbs([["Symptoms", path]])] };
  if (path === "/conditions") return { html: `<h2>All conditions</h2>${ul([...CONDITION_PAGES].sort((x, y) => x.name.localeCompare(y.name)).map((c) => `${link(conditionPath(c), c.name)}: ${esc(c.what)}`))}${also}`, schema: [crumbs([["Conditions", path]])] };
  const [, kind, slug] = path.split("/");
  if (slug && (kind === "symptoms" || kind === "conditions")) { const page = kind === "symptoms" ? symptomPage(slug) : conditionPage(slug); return page ? article(page, also) : null; }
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
  if (path === "/ask-a-doctor") return { html: `${CARE_FAQ.map((f) => `<h2>${esc(f.q)}</h2><p>${esc(f.a)}</p>`).join("")}${also}`, schema: [faqSchema(CARE_FAQ)] };
  if (path === "/read-prescription") return { html: `${NOTE_FAQ.map((f) => `<h2>${esc(f.q)}</h2><p>${esc(f.a)}</p>`).join("")}<h2>What the letters on a prescription mean</h2>${SHORTHAND_GROUPS.map((g) => `<h3>${esc(g)}</h3><dl>${SHORTHAND.filter((s) => s.group === g).map((s) => `<dt>${esc(s.codes.slice(0, 3).join(", "))}</dt><dd>${esc(s.full.charAt(0).toUpperCase() + s.full.slice(1))}. ${esc(s.plain)}</dd>`).join("")}</dl>`).join("")}${also}`, schema: [faqSchema(NOTE_FAQ)] };
  if (path === "/lab-results") {
    const range = (l) => (l.f.join() === l.m.join() ? rangeText(l.f)[0] : `women ${rangeText(l.f)[0]}, men ${rangeText(l.m)[0]}`);
    return { html: Object.entries(LAB_GROUPS).map(([g, n]) => `<h2>${both(n)}</h2>${LABS.filter((l) => l.group === g).map((l) => `<h3>${esc(l.name[0])}</h3><p>${esc(l.what[0])} Usual range for adults: ${esc(range(l))} ${esc(l.unit)}.${l.low ? ` <strong>Low:</strong> ${esc(l.low[0])}` : ""}${l.high ? ` <strong>High:</strong> ${esc(l.high[0])}` : ""}</p>`).join("")}`).join("") + also };
  }
  if (path === "/visit-plan") return { html: REASONS.map((r) => `<h2>${both(r.name)}</h2>${ul(r.ask.map((q) => esc(q[0])))}`).join("") + `<h2>Take with you</h2>${ul(BRING.map((b) => esc(b[0])))}${also}` };
  if (path === "/how-we-write") return { html: POLICY.map((s) => `<h2>${esc(s.h[0])}</h2>${s.p.map((p) => `<p>${esc(p[0])}</p>`).join("")}`).join("") + also };
  const m = MEDICINES.find((x) => path === `/medicines/${x.slug}`);
  if (!m) return null;
  const clash = MEDICINES.filter((o) => knownDanger(m, o)), f = MED_FACTS[m.slug], faq = medicineFaq(m), n = calm({ name: m.name }), card = cardOf(m), used = new Set();
  return { title: medicineTitle(m), description: describeMedicine(m), image: m.name,
    html: `<h2>What is ${esc(n)} used for?</h2><p>${esc(m.name)} is used for ${esc(m.use[0].toLowerCase() + m.use.slice(1))}. ${esc(f.how)}${m.us !== m.name.toLowerCase() ? ` On US labels it is called ${esc(m.us)}.` : ""}</p><dl><dt>Kind</dt><dd>${esc(f.kind)}</dd>${f.brands ? `<dt>Brand names</dt><dd>${esc(f.brands)}</dd>` : ""}</dl><h2>What are the side effects of ${esc(n)}?</h2><p>Common:</p>${ul(f.common.map(esc))}<p><strong>Get help at once for:</strong></p>${ul(f.serious.map(esc))}<h2>What should I know before I take ${esc(n)}?</h2>${ul(f.know.map((x) => words(x, used)))}${clash.length ? `<h2>What should not be taken with ${esc(n)}?</h2>${ul(clash.map((o) => `${link(`/medicines/${o.slug}`, o.name)}: ${esc(knownDanger(m, o))}`))}` : ""}<h2>Can I take ${esc(n)} in pregnancy or while breastfeeding?</h2><p>${esc(f.mother)}</p>${faqHtml(faq)}${card ? `<h2>Read more on ${esc(n)}</h2><p>${link(`/pharmacology/drug/${card}`, `${m.name} on OmpathStudy: how it works, who should not take it, and practice questions`)}</p>` : ""}<h2>Other medicines of this kind</h2>${ul(MEDICINES.filter((o) => o.group === m.group && o !== m).slice(0, 12).map((o) => `${link(`/medicines/${o.slug}`, o.name)}: ${esc(o.use)}`))}${also}`,
    schema: [{ "@context": "https://schema.org", "@type": "Drug", name: m.name, ...(m.us !== m.name.toLowerCase() || f.brands ? { alternateName: [...(m.us !== m.name.toLowerCase() ? [m.us] : []), ...f.brands.split(", ").filter(Boolean)] } : {}), url: at(path), description: `Used for ${m.use.toLowerCase()}.`, drugClass: f.kind, mechanismOfAction: f.how, pregnancyWarning: f.mother }, faqSchema(faq), crumbs([["Medicines", "/medicines"], [m.name, path]])] };
}
export const HEALTH_PATHS = ["/health", "/symptoms", "/conditions", "/first-aid", "/medicines", "/health-calculators", "/lab-results", "/read-prescription", "/ask-a-doctor", "/vaccines", "/outbreaks", "/visit-plan", "/wellbeing", "/get-help", "/how-we-write", ...SIGN_PAGES.map((x) => `/symptoms/${x.slug}`), ...CONDITION_PAGES.map(conditionPath), ...MEDICINES.map((m) => `/medicines/${m.slug}`)];
