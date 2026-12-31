// The health pages as search engines receive them: the same text a reader sees, without the app.
import { FIRST_AID } from "./firstAid.js";
import { SYMPTOMS } from "./triage.js";
import { MEDICINES, knownDanger } from "./medicines.js";
import { HEALTH_PAGES } from "./pages.js";
import { HELPLINES, CONSULTANT } from "./contact.js";
import { CHECKS } from "./wellbeing.js";
import { POLICY } from "./policy.js";

const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ul = (l) => `<ul>${l.map((x) => `<li>${x}</li>`).join("")}</ul>`, both = (x) => `${esc(x[0])} <span lang="sw">(${esc(x[1])})</span>`;
const link = (to, t) => `<a href="${to}">${esc(t)}</a>`;
const SITE = "https://www.ompathstudy.com";

/** { html, schema } for a health page, or null. */
export function healthText(path) {
  const also = `<h2>More for your health</h2>${ul(HEALTH_PAGES.filter((p) => p.to !== path).map((p) => `${link(p.to, p.name[0])}: ${esc(p.short[0])}`))}`;
  if (path === "/health") return { html: `<h2>What is bothering you?</h2>${ul(SYMPTOMS.map((s) => link(`/symptom-checker?for=${s.id}`, s.name[0])))}<h2>First aid</h2>${ul(FIRST_AID.map((f) => link(`/first-aid#${f.id}`, f.name[0])))}${also}` };
  if (path === "/first-aid") return { html: FIRST_AID.map((f) => `<section><h2>${both(f.name)}</h2><ol>${f.steps.map((s) => `<li>${esc(s[0])}</li>`).join("")}</ol><p><strong>Never</strong></p>${ul(f.stop.map((s) => esc(s[0])))}</section>`).join("") + also,
    schema: FIRST_AID.map((f) => ({ "@context": "https://schema.org", "@type": "HowTo", name: `First aid: ${f.name[0]}`, step: f.steps.map((s, i) => ({ "@type": "HowToStep", position: i + 1, text: s[0] })) })) };
  if (path === "/symptom-checker") return { html: SYMPTOMS.map((s) => `<section><h2>${both(s.name)}</h2><h3>Go to hospital now if there is</h3>${ul(s.now.map((x) => esc(x[0])))}<h3>See a health worker today if</h3>${ul(s.today.map((x) => esc(x[0])))}<h3>What often causes it</h3>${ul(s.causes.map((x) => esc(x[0])))}<h3>What helps</h3>${ul(s.home.map((x) => esc(x[0])))}</section>`).join("") + also };
  if (path === "/medicines") return { html: `<h2>All medicines</h2>${ul(MEDICINES.map((m) => `${link(`/medicines/${m.slug}`, m.name)}: ${esc(m.use)}`))}${also}` };
  if (path === "/get-help") return { html: `<h2>Numbers to call in Kenya</h2>${ul(HELPLINES.map((h) => `<strong>${esc(h.shown)}</strong> ${esc(h.en[0])}. ${esc(h.en[1])}`))}<h2>Student consultant</h2><p>A medical student who can explain what you read and tell you where to get care: ${CONSULTANT.shown} (call, SMS or WhatsApp). Not a doctor.</p>${also}` };
  if (path === "/health-calculators") return { html: `<h2>Calculators</h2>${ul(["Body mass index (BMI) and healthy weight for your height", "What your blood pressure reading means", "What your blood sugar level means, in mmol/L and mg/dL", "Due date and weeks of pregnancy", "Next period and fertile days", "Heart rate for exercise", "Daily energy need"].map(esc))}<h2>Healthy limits for adults</h2>${ul(["BMI: 18.5 to 24.9", "Blood pressure: below 120/80 is normal; 140/90 or more is high", "Fasting blood sugar: 4.0 to 6.0 mmol/L is normal; 7.0 or more is in the range of diabetes"].map(esc))}${also}` };
  if (path === "/wellbeing") return { html: CHECKS.map((c) => `<h2>${esc(c.name[0])} (${c.tool})</h2><ol>${c.ask.map((q) => `<li>${esc(q[0])}</li>`).join("")}</ol>`).join("") + `<h2>Someone to talk to</h2>${ul(HELPLINES.map((h) => `${esc(h.shown)} ${esc(h.en[0])}`))}${also}` };
  if (path === "/how-we-write") return { html: POLICY.map((s) => `<h2>${esc(s.h[0])}</h2>${s.p.map((p) => `<p>${esc(p[0])}</p>`).join("")}`).join("") + also };
  const m = MEDICINES.find((x) => path === `/medicines/${x.slug}`);
  if (!m) return null;
  const clash = MEDICINES.filter((o) => knownDanger(m, o));
  return { title: `${m.name}: Uses, Warnings and Interactions | OmpathStudy`, description: `${m.name}: used for ${m.use.toLowerCase()}. Warnings, side effects, pregnancy, and the medicines it should not be taken with.`,
    html: `<p>${esc(m.name)} is used for: ${esc(m.use.toLowerCase())}.${m.us !== m.name.toLowerCase() ? ` On US labels it is called ${esc(m.us)}.` : ""}</p>${clash.length ? `<h2>Dangerous with</h2>${ul(clash.map((o) => `${link(`/medicines/${o.slug}`, o.name)}: ${esc(knownDanger(m, o))}`))}` : ""}<h2>Other medicines of this kind</h2>${ul(MEDICINES.filter((o) => o.group === m.group && o !== m).slice(0, 12).map((o) => `${link(`/medicines/${o.slug}`, o.name)}: ${esc(o.use)}`))}${also}`,
    schema: [{ "@context": "https://schema.org", "@type": "Drug", name: m.name, ...(m.us !== m.name.toLowerCase() ? { alternateName: m.us } : {}), url: `${SITE}${path}`, description: `Used for ${m.use.toLowerCase()}.` }, { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [["Medicines", `${SITE}/medicines`], [m.name, `${SITE}${path}`]].map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) }] };
}
export const HEALTH_PATHS = ["/health", "/symptom-checker", "/first-aid", "/medicines", "/health-calculators", "/wellbeing", "/get-help", "/how-we-write", ...MEDICINES.map((m) => `/medicines/${m.slug}`)];
