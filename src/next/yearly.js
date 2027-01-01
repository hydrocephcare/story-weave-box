// Calls that come back every year. Each line says when the last round was open, as its organiser published it, so a reader can prepare before the next one.
// A date here is never a promise: the page says "last time". When the daily desk finds the new round, that one is shown instead.
/** [id, name, kind, for which countries, last opening, last closing, who it is for, official page, words that find the new round, what to say about the last round when two dates do not tell it] */
export const YEARLY = [
  ["kmtc-march", "KMTC March intake", "course", ["KE"], "2026-01-07", "", "School leavers who want a certificate or diploma in a health course. You apply through KUCCPS.", "https://kuccps.net/", "kmtc"],
  ["kmtc-september", "KMTC September intake", "course", ["KE"], "", "2026-08-11", "School leavers who want a certificate or diploma in a health course. You apply through KUCCPS.", "https://kuccps.net/", "kmtc"],
  ["helb-kmtc", "HELB loan for KMTC students", "scholarship", ["KE"], "2026-08-21", "2026-09-30", "First-time and continuing students at KMTC.", "https://www.helb.co.ke/", "helb"],
  ["moh-internship", "Ministry of Health internship posting", "job", ["KE"], "", "2026-07-01", "Medical, dental, pharmacy, nursing and clinical medicine graduates.", "https://www.health.go.ke/", "internship", "The list came out at the end of June 2026 and work started on 1 July."],
  ["rhodes-kenya", "Rhodes Scholarship for Kenya", "scholarship", ["KE"], "2026-06-01", "2026-08-27", "Final-year students and recent graduates with very good grades, for a full degree at Oxford.", "https://www.rhodeshouse.ox.ac.uk/scholarships/apply/kenya", "rhodes"],
  ["fulbright-kenya", "Fulbright Foreign Student Program, Kenya", "scholarship", ["KE"], "2026-02-06", "2026-04-20", "Graduates who want a master's or doctoral degree in the United States.", "https://ke.usembassy.gov/", "fulbright"],
  ["chevening", "Chevening Scholarship", "scholarship", [], "2026-08-04", "2026-10-06", "Graduates with about two years of work, for a one-year master's in the United Kingdom.", "https://www.chevening.org/apply/application-timeline", "chevening"],
  ["commonwealth", "Commonwealth Master's Scholarships", "scholarship", ["KE", "UG", "TZ", "NG", "GH", "ZA", "RW", "ZM", "MW", "IN", "PK", "BD", "LK"], "2026-09-08", "2026-10-20", "Graduates from Commonwealth countries who could not pay for a master's in the United Kingdom.", "https://cscuk.fcdo.gov.uk/", "commonwealth"],
  ["mandela-washington", "Mandela Washington Fellowship", "fellowship", ["africa"], "2026-09-22", "2026-10-13", "Young African leaders, health workers among them, for six weeks in the United States.", "https://www.mandelawashingtonfellowship.org/apply", "mandela washington"],
  ["kash", "KEMRI scientific conference (KASH)", "conference", ["KE"], "2025-08-28", "2025-11-30", "Students and researchers who want to present a study.", "https://www.kemri.go.ke/events", "kash", "Abstracts were taken from 28 August to 30 November 2025."],
].map(([id, name, kind, open_to, opened, closed, who, url, find, said = ""]) => ({ id, name, kind, open_to: open_to.length ? open_to : ["world"], opened, closed, who, url, find, said }));

const DAY = 86_400_000;
const again = (iso, today) => { let y = Number(today.slice(0, 4)), d = `${y}${iso.slice(4)}`; if (d < today) d = `${y + 1}${iso.slice(4)}`; return d; };
/** The calls a reader can prepare for, the next first. `open` is the list of calls open now: one that is already there is left out. */
export function comingBack(openTo, country, today, open = []) {
  const live = open.map((o) => `${o.title} ${o.organiser ?? ""}`.toLowerCase());
  return YEARLY.filter((y) => openTo(y, country) && !live.some((t) => t.includes(y.find))).map((y) => {
    const next = again(y.opened || y.closed, today);
    return { ...y, next, soon: (Date.parse(next) - Date.parse(today)) / DAY <= 45 };
  }).sort((a, b) => a.next.localeCompare(b.next));
}
const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
/** "Last time it opened on 4 August 2026 and closed on 6 October 2026." */
export const lastTime = (y) => y.said || `Last time it ${[y.opened && `opened on ${day(y.opened)}`, y.closed && `closed on ${day(y.closed)}`].filter(Boolean).join(" and ")}.`;
