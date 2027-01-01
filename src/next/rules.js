// OmpathPulse: what an opportunity is, when it is still open, and who it is for. The page, the server and the daily desk all use this file, so a
// closed call disappears from the site, the search engines and the calendar on the same day.
import { COUNTRIES, countryOf } from "../health/countries.js";

/** [id, one, many, address, what the list page says] */
export const KINDS = [
  ["conference", "Conference", "Conferences", "conferences", "Health and medical conferences you can attend, with abstract and registration dates."],
  ["scholarship", "Scholarship", "Scholarships", "scholarships", "Money for a degree or a place to study, for health students and graduates."],
  ["fellowship", "Fellowship", "Fellowships", "fellowships", "Funded training, research and leadership programmes in health."],
  ["competition", "Competition", "Competitions and awards", "competitions", "Essays, prizes and awards that health students and young graduates can enter."],
  ["hackathon", "Hackathon", "Hackathons", "hackathons", "Build something for health in a team, often with artificial intelligence."],
  ["job", "Job or internship", "Jobs and internships", "jobs", "Posts, locums and internships for people trained in health."],
  ["exchange", "Exchange", "Exchanges and electives", "exchanges", "Spend time in a hospital or laboratory away from home."],
  ["course", "Course", "Courses and workshops", "short-courses", "Short training in health, much of it free and online."],
  ["volunteer", "Camp or volunteering", "Camps and volunteering", "volunteering", "Medical camps, outreach and causes that need hands."],
  ["grant", "Grant", "Grants", "grants", "Money for a project or a piece of research."],
].map(([id, one, many, slug, lead]) => ({ id, one, many, slug, lead }));
export const COURSES = [["medicine", "Medicine"], ["nursing", "Nursing"], ["clinical-medicine", "Clinical medicine"], ["pharmacy", "Pharmacy"], ["dentistry", "Dentistry"], ["laboratory", "Medical laboratory"], ["public-health", "Public health"], ["nutrition", "Nutrition"], ["physiotherapy", "Physiotherapy"], ["radiography", "Radiography"]].map(([id, name]) => ({ id, name }));
export const LEVELS = [["1", "Year 1"], ["2", "Year 2"], ["3", "Year 3"], ["4", "Year 4"], ["5", "Year 5"], ["6", "Year 6"], ["intern", "Intern"], ["graduate", "Graduate"], ["postgrad", "Postgraduate student"], ["qualified", "Working professional"]].map(([id, name]) => ({ id, name }));
const YEARS = ["1", "2", "3", "4", "5", "6"];
export const TOPICS = [["ai", "AI and technology"], ["research", "Research"], ["cancer", "Cancer"], ["mental-health", "Mental health"], ["women", "Women's health"], ["children", "Child health"], ["infection", "Infection and outbreaks"], ["climate", "Climate and environment"], ["public-health", "Public health"], ["surgery", "Surgery"], ["leadership", "Leadership"], ["education", "Medical education"], ["writing", "Writing"]].map(([id, name]) => ({ id, name }));
export const kindOf = (id) => KINDS.find((k) => k.id === id) ?? KINDS[0];
const nameIn = (list, id) => list.find((x) => x.id === id)?.name ?? "";
export const topicName = (id) => nameIn(TOPICS, id), courseName = (id) => nameIn(COURSES, id), levelName = (id) => nameIn(LEVELS, id);

