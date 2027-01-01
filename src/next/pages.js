// What a search engine, or a program that opens a page for a reader, is given for each OmpathPulse page. The words are the same as on the page.
import { COURSES, KINDS, LIST_SLUGS, TOPICS, arrange, coursesText, dateRange, inList, isOpen, isoDay, levelsText, listAt, longDate, nextStep, openTo, openToText, pathOf } from "./rules.js";
import { comingDays } from "./days.js";
import { comingBack, lastTime } from "./yearly.js";
import { GROUPS } from "./groups.js";
import { countryOf } from "../health/countries.js";

export const NEXT = "https://pulse.ompathstudy.com";
export const FIXED = {
  "/pulse": { title: "Opportunities for Health Students in Kenya | OmpathPulse", description: "Scholarships, conferences, hackathons, jobs and events for medical, nursing, pharmacy and all health students. Open now, soonest deadline first." },
  "/health-days": { title: "World Health Days 2027: Dates and Meaning | OmpathPulse", description: "Every world health day of the year with its date: World Cancer Day, World Malaria Day, World Mental Health Day, World AIDS Day and more." },
  "/health-groups": { title: "Health Student Associations You Can Join | OmpathPulse", description: "Associations for medical, nursing and pharmacy students and graduates in Kenya and worldwide: who can join, what it costs and where to sign up." },
  "/add-opportunity": { title: "Add an Event or Opportunity | OmpathPulse", description: "Send a scholarship, camp, conference, hackathon or job for health students. We check the link and the dates, then other students can see it." },
};
export const NEXT_PATHS = Object.keys(FIXED);
const html = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clip = (s, n) => (s.length <= n ? s : `${s.slice(0, n + 1).replace(/\s+\S*$/, "").replace(/[\s,;:.]+$/, "")}`);
export const siteAddress = (path) => (path === "/pulse" ? `${NEXT}/` : NEXT + path);
export const cardOf = (o) => (o?.image?.url ? `https://www.ompathstudy.com/api/note-card?${new URLSearchParams({ title: o.title, kind: "Opportunity", image: o.image.url })}` : "https://www.ompathstudy.com/og-default.png");

export function metaOf(o, today = isoDay()) {
  const step = nextStep(o, today), end = step ? `${step.label} ${longDate(step.date)}.` : "";
  const short = o.title.length <= 45 ? o.title : clip(o.title, 45).replace(/ (?:on|of|in|for|and|the|to|at)$/i, "");
  let description = `${o.summary} ${end}`.trim(); if (description.length < 80) description += ` For ${levelsText(o).toLowerCase()}.`;
  return { title: `${short} | OmpathPulse`, description: clip(description, 154) };
}
export const listMeta = (l) => ({ title: `${clip(l.title, 45).replace(/ (?:on|of|in|for|and|the|to|at)$/i, "")} | OmpathPulse`, description: clip(`${l.lead} Open now, with who can apply, the cost, the deadline and the link.`, 154) });

