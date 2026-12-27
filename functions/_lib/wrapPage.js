import wraps from "../../src/data/wraps.json";
const ORIGIN = "https://www.ompathstudy.com", n = (x) => x.toLocaleString("en-GB");
export const wrapYears = () => wraps.map((w) => w.year);
/** What search engines and link previews read for /wrap and /wrap/<year>. Null when there is no such year. */
export function wrapPage(path) {
  const asked = path.split("/")[2], w = asked ? wraps.find((x) => String(x.year) === asked) : [...wraps].sort((a, b) => b.year - a.year)[0];
  if (!w) return null;
  const canonical = `${ORIGIN}/wrap/${w.year}`, image = `${ORIGIN}/wrap/${w.year}-wide.jpg`, title = `OmpathStudy Wrap ${w.year}: the Year in Numbers`;
  const description = `How OmpathStudy grew in ${w.year}: ${n(w.notes)} notes, ${n(w.questions)} practice questions and ${n(w.topics)} topics. Watch the ${w.seconds}-second film.`;
  const body = `<main><h1>OmpathStudy Wrap ${w.year}</h1><p>${description}</p><video controls width="800" poster="${image}" src="${ORIGIN}/wrap/${w.year}-wide.mp4"></video>
<h2>How it started</h2><p>${w.began.line} It was called ${w.began.note}, and it went up on ${w.began.date}.</p>
<h2>Notes added each month</h2><ul>${Object.entries(w.months).map(([m, v]) => `<li>${m}: ${v}</li>`).join("")}</ul>
<h2>Practice questions</h2><p>${n(w.questions)} questions in ${n(w.sets)} sets, ${n(w.decks)} flashcard decks and ${n(w.essays)} essay sets.</p><ul>${Object.entries(w.byYear).map(([y, v]) => `<li>${y}: ${n(v)}</li>`).join("")}</ul>
<h2>Dates to remember</h2><ul>${w.moments.map(([a, b]) => `<li>${a}: ${b}</li>`).join("")}</ul>
<p><a href="/blog">Notes</a> <a href="/mcqs">MCQs</a> <a href="/topics">Topics</a> <a href="/news">Health news</a></p></main>`;
  const schema = { "@context": "https://schema.org", "@type": "VideoObject", name: `OmpathStudy Wrap ${w.year}`, description, thumbnailUrl: [image], uploadDate: `${w.published}T08:00:00+03:00`, duration: `PT${w.seconds}S`, contentUrl: `${ORIGIN}/wrap/${w.year}-wide.mp4`, url: canonical, publisher: { "@type": "Organization", name: "OmpathStudy", logo: { "@type": "ImageObject", url: `${ORIGIN}/icon-512.png` } } };
  return { title, description, canonical, body, image, schema };
}
