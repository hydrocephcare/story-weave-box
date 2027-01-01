// OmpathStudy is one app shown at four addresses, one for each kind of reader: students of every health course (the main site), the public (health and news), and
// students of other courses. Leading medical sites divide by reader in the same way; study tools always stay together on the main site.
// Plain JavaScript: the browser, the Cloudflare functions and the scripts all read this file, so a page has the same home everywhere.
export const MAIN = "https://www.ompathstudy.com";
/** `home` is the page shown at the front of the site. */
export const SITES = {
  health: { host: "health.ompathstudy.com", name: "Health", home: "/health", paths: ["/health", "/symptoms", "/conditions", "/symptom-checker", "/first-aid", "/medicines", "/health-calculators", "/lab-results", "/read-prescription", "/ask-a-doctor", "/vaccines", "/outbreaks", "/visit-plan", "/wellbeing", "/get-help", "/how-we-write", "/questions", "/maswali", "/news"] },
  // past papers of everything that is not a health course: nursing, pharmacy and the others study on the main site, beside medicine
  courses: { host: "courses.ompathstudy.com", name: "Courses", home: "/courses", paths: ["/courses", "/it", "/business", "/hospitality", "/social", "/science"] },
  // events, scholarships and jobs in health: what a student or graduate can do next
  pulse: { host: "pulse.ompathstudy.com", name: "Pulse", home: "/pulse", paths: ["/pulse", "/opportunities", "/health-days", "/health-groups", "/add-opportunity"] },
};
const FILE = /\.[a-z0-9]{2,5}$/i, COURSE_MAP = /^\/(courses|it|business|hospitality|social|science)-sitemap[a-z-]*\.xml$/;
const plain = (path) => { const p = String(path).split(/[?#]/)[0].replace(/\/+$/, ""); return p || "/"; };
/** The site a page belongs to: health, courses or study. */
export function siteOf(path) {
  const p = plain(path);
  if (COURSE_MAP.test(p)) return "courses";
  if (FILE.test(p)) return "study";
  for (const [id, s] of Object.entries(SITES)) if (s.paths.some((x) => p === x || p.startsWith(`${x}/`))) return id;
  return "study";
}
/** Which site an address is, or null for a preview or a local copy, where everything is in one place. */
export function siteOfHost(host) {
  const h = String(host).toLowerCase();
  if (h === "www.ompathstudy.com" || h === "ompathstudy.com") return "study";
  return Object.keys(SITES).find((id) => SITES[id].host === h) ?? null;
}
/** The full public address of a page, with its query. */
export function addressOf(path) {
  const id = siteOf(path), s = SITES[id];
  if (!s) return MAIN + path;
  return `https://${s.host}${path === s.home ? "/" : path}`;
}
/** Where a page asked for on this site really lives, or null when it is already in the right place. */
export function elsewhere(here, path, search = "") {
  const p = plain(path);
  if (!here || FILE.test(p) || /^\/(api|assets|auth|cdn-cgi)(\/|$)/.test(p)) return null;
  if (p === "/") return null;
  const id = siteOf(p);
  if (id !== here) return addressOf(p + search);
  return SITES[here]?.home === p && !search ? addressOf(p) : null;
}
/** Puts the right address on every link in a finished page, sitemap or feed. `here` also turns links without a host into full ones when they leave this site. */
export function rehome(text, here = "study") {
  let out = text.replace(/https:\/\/(?:www\.)?ompathstudy\.com(\/[A-Za-z0-9%._~\/-]*)(\??)/g, (all, path, q) => (siteOf(path) === "study" ? all : addressOf(path + q)));
  if (/<html|<main|<body/i.test(text)) out = out.replace(/(<a\s[^>]*?href=)(["'])(\/[^"'\/][^"']*|\/)\2/g, (all, a, quote, path) => {
    const p = plain(path);
    if (here !== "study" && p === "/") return `${a}${quote}${MAIN}/${quote}`;
    return FILE.test(p) || siteOf(p) === here ? all : `${a}${quote}${addressOf(path)}${quote}`;
  });
  return out;
}
/** A sitemap with only the pages of one site. */
export const onlyHere = (xml, here) => rehome(xml).replace(/<url>[\s\S]*?<\/url>/g, (block) => { const loc = /<loc>([^<]+)<\/loc>/.exec(block)?.[1] ?? ""; try { return siteOfHost(new URL(loc).host) === here ? block : ""; } catch { return ""; } });