// ---------- dates ----------
const DAY = 86_400_000;
export const isoDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
const at = (iso) => Date.parse(`${iso}T00:00:00Z`);
export const daysTo = (iso, today = isoDay()) => Math.round((at(iso) - at(today)) / DAY);
export const longDate = (iso, year = true) => new Date(at(iso)).toLocaleDateString("en-GB", { day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
export const shortDate = (iso) => new Date(at(iso)).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
export function dateRange(a, b) {
  if (!a) return "";
  if (!b || a === b) return longDate(a);
  const sameMonth = a.slice(0, 7) === b.slice(0, 7), sameYear = a.slice(0, 4) === b.slice(0, 4);
  return `${sameMonth ? Number(a.slice(8)) : longDate(a, !sameYear)} to ${longDate(b)}`;
}
/** The last day on which a reader can still do something about it. */
export const lastDay = (o) => o.closes_on || o.starts_on || null;
/** Open today. One without any date counts only while it was checked in the last six weeks. */
export function isOpen(o, today = isoDay()) {
  const last = lastDay(o);
  return last ? last >= today : daysTo(String(o.checked_at ?? "").slice(0, 10) || "2000-01-01", today) >= -45;
}
/** The next date the reader has to act on, with what to do. */
export function nextStep(o, today = isoDay()) {
  if (o.opens_on && o.opens_on > today) return { label: "Opens", date: o.opens_on, opens: true };
  const list = (o.dates ?? []).filter((d) => d.act && d.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  if (list[0]) return { label: list[0].label, date: list[0].date };
  if (o.closes_on && o.closes_on >= today) return { label: o.starts_on ? "Register by" : "Apply by", date: o.closes_on };
  return o.starts_on && o.starts_on >= today ? { label: "Starts", date: o.starts_on } : null;
}
export const leftLabel = (n) => (n < 0 ? "Closed" : n === 0 ? "Last day today" : n === 1 ? "1 day left" : n < 60 ? `${n} days left` : `${Math.round(n / 30)} months left`);

// ---------- who it is for ----------
const AFRICA = new Set([...COUNTRIES.filter((c) => /^Africa\//.test(c.zones)).map((c) => c.id), "MU", "MG", "SC", "NA", "GM", "SL", "LR", "TG", "BJ", "BF", "NE", "ML", "TD", "CF", "CD", "CG", "GA", "AO", "MZ", "LS", "SZ", "SO", "DJ", "ER", "LY", "DZ", "MR", "GN", "GW", "CV", "KM", "ST", "GQ"]);
const EAST = new Set(["KE", "UG", "TZ", "RW", "BI", "SS", "CD", "SO"]);
export const inAfrica = (id) => AFRICA.has(id);
export function openTo(o, country) {
  const to = o.open_to?.length ? o.open_to : ["world"];
  return !country || to.includes("world") || to.includes(country) || (to.includes("africa") && AFRICA.has(country)) || (to.includes("east-africa") && EAST.has(country));
}
export function openToText(o) {
  const to = o.open_to?.length ? o.open_to : ["world"];
  if (to.includes("world")) return "Any country";
  return to.map((x) => (x === "africa" ? "African countries" : x === "east-africa" ? "East Africa" : countryOf(x).id ? countryOf(x).name : x)).join(", ");
}
export const levelsOf = (o) => (o.levels ?? []).flatMap((l) => (l === "student" ? YEARS : [l]));
export function levelsText(o) {
  const l = levelsOf(o); if (!l.length) return "Students and graduates";
  const years = YEARS.filter((y) => l.includes(y)), rest = l.filter((x) => !YEARS.includes(x));
  if (years.length === 6 && rest.includes("graduate") && rest.includes("qualified")) return "Students, graduates and working professionals";
  const words = { intern: "interns", graduate: "graduates", postgrad: "postgraduate students", qualified: "working professionals" };
  const first = years.length === 6 ? "students of every year" : years.length ? `year ${years.length > 1 ? `${years[0]} to ${years[years.length - 1]}` : years[0]} students` : "";
  const all = [first, ...rest.map((x) => words[x] ?? x)].filter(Boolean), text = all.length > 1 ? `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}` : all[0];
  return text.charAt(0).toUpperCase() + text.slice(1);
}
export const coursesText = (o) => (o.courses?.length ? o.courses.map(courseName).filter(Boolean).join(", ") : "Every health course");
/** Is it meant for this reader? `who` may be half filled in: only what is known is judged. Each no comes with its reason. */
export function fits(o, who = {}) {
  const no = [];
  if (!openTo(o, who.country)) no.push(`Only for ${openToText(o)}`);
  if (who.level && levelsOf(o).length && !levelsOf(o).includes(who.level)) no.push(`For ${levelsText(o).replace(/^./, (c) => c.toLowerCase())}`);
  if (who.course && o.courses?.length && !o.courses.includes(who.course)) no.push(`For ${coursesText(o)}`);
  return { ok: no.length === 0, no };
}
/** Soonest first, with a reader's own country before the rest of the world. */
export function arrange(list, who = {}, today = isoDay()) {
  const when = (o) => nextStep(o, today)?.date ?? "9999";
  const open = list.filter((o) => isOpen(o, today)).sort((a, b) => when(a).localeCompare(when(b)));
  const near = (o) => Boolean(who.country) && (o.country === who.country || (o.open_to?.length === 1 && o.open_to[0] === who.country));
  return { home: open.filter(near), away: open.filter((o) => !near(o)) };
}
export const matches = (o, f = {}) => (!f.kind || o.kind === f.kind) && (!f.topic || (o.topics ?? []).includes(f.topic)) && (!f.free || o.free) && (!f.online || o.online)
  && (!f.q || f.q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => `${o.title} ${o.organiser} ${o.summary} ${o.place} ${countryOf(o.country).name} ${kindOf(o.kind).many} ${(o.topics ?? []).map(topicName).join(" ")}`.toLowerCase().includes(w)));

// ---------- pages with a list of their own ----------
const slugOf = (s) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** The list a page address stands for: a kind, a health course, a subject or a country. */
export function listAt(slug) {
  const kind = KINDS.find((k) => k.slug === slug);
  if (kind) return { slug, filter: { kind: kind.id }, title: `${kind.many} for health students and graduates`, lead: kind.lead, short: kind.many };
  const course = COURSES.find((c) => `for-${c.id}` === slug);
  if (course) return { slug, who: { course: course.id }, title: `Opportunities for ${course.name.toLowerCase()} students and graduates`, lead: `Scholarships, conferences, jobs and competitions that take people from ${course.name.toLowerCase()}, soonest deadline first.`, short: course.name };
  const topic = TOPICS.find((t) => `in-${t.id}` === slug);
  if (topic) return { slug, filter: { topic: topic.id }, title: `${topic.name}: events and opportunities for health students`, lead: `Everything open now that touches ${topic.name === "AI and technology" ? topic.name : topic.name.toLowerCase()}, soonest deadline first.`, short: topic.name };
  const country = COUNTRIES.find((c) => slugOf(c.name) === slug);
  if (country) return { slug, who: { country: country.id }, title: `Opportunities for health students in ${country.name}`, lead: `Events in ${country.name} first, then everything abroad and online that accepts people from ${country.name}.`, short: country.name };
  return null;
}
export const inList = (o, l) => matches(o, l.filter ?? {}) && fits(o, l.who ?? {}).ok;
export const countrySlug = (id) => (countryOf(id).id ? slugOf(countryOf(id).name) : "");
export const LIST_SLUGS = [...KINDS.map((k) => k.slug), ...COURSES.map((c) => `for-${c.id}`), ...TOPICS.map((t) => `in-${t.id}`), "kenya", "uganda", "tanzania", "nigeria", "ghana", "south-africa", "ethiopia", "rwanda", "india", "australia", "united-states", "united-kingdom", "canada"];
export const pathOf = (o) => `/opportunities/${o.slug}`;

// ---------- calendars ----------
const compact = (iso) => iso.replace(/-/g, ""), after = (iso) => isoDay(at(iso) + DAY);
/** What goes into a calendar: the date to act on, and the event itself. */
export function calendarEntries(o, today = isoDay()) {
  const out = [], step = nextStep(o, today), link = `https://pulse.ompathstudy.com${pathOf(o)}`;
  if (step && !(o.starts_on && step.date === o.starts_on)) out.push({ id: `${o.slug}-act`, title: `${step.opens ? "Opens" : step.label}: ${o.title}`, from: step.date, to: step.date, place: "", text: `${o.summary}\n${link}` });
  if (o.starts_on && o.starts_on >= today) out.push({ id: `${o.slug}-event`, title: o.title, from: o.starts_on, to: o.ends_on || o.starts_on, place: o.place, text: `${o.summary}\n${link}` });
  return out;
}
export const googleCalendar = (e) => `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: `${compact(e.from)}/${compact(after(e.to))}`, details: e.text, ...(e.place ? { location: e.place } : {}) })}`;
const esc = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** Calendar programs refuse lines longer than 75 bytes. */
const fold = (line) => { const out = []; let part = "", size = 0; for (const c of line) { const n = new TextEncoder().encode(c).length; if (size + n > 73) { out.push(part); part = " "; size = 1; } part += c; size += n; } out.push(part); return out.join("\r\n"); };
export function calendarFile(entries, name = "OmpathPulse", now = Date.now()) {
  const stamp = new Date(now).toISOString().replace(/[-:]|\.\d+/g, "");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//OmpathPulse//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(name)}`, "REFRESH-INTERVAL;VALUE=DURATION:PT12H", "X-PUBLISHED-TTL:PT12H",
    ...entries.flatMap((e) => ["BEGIN:VEVENT", `UID:${e.id}@ompathstudy.com`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${compact(e.from)}`, `DTEND;VALUE=DATE:${compact(after(e.to))}`, `SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc(e.text)}`, ...(e.place ? [`LOCATION:${esc(e.place)}`] : []), "TRANSP:TRANSPARENT", "BEGIN:VALARM", "TRIGGER:-P2D", "ACTION:DISPLAY", `DESCRIPTION:${esc(e.title)}`, "END:VALARM", "END:VEVENT"]),
    "END:VCALENDAR", ""].map((l) => (l ? fold(l) : l)).join("\r\n");
}
