// Reads the feeds and decides which events matter. No network here, so all of it is tested with saved examples.
const decode = (s) => String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;|&rsquo;|&#8217;/g, "'").replace(/&nbsp;|&#160;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const tag = (xml, ...names) => { for (const n of names) { const m = new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, "i").exec(xml); if (m && decode(m[1])) return decode(m[1]); } return ""; };

/** RSS, RDF, Atom and the WHO list, all turned into { title, url, text, date }. */
import { regionsIn } from "../../src/lib/world.js";
import { HEALTH_NEWSROOMS, SERIOUS } from "../../api/_lib/newsRules.js";
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
/** One health newsroom may carry a story alone, unless it is about an outbreak, deaths or an accusation. */
export const aloneIsEnough = (i) => HEALTH_NEWSROOMS.has(hostOf(i.url)) && !SERIOUS.test(i.title);

/** The address of a site's feed as its own front page gives it, for when the saved one has moved. */
export function feedOnPage(html, base) {
  const links = [...String(html).matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).filter((l) => /application\/(?:rss|atom)\+xml/i.test(l) && !/comments/i.test(l));
  const hrefs = links.map((l) => /href=["']([^"']+)["']/i.exec(l)?.[1]).filter(Boolean).map((h) => { try { return new URL(h.replace(/&amp;/g, "&"), base).href; } catch { return ""; } }).filter((h) => h && hostOf(h) === hostOf(base));
  return hrefs.find((h) => /health/i.test(h)) || hrefs[0] || "";
}