const TYPES = new Set(["conference", "hackathon", "volunteer", "exchange", "course"]);
/** The facts of one opportunity in the form search engines read. An event has a date and a place; the rest is described as a page. */
export function schemaOf(o) {
  const url = siteAddress(pathOf(o)), crumbs = { "@type": "BreadcrumbList", itemListElement: [["OmpathPulse", siteAddress("/pulse")], [KINDS.find((k) => k.id === o.kind)?.many ?? "Opportunities", siteAddress(`/opportunities/${KINDS.find((k) => k.id === o.kind)?.slug ?? "conferences"}`)], [o.title, url]].map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) };
  const online = { "@type": "VirtualLocation", url: o.apply_url }, real = { "@type": "Place", name: o.place, address: { "@type": "PostalAddress", addressLocality: o.place, ...(o.country ? { addressCountry: o.country } : {}) } };
  const main = o.starts_on && TYPES.has(o.kind)
    ? { "@type": "Event", name: o.title, description: o.summary, startDate: o.starts_on, endDate: o.ends_on || o.starts_on, eventStatus: "https://schema.org/EventScheduled", eventAttendanceMode: `https://schema.org/${o.online ? (o.country ? "Mixed" : "Online") : "Offline"}EventAttendanceMode`, location: o.online ? (o.country ? [real, online] : online) : real, organizer: { "@type": "Organization", name: o.organiser }, ...(o.image?.url ? { image: [o.image.url] } : {}), url, ...(o.free ? { isAccessibleForFree: true } : {}) }
    : { "@type": "WebPage", name: o.title, description: o.summary, url, about: { "@type": "Thing", name: o.title }, ...(o.closes_on ? { expires: o.closes_on } : {}) };
  return { "@context": "https://schema.org", "@graph": [main, crumbs] };
}
const line = (o, today) => { const s = nextStep(o, today); return `<li><a href="${pathOf(o)}">${html(o.title)}</a>. ${html(o.summary)} ${s ? `${s.label} ${longDate(s.date)}. ` : ""}${html([o.place, countryOf(o.country).id && !o.place.includes(countryOf(o.country).name) ? countryOf(o.country).name : ""].filter(Boolean).join(", "))}.</li>`; };
const links = (list) => `<p>${list.map(([to, name]) => `<a href="${to}">${html(name)}</a>`).join(" · ")}</p>`;
const lists = links([...KINDS.map((k) => [`/opportunities/${k.slug}`, k.many]), ...COURSES.map((c) => [`/opportunities/for-${c.id}`, c.name]), ...TOPICS.map((t) => [`/opportunities/in-${t.id}`, t.name]), ["/opportunities/kenya", "Kenya"], ["/health-days", "World health days"], ["/health-groups", "Groups to join"], ["/add-opportunity", "Add an opportunity"]]);

