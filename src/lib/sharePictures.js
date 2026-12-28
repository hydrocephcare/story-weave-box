// Which real picture goes on a share card: the page's own picture, else a photo of its subject, else a screen of the page as students see it.
// Plain JavaScript with no browser or server code, so the picture maker, the page descriptions and the tests can all import it.

/** Subject photos (public/unit-img), chosen by the words of the unit or the page. */
export const SUBJECT_PICS = [
  [/embryo/i, "embryology"], [/histolog/i, "histology"], [/anatom|aponeur/i, "anatomy"], [/immun/i, "immunology"], [/microbio|bacteri/i, "microbiology"],
  [/parasit/i, "parasitology"], [/virolog/i, "virology"], [/biochem|metabol/i, "biochemistry"], [/genetic|molecular/i, "genetics"], [/physiolog|\bgit\b|endocrin/i, "physiology"],
  [/haemat|hemat/i, "haematology"], [/patholog/i, "pathology"], [/pharmac/i, "pharmacology"], [/epidemi|statist|public health|community health/i, "epidemiology"], [/communication/i, "communication"],
  [/surg/i, "surgery"], [/obstet|gynae/i, "obstetrics"], [/paed|pediatr/i, "paediatrics"], [/psych/i, "psychiatry"], [/internal medicine|medicine/i, "medicine"],
];
export const subjectPicture = (words) => SUBJECT_PICS.find(([rule]) => rule.test(String(words || "")))?.[1] || "";

/** Screens of the site itself (public/share), by the kind of page. The first rule that fits wins. */
const SCREENS = [
  [/^home$/i, "home"], [/anki/i, "anki"], [/flash ?card/i, "flashcards"], [/mcq|question bank|multiple/i, "mcqs"], [/timetable|outline|planner/i, "timetable"],
  [/upload|add (a )?(past )?papers?/i, "upload"], [/essay|written|saq|laq/i, "essays"], [/past paper|\bcat\b|papers?\b/i, "papers"], [/exam|contest|mock|revision/i, "exams"],
  [/clinical|osce|ward|case/i, "clinical"], [/pharm|drug/i, "pharmacology"], [/book|library/i, "books"], [/game|friend|challenge|zone/i, "games"],
  [/research|dissert|thesis/i, "research"], [/\bapp\b|android/i, "app"], [/news/i, "news"], [/stor(y|ies)/i, "stories"],
];
const generic = (kind) => /^(ompath ?study|system)?$/i.test(String(kind || "").trim());
export function screenFor(kind, title = "") {
  const name = (SCREENS.find(([rule]) => rule.test(String(kind || ""))) || (generic(kind) && SCREENS.find(([rule]) => rule.test(String(title)))) || [null, generic(kind) ? "home" : "topics"])[1];
  return { file: `/share/${name}.jpg`, frame: name === "anki" ? "laptop" : "phone" };
}

/** Pages about one subject get its photo; past papers, exams, Anki, the app and hubs show the page itself. */
export const wantsSubject = (kind) => /^(notes?|study notes|topics?|mcqs?|flashcards?|written questions|essays?)$/i.test(String(kind || "").trim());

/** The address of a picture in the register (public/pictures/*.json), in a size and type the card can draw. */
export function registerUrl(ref) {
  const path = String(ref || "").slice(2);
  if (/^c:/i.test(ref || "")) {
    const name = path.split("/").pop();
    return `https://upload.wikimedia.org/wikipedia/commons/thumb/${path}/500px-${name}${/\.svg$/i.test(name) ? ".png" : ""}`;
  }
  return String(ref || "").startsWith("a:") ? `https://www.ompathstudy.com/pictures/made/${path}` : "";
}

// Ready-made cards (public/share/card). They are drawn once by scripts/seo/draw-share-cards.mjs, because drawing one needs more
// computing time than Cloudflare gives a request: after a few it refused them all, and links went out with no picture.
const slug = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** A main page has its own card, found by what it asks for: kind, title and unit. */
export const pageCard = ({ kind, title, unit }) => `page-${slug(`${kind || ""} ${String(title || "").split(" | ")[0]} ${unit || ""}`).slice(0, 110)}`;
export const SUBJECT_KINDS = { notes: "Notes", mcqs: "MCQs", flashcards: "Flashcards", topics: "Topic", essays: "Written questions" };
/** The kind part of a subject card's name: "Study notes" is notes, "MCQs" is mcqs. */
export const subjectKind = (kind) => (/note/i.test(kind) ? "notes" : /mcq/i.test(kind) ? "mcqs" : /flash/i.test(kind) ? "flashcards" : /topic/i.test(kind) ? "topics" : "essays");
export const topicKey = slug;
/** The ready cards that fit a page, best first. The last one always exists. */
export function readyCards({ kind = "", title = "", unit = "", host, won }) {
  if (won) return ["friend-zone-result"];
  if (host) return ["friend-zone-invite"];
  const subject = wantsSubject(kind) && (subjectPicture(title) || subjectPicture(unit));
  return [subject && `${subjectKind(kind)}-${subject}`, `kind-${screenFor(kind, title).file.slice(7, -4)}`].filter(Boolean);
}