export function readFeed(source, raw) {
  const items = [];
  if (source.kind === "who") {
    // the list sometimes has raw line breaks inside its texts, which strict JSON does not allow
    const data = JSON.parse(String(raw).replace(/[\u0000-\u001f]+/g, " "));
    for (const v of data.value || []) items.push({ title: decode(v.OverrideTitle || v.Title), url: `https://www.who.int/emergencies/disease-outbreak-news/item/${String(v.UrlName || v.ItemDefaultUrl || "").replace(/^\//, "")}`, text: decode(v.Summary || v.Overview || ""), date: v.PublicationDateAndTime || v.PublicationDate });
  } else if (source.kind === "sitemap") {
    // a list of addresses: the title is given, or is read from the address itself
    for (const [, x] of String(raw).matchAll(/<url(?:\s[^>]*)?>([\s\S]*?)<\/url>/gi)) {
      const url = tag(x, "loc"), slug = url.split(/[?#]/)[0].split("/").filter(Boolean).pop() || "";
      items.push({ title: tag(x, "news:title") || (/^[a-z0-9]+(?:-[a-z0-9]+){3,}$/i.test(slug) ? slug.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()) : ""), url: decode(url), text: "", date: tag(x, "news:publication_date", "lastmod") });
    }
  } else {
    for (const m of String(raw).matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)) {
      const x = m[2];
      const url = tag(x, "link") || /<link[^>]*rel="alternate"[^>]*href="([^"]+)"/i.exec(x)?.[1] || /<link[^>]*href="([^"]+)"/i.exec(x)?.[1] || tag(x, "guid", "id");
      items.push({ title: tag(x, "title"), url: decode(url), text: tag(x, "content:encoded", "description", "summary", "content"), date: tag(x, "pubDate", "dc:date", "published", "updated") });
    }
  }
  return items.filter((i) => i.title.length > 12 && /^https?:\/\//.test(i.url)).map((i) => ({ ...i, text: i.text.slice(0, 1500), time: Date.parse(i.date) || 0, source: source.id, name: source.name, official: Boolean(source.official), region: source.region }));
}

const HEALTH = /\b(outbreak|epidemic|pandemic|disease|virus|viral|infection|bacteri|vaccin|immuni[sz]|cholera|measles|polio|mpox|ebola|marburg|malaria|tubercul|hiv|aids|dengue|chikungunya|yellow fever|rift valley|anthrax|plague|typhoid|hepatitis|mening|kala.?azar|leishman|influenza|flu\b|covid|nipah|mers|lassa|rabies|cancer|diabet|hypertens|stroke|heart|kidney|maternal|newborn|antibiotic|antimicrobial|resistan|drug|medicine|hospital(?!it)|doctor|nurse|clinical officer|interns?\b|internship|patient|health|surgery|transplant|malnutrition|poison|contaminat|snakebite|mental|sickle|dialysis|c-section|caesarean|cesarean|pregnan|childbirth|breast ?(?:feed|milk)|starvation|hunger|food safety|sick|symptom|treatment|therap|dementia|alzheimer|parkinson|epilep|autis|asthma|allerg|obes|psychosis|depressi|anxiety|suicid|addict|endometrio|menopaus|blood|bone marrow|genetic|crispr|gene edit|neurolog|pharmac|clinic|medic|air pollution|sha\b|kmpd[cu]\b|kemsa\b|drown)\w*/i;
const NOT_NEWS = /\b(horoscope|football|premier league|champions league|\w+ vs?\.? \w+|celebrity|recipe|podcast|quiz|crossword|obituar|dating|betting|stock market|opinion|letters? to|in pictures|photo gallery|watch:|live updates|newsletter|webinar|vacanc|tender|call for (?:papers|applications)|job|staffers|fifa|air ?strikes?|christmas|antitrust|licenses|acquires)\b/i;
const DISEASES = ["ebola", "bundibugyo", "marburg", "cholera", "measles", "polio", "mpox", "malaria", "tuberculosis", "hiv", "dengue", "chikungunya", "yellow fever", "rift valley fever", "anthrax", "plague", "typhoid", "hepatitis", "meningitis", "kala-azar", "leishmaniasis", "influenza", "covid", "nipah", "mers", "lassa", "rabies", "diphtheria", "pertussis", "zika", "hantavirus", "brucellosis", "trachoma", "cancer", "diabetes", "hypertension", "sickle cell", "malnutrition", "botulism", "methanol", "aflatoxin", "snakebite"];
const COUNTIES = ["mombasa", "kwale", "kilifi", "tana river", "lamu", "taita taveta", "garissa", "wajir", "mandera", "marsabit", "isiolo", "meru", "tharaka nithi", "embu", "kitui", "machakos", "makueni", "nyandarua", "nyeri", "kirinyaga", "murang'a", "kiambu", "turkana", "west pokot", "samburu", "trans nzoia", "uasin gishu", "elgeyo marakwet", "nandi", "baringo", "laikipia", "nakuru", "narok", "kajiado", "kericho", "bomet", "kakamega", "vihiga", "bungoma", "busia", "siaya", "kisumu", "homa bay", "migori", "kisii", "nyamira", "nairobi", "dadaab", "kakuma"];
const NEAR = ["uganda", "tanzania", "ethiopia", "somalia", "south sudan", "sudan", "rwanda", "burundi", "congo", "drc"];
const FAR = ["nigeria", "ghana", "south africa", "zambia", "malawi", "mozambique", "angola", "cameroon", "chad", "madagascar", "egypt", "india", "china", "pakistan", "bangladesh", "brazil", "germany", "france", "united kingdom", "britain", "england", "united states", "indonesia", "gaza", "saudi arabia", "japan", "australia", "mexico"];
const has = (text, w) => new RegExp(`(^|[^a-z])${w.replace(/[- ]/g, "[- ]")}(?![a-z])`, "i").test(text);
const found = (text, list) => list.filter((w) => has(text, w));

const STOP = new Set("the a an of in on to for and or as at by with from is are was were be has have had its it this that after over more than new says say said how why what who will can not no but about into amid up out kenya kenyan health ministry who world organization cases case deaths death people disease outbreak news 2025 2026 2027".split(" "));
const bag = (t) => new Set(String(t).toLowerCase().replace(/[^a-z0-9' -]/g, " ").split(/[\s-]+/).filter((w) => w.length > 2 && !STOP.has(w)));

export function describe(item) {
  const text = `${item.title}. ${item.text}`;
  return {
    ...item,
    diseases: found(item.title, DISEASES).length ? found(item.title, DISEASES) : found(text, DISEASES).slice(0, 2),
    counties: found(text, COUNTIES),
    kenya: item.region === "kenya" ? !found(item.title, [...NEAR, ...FAR]).length || has(item.title, "kenya") : has(text, "kenya"),
    places: found(item.title, [...NEAR, ...FAR]).length ? found(item.title, [...NEAR, ...FAR]) : found(text, [...NEAR, ...FAR]).slice(0, 2),
    bag: bag(item.title),
  };
}

const fresh = (item, now, days) => item.time && now - item.time <= days * 86_400_000 && item.time - now < 86_400_000;

function same(a, b) {
  const shared = [...a.bag].filter((w) => b.bag.has(w)).length;
  const close = shared / Math.max(1, Math.min(a.bag.size, b.bag.size));
  const illness = a.diseases.some((d) => b.diseases.includes(d));
  const place = a.counties.some((c) => b.counties.includes(c)) || a.places.some((p) => b.places.includes(p)) || (a.kenya && b.kenya && !a.places.length && !b.places.length);
  const elsewhere = a.kenya !== b.kenya && a.places.length + b.places.length > 0;
  return (close >= 0.6 && shared >= 3) || (illness && place && !elsewhere && (shared >= 1 || a.counties.length > 0));
}

/** Points for how much a story matters to readers, who live all over the world. Where it happened counts for little; what happened counts for much. */
export function weigh(group) {
  const text = group.map((i) => `${i.title}. ${i.text}`).join(" ");
  const kenya = group.some((i) => i.kenya);
  const sites = new Set(group.map((i) => i.source)).size;
  let n = 0;
  n += kenya || group.some((i) => i.region === "world") ? 20 : 16;
  if (group.some((i) => i.counties.length) && kenya) n += 6;
  if (/\b(outbreak|epidemic|pandemic|declare[sd]?|emergency|alert)\b/i.test(text)) n += 22;
  if (/\b(killed|deaths?|died|dead|fatal)\b/i.test(text)) n += 8;
  if (/\b(first case|first time|confirmed|new strain|spread)\b/i.test(text)) n += 6;
  if (/\b(approv\w+|rollout|roll out|launch\w*|guideline|recommend\w*|recall\w*|banned)\b/i.test(text)) n += 9;
  if (/\b(strike|interns?|medical students?|medical schools?|licen[cs]\w+|kmpdc|kmpdu|sha\b|kemsa)\b/i.test(text) && kenya) n += 12;
  if (group.some((i) => i.official)) n += 12;
  if (group.some((i) => i.source === "who-don")) n += 10;
  n += Math.min(18, (sites - 1) * 6);
  if (group.some((i) => i.diseases.length)) n += 5;
  // medical studies and safety notices teach students something, wherever they come from
  if (/\b(study|trial|scientists|researchers|recall\w*|linked to|treatment|therapy|test|guideline|surgery|risk)\b/i.test(group[0].title)) n += 14;
  if (/\b(mice|mouse model|in rats|preprint|preclinical|shares|stock|earnings|lawsuit)\b/i.test(group[0].title)) n -= 25;
  return n;
}

/** Readers live everywhere: after a story from one part of the world, the next one from the same part needs a few points more to come first. */
export function spread(events, step = 7) {
  const left = [...events], out = [], told = new Map(), partOf = (e) => (e.kenya ? "kenya" : regionsIn(e.title)[0] ?? "");
  while (left.length) {
    const worth = (e) => e.score - (partOf(e) ? step * (told.get(partOf(e)) ?? 0) : 0);
    const best = left.reduce((a, b) => (worth(b) > worth(a) ? b : a)); left.splice(left.indexOf(best), 1); out.push(best);
    if (partOf(best)) told.set(partOf(best), (told.get(partOf(best)) ?? 0) + 1);
  }
  return out;
}

export const eventKey = (group) => {
  const lead = group[0], disease = lead.diseases[0] || [...lead.bag].slice(0, 3).join("-");
  const place = lead.counties[0] || (lead.kenya && !lead.places.length ? "kenya" : lead.places[0]) || (lead.kenya ? "kenya" : "world");
  return `${disease}-${place}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
};

/**
 * The events worth a report, most important first.
 * known: [{ event, title, time }] already on the site. An event is written again only after `again` days, as a new report on a changed situation.
 */
/** What was published in the last day, news and guides apart: a day full of guides is still a day without news. */
export function countDay(known, guideEvents, now = Date.now()) {
  const day = known.filter((k) => now - k.time < 86_400_000), guides = day.filter((k) => guideEvents.has(k.event)).length;
  return { news: day.length - guides, guides };
}

/** Large sums and counts in a title ("Sh150m", "322,000"): two titles with the same one and a word in common tell one story. */
const sums = (t) => new Set((String(t).toLowerCase().replace(/(\d),(?=\d{3})/g, "$1").match(/\d+(?:\.\d+)?/g) || []).filter((n) => Number(n) >= 50 && !/^20[12]\d$/.test(n)));
export function sameStory(a, b) {
  const x = bag(a), y = bag(b), shared = [...x].filter((w) => y.has(w) && !/^\d+$/.test(w)).length, sum = [...sums(a)].some((n) => sums(b).has(n));
  return shared >= 4 || (sum && shared >= 1);
}

export function pickEvents(items, { now = Date.now(), days = 4, known = [], max = 4, least = 45, again = 10, dropped = () => {} } = {}) {
  const keep = (why, test) => (e) => test(e) || (dropped(why, e), false);
  const seen = new Set();
  const usable = items.filter((i) => { const k = i.url.replace(/[?#].*$/, ""); if (seen.has(k)) return false; seen.add(k); return fresh(i, now, days) && HEALTH.test(`${i.title} ${i.text.slice(0, 300)}`) && !NOT_NEWS.test(i.title) && !/^STAT\+/.test(i.title); }).map(describe).sort((a, b) => Number(b.official) - Number(a.official) || b.time - a.time);
  const groups = [];
  for (const item of usable) { const g = groups.find((x) => x.some((y) => same(y, item))); if (g) g.push(item); else groups.push([item]); }
  const old = known;
  // the same illness in the same country is the same story, however the two were named
  const wordsOf = (t) => new Set(String(t).toLowerCase().replace(/\bdrc\b|democratic republic of (?:the )?congo/g, "congo").split(/[^a-z]+/));
  const told = known.filter((k) => now - k.time < again * 86_400_000).map((k) => wordsOf(`${k.event} ${k.title}`));
  const covered = (e) => { const i = e.items[0]; return i.diseases.length > 0 && told.some((w) => [...wordsOf(e.event)].every((x) => w.has(x) || (e.kenya && !i.diseases.join(" ").toLowerCase().includes(x) && w.has("kenya")))); };
  const events = groups
    .map((g) => ({ event: eventKey(g), score: weigh(g), kenya: g.some((i) => i.kenya), items: g.slice(0, 6), title: g[0].title }))
    // general papers mention a hospital or a virus in passing: a headline has to be about health, or an official body has to name the illness
    .filter(keep("headline not about health", (e) => e.items.some((i) => HEALTH.test(i.title) || (i.official && i.diseases.length > 0))))
    .filter(keep("too few points", (e) => e.score >= least))
    .filter(keep("one site only", (e) => e.items.some((i) => i.official || aloneIsEnough(i)) || new Set(e.items.map((i) => hostOf(i.url))).size >= 2))
    .filter(keep("already told", (e) => !old.some((k) => now - k.time < again * 86_400_000 && (k.event === e.event || e.items.some((i) => sameStory(i.title, k.title))))))
    .filter(keep("already told", (e) => !covered(e)))
    .sort((a, b) => b.score - a.score)
    .filter((e, i, all) => all.findIndex((x) => x.event === e.event) === i);
  return spread(events).slice(0, max);
}

/** The readable text of an article page, for checking facts. It is never shown or stored. */
export function pageText(html) {
  const bare = String(html).replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, " ");
  const clean = bare.replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, " ");
  const lines = (part) => [...part.matchAll(/<(p|li|h1|h2|h3|td|th)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].map((m) => decode(m[2])).filter((t) => t.length > 1);
  // sentences, not menus or lists of other stories
  const prose = (list) => list.filter((t) => t.length > 80 && /[.!?]/.test(t)).join(" ").length;
  // some sites put only their "read also" boxes in <article>: the first part that holds most of the page's sentences is the story
  const parts = [/<article\b[\s\S]*?<\/article>/i, /<article\b[\s\S]*<\/article>/i, /<main\b[\s\S]*<\/main>/i].map((r) => r.exec(clean)?.[0]).filter(Boolean).concat(clean, bare).map(lines);
  const most = Math.max(...parts.map(prose));
  return (parts.find((p) => prose(p) >= most * 0.6) || []).join("\n").slice(0, 14000);
}
/** Whether a page's text is about the story: a list of links or a cookie notice is not a source. */
export function isAbout(text, title) {
  const want = [...bag(title)], got = bag(text);
  return text.length >= 600 && want.length > 0 && want.filter((w) => got.has(w)).length >= Math.max(2, Math.ceil(want.length * 0.5));
}