/** A finished page for an address, or null when there is none. `list` holds everything published, closed ones too. */
export function serverPage(path, list, today = isoDay(), groups = []) {
  const page = (meta, body, more = {}) => ({ status: 200, canonical: siteAddress(path), ...meta, body: `<main>${body}</main>`, ...more });
  const open = list.filter((o) => isOpen(o, today));
  if (path === "/pulse") {
    const { home, away } = arrange(open, { country: "KE" }, today);
    return page(FIXED[path], `<h1>Opportunities and events for health students and graduates</h1><p>${html(FIXED[path].description)}</p><h2>In Kenya</h2><ul>${home.map((o) => line(o, today)).join("")}</ul><h2>Abroad and online</h2><ul>${away.map((o) => line(o, today)).join("")}</ul><h2>Not open yet, but they come every year</h2><ul>${comingBack(openTo, "KE", today, open).map((y) => `<li><a href="${html(y.url)}">${html(y.name)}</a>. ${html(y.who)} ${html(lastTime(y))}</li>`).join("")}</ul><h2>World health days coming up</h2><ul>${comingDays(today, 6).map((d) => `<li>${longDate(d.on)}: ${html(d.name)}. ${html(d.about)}</li>`).join("")}</ul><h2>Browse</h2>${lists}`, { schema: { "@context": "https://schema.org", "@graph": [{ "@type": "WebSite", name: "OmpathPulse", alternateName: "Ompath Pulse", url: `${NEXT}/` }, { "@type": "ItemList", itemListElement: [...home, ...away].slice(0, 30).map((o, i) => ({ "@type": "ListItem", position: i + 1, url: siteAddress(pathOf(o)), name: o.title })) }] } });
  }
  if (path === "/health-days") return page(FIXED[path], `<h1>World health days</h1><ul>${comingDays(today).map((d) => `<li id="${d.id}"><strong>${longDate(d.on)}: ${html(d.name)}</strong>. ${html(d.about)} <a href="${html(d.url)}">${html(d.by)}</a></li>`).join("")}</ul>${lists}`);
  if (path === "/health-groups") return page(FIXED[path], `<h1>Associations for health students and graduates</h1>${[...GROUPS, ...groups].map((g) => `<h2>${html(g.name)}</h2><p>${html(g.about)}${g.who ? ` Who can join: ${html(g.who)}.` : ""}${g.cost ? ` Cost: ${html(g.cost)}.` : ""} <a href="${html(g.url)}">Join</a></p>`).join("")}${lists}`);
  if (path === "/add-opportunity") return page(FIXED[path], `<h1>Add an event or opportunity</h1><p>${html(FIXED[path].description)}</p>${lists}`);
  if (!path.startsWith("/opportunities/")) return null;
  const slug = path.slice("/opportunities/".length), l = listAt(slug);
  if (slug === "mine") return page({ title: "Your Applications | OmpathPulse", description: "Everything you saved on OmpathPulse, with the next date of each and how far your application is. It is kept on your own device." }, `<h1>Your applications</h1>${lists}`, { noindex: true });
  if (l) {
    const found = arrange(open.filter((o) => inList(o, l)), l.who ?? {}, today), all = [...found.home, ...found.away];
    return page(listMeta(l), `<h1>${html(l.title)}</h1><p>${html(l.lead)}</p>${all.length ? `<ul>${all.map((o) => line(o, today)).join("")}</ul>` : "<p>Nothing is open here today.</p>"}${lists}`, { noindex: all.length === 0 });
  }
  const o = list.find((x) => x.slug === slug); if (!o) return null;
  const d = o.details ?? {}, closed = !isOpen(o, today), items = (h, a) => (a?.length ? `<h2>${h}</h2><ul>${a.map((x) => `<li>${html(x)}</li>`).join("")}</ul>` : "");
  const alike = arrange(open.filter((x) => x.slug !== o.slug && (x.kind === o.kind || x.topics.some((t) => o.topics.includes(t)))), {}, today).away.slice(0, 6);
  const dates = [...(o.opens_on ? [{ label: "Opens", date: o.opens_on }] : []), ...o.dates, ...(o.closes_on && !o.dates.some((x) => x.date === o.closes_on) ? [{ label: "Closes", date: o.closes_on }] : [])].sort((a, b) => a.date.localeCompare(b.date));
  return page(metaOf(o, today), `<article><p><a href="/pulse">OmpathPulse</a></p><h1>${html(o.title)}</h1>${closed ? "<p><strong>This one has closed.</strong></p>" : ""}<p>${html(o.summary)}</p>${o.image?.url ? `<img src="${html(o.image.url)}" alt="${html(o.image.caption ?? o.title)}" width="800">` : ""}<h2>Who can apply</h2><p>${html(levelsText(o))}. ${html(coursesText(o))}. ${html(openToText(o))}.</p><h2>Dates</h2><ul>${dates.map((x) => `<li>${html(x.label)}: ${longDate(x.date)}</li>`).join("")}${o.starts_on ? `<li>Takes place: ${dateRange(o.starts_on, o.ends_on)}</li>` : ""}</ul><h2>Place and cost</h2><p>${html(o.place)}. ${html(o.cost)}.</p>${(d.about ?? []).map((p) => `<p>${html(p)}</p>`).join("")}${items("What you get", d.get)}${items("How to apply", d.steps)}${closed ? "" : `<p><a href="${html(o.apply_url)}">Apply or register at ${html(o.organiser)}</a></p>`}</article>${alike.length ? `<h2>Also open now</h2><ul>${alike.map((x) => line(x, today)).join("")}</ul>` : ""}${lists}`, { schema: closed ? undefined : schemaOf(o), image: cardOf(o), noindex: closed });
}
export function nextSitemap(list, today = isoDay()) {
  const open = list.filter((o) => isOpen(o, today)), newest = open.map((o) => String(o.updated_at ?? "").slice(0, 10)).sort().pop() || today;
  const urls = [...NEXT_PATHS.map((p) => [p, p === "/pulse" ? newest : ""]), ...LIST_SLUGS.filter((s) => open.some((o) => inList(o, listAt(s)))).map((s) => [`/opportunities/${s}`, newest]), ...open.map((o) => [pathOf(o), String(o.updated_at ?? "").slice(0, 10), o.image?.url])];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.map(([p, at, image]) => `<url><loc>${html(siteAddress(p))}</loc>${at ? `<lastmod>${at}</lastmod>` : ""}${image ? `<image:image><image:loc>${html(image)}</image:loc></image:image>` : ""}</url>`).join("\n")}\n</urlset>\n`;
}
