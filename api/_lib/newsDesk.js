// Writes, checks and saves a health report. The runner in GitHub (scripts/news/desk.mjs) finds the event and reads the sources; the
// steps here are separate requests, so each stays inside the time a request may take.
import { askGroqDraft, askGeminiReview, extractJson } from "../../supabase/functions/_shared/topicAi.js";
import { DESK_CATEGORIES, NEWS_CATEGORY, QUESTIONS_CATEGORY, QUESTION_GROUPS, SECTIONS, headingId, isSection, pack, readNewsTags, toStoryRow } from "./newsHtml.js";
import { kiswahiliTask } from "./kiswahili.js";
import { closeSentences, missingParts, problemsWith, reorderLists, repair, swapSentences, wordCount, wordsNeeded } from "./newsRules.js";

const clip = (v, n) => String(v ?? "").replace(/\s+\n/g, "\n").trim().slice(0, n);
export function cleanSources(list) {
  return (Array.isArray(list) ? list : []).slice(0, 5).map((s) => ({ name: clip(s.name, 90), url: clip(s.url, 400), title: clip(s.title, 200), date: clip(s.date, 40), text: clip(s.text, 5200), official: s.official === true }))
    .filter((s) => /^https:\/\//.test(s.url) && s.text.length > 200);
}

const VOICE = `HOW TO WRITE
- Write an original article in your own words. The sources tell you WHAT happened; never copy or lightly reword their sentences, headings or order. Do not quote.
- Use only figures, names, places and dates that appear in the sources. If the sources disagree, say so. If something is not known, say it is not known.
- Plain English for a wide audience: short sentences, everyday words, each medical term explained the first time. Calm and factual; no alarm, no politics, no praise of officials.
- No long dashes, no emoji, no questions as filler, no stock phrases, no mention of AI, of "sources" or of this instruction.
- Say early who is affected, where and when. Use exact dates, never "today" or "yesterday".`;

export function draftPrompt({ kind = "news", audience = "", title, sources, date }) {
  if (kind === "question") return audience === "medics" ? medicPrompt({ title, sources, date }) : questionPrompt({ title, sources, date });
  const guide = kind === "guide", health = kind === "health";
  const needed = wordsNeeded(sources, guide ? "training" : health ? "health" : "");
  return `You write for a medical education site read by the public and by health students all over the world. Today is ${date}.
${guide ? `Write a practical, complete guide on: ${title}.` : health ? `Write a complete, practical explainer for the public and for students, wherever they live: ${title}.` : `Write a full news explainer about this event: ${title}.`}

${VOICE}

LENGTH: ${needed + 100} to ${needed + 600} words in "body". Reach it with clear explanation and teaching, never with events, reactions or plans that the sources do not report.

SHAPE OF "body" (use "## " for headings, "- " for lists, "1. " for steps, "| a | b |" lines for tables, "**bold**" sparingly):
${guide ? `- Two opening paragraphs that answer the reader's question at once.
- 6 to 9 headed sections that follow what a reader needs next: who it is for, requirements, steps in order, costs or dates if the sources give them, common mistakes, what to do if it does not work out.
- At least one table and one list of steps.
- A last section headed "## Common questions" with four short questions in bold, each followed by its answer.`
  : health ? `- Two opening paragraphs: what it is, and why it matters to the reader.
- A headed section with the key figures in a table, only from the sources.
- Headed sections on the causes and who is at risk, the signs to look for, when to go to a health facility at once, how it is found and treated, and how to prevent it.
- "## What this means for you" with practical advice that holds in any country.
- "## For medical students" with 250 to 350 words of accurate exam-level teaching: mechanism, features, diagnosis, treatment, prevention, and one common mistake. Follow WHO practice.`
  : `- Two opening paragraphs with the facts that matter most.
- A headed section with the key figures in a table.
- Headed sections on what is happening and why. Write about the response, or about what is unknown, only if the sources do. Never say that a ministry, society, hospital or official did, said, plans or is expected to do something unless a source says so.
- "## What this means for you" with practical advice for a reader in any country: who is at risk, who is not, and what to do. Say honestly how small the risk is outside the area.
- "## For medical students" with 250 to 350 words of accurate exam-level teaching on the condition or issue: cause, spread, features, diagnosis, treatment, prevention, and one common mistake. Follow WHO practice.
Choose the wording of the other headings to fit this story, so that no two articles look the same.`}
Word most headings as the questions people type into a search engine ("Who is most at risk?"), and answer each one in its first sentence.

Reply with ONLY one JSON object:
{"title":"${health ? "clear title, 40 to 60 characters, that starts with the name of the condition. It is read in every country, so never put a country in it" : "specific headline, 45 to 95 characters, with the place and the subject a reader would search for"}","summary":"two sentences, 120 to 240 characters","section":"kenya, africa, world or training","key":["3 to 4 one-sentence points, each with a fact"],"body":"the article"}

SOURCES
${sources.map((s, i) => `[${i + 1}] ${s.name}${s.date ? `, ${s.date}` : ""}\n${s.title}\n${s.text}`).join("\n\n")}`.slice(0, 25500);
}

/** One common question, answered at once and then explained: for a worried reader first, for a student second. */
export function questionPrompt({ title, sources, date }) {
  const needed = wordsNeeded(sources, "question");
  return `You answer common health questions for a medical education site read by the public and by health students all over the world. Today is ${date}.
Answer this question completely: ${title}

${VOICE}
- Stay on this question. Another page explains the rest of the illness, so do not write a general introduction to it.
- Speak to the reader as "you". Write for someone with no medical training who may be worried: honest, kind, never frightening.
- Never name a dose of a prescription medicine, never tell the reader to start, stop or change one, and never promise a cure.
- General teaching may use accepted medical knowledge (WHO and national guidelines), but every figure must be in the sources.
- Counts of cases or deaths belong here only when the question needs them. Each one names its country and its date ("By 18 December 2026, ...").

LENGTH: ${needed + 100} to ${needed + 450} words in "body".

SHAPE OF "body" (use "## " for headings, "- " for lists, "1. " for steps, "| a | b |" lines for tables, "**bold**" sparingly):
- One opening paragraph of 40 to 60 words that answers the question fully by itself, starting with the answer and not with background.
- 4 to 6 headed sections with what the reader needs next about THIS question. Word some headings the way people ask. Use a list or a table where it makes the answer quicker to find.
- "## When to see a doctor": the danger signs that need a hospital at once as a list, then when an ordinary visit is enough.
- "## Common questions": four related questions people also ask. Each stands on its own line as **Question?** followed on the same line by its answer of one to three sentences.
- "## For medical students": 250 to 350 words of accurate exam-level teaching behind this answer: mechanism, key features, investigations, principles of management, and one common mistake.

Reply with ONLY one JSON object:
{"title":"${title.replace(/"/g, "'")}","summary":"the direct answer in two plain sentences, 120 to 240 characters, that makes sense without the question","section":"question","key":["3 to 4 one-sentence points a reader should remember"],"body":"the article"}

SOURCES
${sources.map((s, i) => `[${i + 1}] ${s.name}\n${s.title}\n${s.text}`).join("\n\n")}`.slice(0, 25500);
}

/** A question of students and clinicians: the same promise (the answer first), at the level of a ward round. */
export function medicPrompt({ title, sources, date }) {
  const needed = wordsNeeded(sources, "question");
  return `You answer the clinical questions that medical students, interns, clinical officers and nurses look up most. Today is ${date}.
Answer this question completely: ${title}

${VOICE}
- The reader knows basic medicine: use the proper terms and explain only the uncommon ones. Follow WHO practice, and say where practice in a small hospital differs from a large one.
- Name drug classes and drugs, but no doses: write that doses follow the national guideline.
- General teaching may use accepted medical knowledge, but every figure in the text must be in the sources.
- Counts of cases or deaths belong here only when the question needs them. Each one names its country and its date ("By 18 December 2026, ...").

LENGTH: ${needed + 150} to ${needed + 550} words in "body".

SHAPE OF "body" (use "## " for headings, "- " for lists, "1. " for steps, "| a | b |" lines for tables, "**bold**" sparingly):
- One opening paragraph of 40 to 70 words that answers the question fully by itself.
- 4 to 6 headed sections that follow the way a clinician thinks about THIS question: mechanism, how it presents, how it is told apart, investigations with what they show, management in the order it is done. A question about a difference has one comparison table with five or more rows; a question about management has numbered steps.
- "## Red flags": the findings that need action or a senior at once, as a list, each with what it may mean.
- "## Common questions": four related questions that students and clinicians ask. Each stands on its own line as **Question?** followed on the same line by its answer of one to three sentences.
- "## For medical students": 250 to 350 words on how this is examined: what is asked in written papers and OSCEs, a way to remember it, the reasoning examiners want, and two common mistakes.

Reply with ONLY one JSON object:
{"title":"${title.replace(/"/g, "'")}","summary":"the direct answer in two plain sentences, 120 to 240 characters, that makes sense without the question","section":"question","key":["3 to 4 one-sentence points to remember"],"body":"the article"}

SOURCES
${sources.map((s, i) => `[${i + 1}] ${s.name}\n${s.title}\n${s.text}`).join("\n\n")}`.slice(0, 25500);
}

export function fixPrompt({ report, issues, sources, date }) {
  return `Correct this article. Today is ${date}. Keep everything that is right, keep it at ${wordsNeeded(sources, report.section) + 50} words or more, and change only what the list asks for.

PROBLEMS
${issues.map((p, i) => `${i + 1}. ${p}`).join("\n")}

${VOICE}

Reply with ONLY one JSON object with the same fields: title, summary, section, key, body.

ARTICLE
${JSON.stringify(report)}

SOURCES
${sources.map((s, i) => `[${i + 1}] ${s.name}\n${s.text.slice(0, 3200)}`).join("\n\n")}`.slice(0, 25500);
}

export function cleanReport(raw) {
  const tidy = (v) => String(v ?? "").replace(/\s*\u2014\s*/g, ", ").replace(/\r/g, "").trim();
  return {
    title: tidy(raw?.title).replace(/^[-*•–]\s+/, "").replace(/\s+/g, " ").replace(/[\s.–:,-]+$/, "").slice(0, 120), summary: tidy(raw?.summary).replace(/\s+/g, " ").slice(0, 300),
    section: isSection(raw?.section) ? raw.section : "", ...(raw?.audience === "medics" ? { audience: "medics" } : {}), key: (Array.isArray(raw?.key) ? raw.key : []).map((k) => tidy(k).replace(/^[-*•–]\s+/, "").slice(0, 220)).filter(Boolean).slice(0, 5),
    // a bullet standing alone is an ordinary paragraph that was given a dash
    body: tidy(raw?.body).replace(/^# .+\n+/, "").replace(/^#{2,3} *(?:two |the )?(?:opening|introductory) paragraphs?\b.*\n+/gim, "").replace(/^(#{2,3} .*?) *\((?:≈|~|about |approx\.? )?\d+[^)]*words?\)/gim, "$1").replace(/(^|\n\n)[-*•] +([^\n]+)(?=\n\n(?![-*•] )|$)/g, (all, before, line, at, whole) => (/(?:^|\n)[-*•] [^\n]*$/.test(whole.slice(0, at)) ? all : before + line)).slice(0, 16000),
  };
}

export async function draftReport(body, env, ask = askGroqDraft) {
  const sources = cleanSources(body.sources);
  if (!sources.length) return { status: 400, data: { error: "No usable source text." } };
  const date = new Date().toISOString().slice(0, 10);
  const prompt = body.report && Array.isArray(body.issues) && body.issues.length
    ? fixPrompt({ report: cleanReport(body.report), issues: body.issues.map((x) => clip(x, 400)).slice(0, 12), sources, date })
    : draftPrompt({ kind: ["guide", "health", "question"].includes(body.kind) ? body.kind : "news", audience: body.audience, title: clip(body.title, 200), sources, date });
  const answer = await ask(prompt, { env, timeoutMs: 80000, maxTokens: 6500, temperature: 0.45 });
  let report = cleanReport(extractJson(answer.text));
  if (body.report) {
    // a correction that forgets a field, or gives back half an article, does not undo what was already there
    const old = cleanReport(body.report);
    for (const k of ["title", "summary", "section"]) report[k] ||= old[k];
    if (report.key.length < 3) report.key = old.key;
    if (wordCount(report.body) < wordCount(old.body) * 0.8) report.body = old.body;
  }
  report.section = body.kind === "guide" ? "training" : body.kind === "health" ? "health" : body.kind === "question" ? "question" : SECTIONS[body.section] ? body.section : report.section || "world";
  if (body.kind === "question") report.title = clip(body.title, 110) || report.title;
  if (body.audience === "medics" || body.report?.audience === "medics") report.audience = "medics";
  report = repair(report, sources);
  return { status: 200, data: { report, problems: problemsWith(report, sources), model: answer.model } };
}

/** Gives new wording to only those sentences that follow a source too closely. On the last try, one that stays too close is taken out. */
export async function rewordReport(body, env, ask = askGroqDraft) {
  const sources = cleanSources(body.sources), report = reorderLists(cleanReport(body.report), sources), list = closeSentences(report, sources).slice(0, 14);
  if (!list.length) return { status: 200, data: { report, problems: problemsWith(report, sources) } };
  const answer = await ask(`Say each numbered text again in your own words for a health education site. Keep every fact, name and figure and add nothing. Change the order of the ideas and the shape of the sentence, so that no more than five words in a row stay the same; a long official name may be split or shortened. Keep a leading "- " or the "| a | b |" shape of a table row. No long dashes.
Reply with ONLY one JSON object: {"lines":["text 1","text 2"]} with ${list.length} texts in the same order.

${list.map((c, i) => `${i + 1}. ${c.text}`).join("\n")}`, { env, timeoutMs: 60000, maxTokens: 3000, temperature: 0.6 });
  const whole = repair(swapSentences(report, list, extractJson(answer.text)?.lines || [], body.last === true, sources), sources);
  return { status: 200, data: { report: whole, problems: problemsWith(whole, sources), model: answer.model } };
}

/** Writes only the parts that are missing and puts them in their place, because asking for the whole article again rarely makes it longer. */
export async function growReport(body, env, ask = askGroqDraft) {
  const sources = cleanSources(body.sources), report = cleanReport(body.report);
  if (!sources.length || !report.body) return { status: 400, data: { error: "Nothing to add to." } };
  const parts = missingParts(report, sources);
  if (!parts.length) return { status: 200, data: { report, problems: problemsWith(report, sources) } };
  const wants = parts.map((p) => p.kind === "named"
    ? `- One section with the heading "${p.heading}", ${p.words} to ${p.words + 120} words: ${p.how}.`
    : p.kind === "students"
    ? `- One section with the heading "For medical students", ${p.words} to 400 words: accurate exam-level teaching on the condition or issue in this article: cause, spread or mechanism, features, diagnosis, treatment, prevention, and one common mistake. Follow WHO practice.`
    : `- ${p.count} new section${p.count > 1 ? "s" : ""}, each ${p.words} to 300 words, on useful things the article does not cover yet, such as general medical background, who is most at risk, how the condition is prevented, or what readers can do for themselves. Never add what a ministry, society, hospital or official did, said or plans. Give each its own specific heading.`).join("\n");
  const answer = await ask(`An article for a medical education site with readers all over the world needs more parts. Write only these parts:
${wants}

${VOICE}
- Do not repeat what the article already says. General health teaching may use accepted medical knowledge, but anything about this event must be in the sources, and use no figure about it that they do not give.
- Paragraphs of two to four sentences. A list with "- " where it helps.

Reply with ONLY one JSON object: {"sections":[{"h":"heading","b":"the text"}]}

ARTICLE
${report.title}
${report.body}

SOURCES
${sources.map((s, i) => `[${i + 1}] ${s.name}\n${s.title}\n${s.text}`).join("\n\n")}`.slice(0, 25500), { env, timeoutMs: 80000, maxTokens: 5000, temperature: 0.4 });
  const made = (extractJson(answer.text)?.sections || []).map((s) => ({ h: clip(s?.h, 90).replace(/^#+\s*/, "").replace(/\s*\u2014\s*/g, ", "), b: cleanReport({ body: s?.b }).body.replace(/^##+ /gm, "### ") })).filter((s) => s.h && s.b.length > 250);
  const has = new Set((report.body.match(/^## .*$/gm) || []).map((h) => h.slice(3).trim().toLowerCase()));
  const student = made.find((s) => /medical students/i.test(s.h));
  const named = parts.filter((p) => p.kind === "named").map((p) => ({ p, s: made.find((s) => s.h.toLowerCase().startsWith(p.heading.toLowerCase())) })).filter((x) => x.s);
  for (const { p, s } of named) {
    // a part that was there but too thin makes way for the new one
    const old = new RegExp(`^## ${p.heading}[^\\n]*\\n[\\s\\S]*?(?=^## |$(?![\\s\\S]))`, "im");
    report.body = report.body.replace(old, "").trim();
    const at = report.body.search(p.heading === "Common questions" ? /^## For medical students/m : /^## (?:Common questions|For medical students)/m), text = `## ${p.heading}\n\n${s.b}`;
    report.body = at < 0 ? `${report.body}\n\n${text}` : `${report.body.slice(0, at)}${text}\n\n${report.body.slice(at)}`;
  }
  const more = made.filter((s) => s !== student && !named.some((x) => x.s === s) && !has.has(s.h.toLowerCase())).map((s) => `## ${s.h}\n\n${s.b}`).join("\n\n");
  if (more) { const at = report.body.search(/^## (?:What this means for (?:Kenya|you)|When to see a doctor|For medical students|Common questions)/m); report.body = at < 0 ? `${report.body}\n\n${more}` : `${report.body.slice(0, at)}${more}\n\n${report.body.slice(at)}`; }
  if (student && !/^## For medical students/m.test(report.body)) report.body += `\n\n## For medical students\n\n${student.b}`;
  const whole = repair(cleanReport(report), sources);
  return { status: 200, data: { report: whole, problems: problemsWith(whole, sources), model: answer.model } };
}

export async function checkReport(body, env, ask = askGeminiReview) {
  const sources = cleanSources(body.sources), report = cleanReport(body.report);
  const question = report.section === "question" && report.audience === "medics" ? `This page answers the clinical question "${report.title}" for medical students and clinicians. Also flag it if the first paragraph does not answer it directly, if the management is out of order, outdated or against WHO practice, or if a finding that needs urgent action is missing from "Red flags".\n`
    : report.section === "question" ? `This page answers the question "${report.title}". Also flag it if the first paragraph does not answer that question directly, if a danger sign that needs urgent care is missing from "When to see a doctor", or if a reader could be harmed by treating at home what needs a clinic.\n` : "";
  const prompt = `${question}You are the medical editor of a health education site with readers all over the world. Check this article against its sources and against accepted medical knowledge (WHO and national guidelines).
Today is ${new Date().toISOString().slice(0, 10)}. Dates up to today are in the past, and recent events may be newer than what you know: judge them by the sources. The year and every point named in the title must be the ones the sources give, and a list the article says it reports must be the list in the sources.
Flag only real errors: a statement about the event that the sources do not support or that contradicts them; a wrong date, place or figure; wrong or unsafe medical teaching; advice that could harm; alarm that the facts do not justify; a claim about a person, organisation, programme or official response that the sources do not make, even a likely one.
Do not comment on style. Reply with ONLY one JSON object: {"important": true or false (is it worth reading for the public, patients or health students: health news, a research finding, or sound health teaching? false for business, party politics and trivia), "issues": [{"problem": "one sentence", "fix": "one sentence"}]}

ARTICLE
${JSON.stringify(report)}

SOURCES
${sources.map((s) => `${s.name}\n${s.text}`).join("\n\n")}`.slice(0, 25500);
  const answer = await ask(prompt, { env, timeoutMs: 80000, maxTokens: 2500, temperature: 0.1 });
  const parsed = extractJson(answer.text);
  if (!parsed || !Array.isArray(parsed.issues)) return { status: 503, data: { error: "The review could not be read; timeout or busy provider." } };
  const issues = parsed.issues.filter((x) => String(x?.problem || "").length > 8).map((x) => clip(`${x.problem} ${x.fix || ""}`, 400)).slice(0, 12);
  return { status: 200, data: { important: parsed.important !== false, issues, model: answer.model } };
}

export async function knownReports(db, categories = [NEWS_CATEGORY], limit = 400) {
  const rows = await db`SELECT id, slug, title, created_at, tags, cover_image_url FROM public.stories WHERE deleted_at IS NULL AND category = ANY(${categories}) ORDER BY created_at DESC LIMIT ${limit}`;
  return rows.map((r) => { const n = readNewsTags(r.tags) || {}; return { slug: r.slug, title: r.title, time: Date.parse(r.created_at), event: n.event || "", about: n.about || "", group: n.group || "", pictures: (n.pictures || []).map((p) => p.url) }; });
}

/** Every picture that a report or an answer already shows, so that none is shown twice. */
export const usedPictures = async (db) => [...new Set((await knownReports(db, DESK_CATEGORIES, 5000)).flatMap((k) => k.pictures))];

/** The address of a report: its title, cut between words. */
export const addressOf = (title) => {
  const full = String(title).split(/\s+/).map((w) => headingId(w)).filter(Boolean).join("-");
  return full.length <= 70 ? full : full.slice(0, 71).replace(/-[^-]*$/, "");
};

export async function saveReport(body, db) {
  const sources = cleanSources(body.sources), report = cleanReport(body.report);
  const problems = problemsWith(report, sources);
  if (problems.length) return { status: 422, data: { error: "The report is held: it did not pass the checks.", problems } };
  const event = headingId(body.event), question = report.section === "question";
  if (question && !QUESTION_GROUPS[body.group]) return { status: 400, data: { error: "The kind of question is missing." } };
  const known = await knownReports(db, DESK_CATEGORIES, 5000);
  // a question is answered once and for all; news of the same illness may come again after ten days
  if (question && known.some((k) => k.event === event || k.title === report.title)) return { status: 200, data: { skipped: "This question already has an answer." } };
  if (event && known.some((k) => k.event === event && Date.now() - k.time < 10 * 86_400_000)) return { status: 200, data: { skipped: "This event already has a recent report." } };
  const used = new Set(known.flatMap((k) => k.pictures));
  const pictures = (Array.isArray(body.pictures) ? body.pictures : []).filter((p) => /^https:\/\/upload\.wikimedia\.org\//.test(p?.url || "") && !used.has(p.url)).slice(0, 3)
    .map((p) => ({ url: p.url, caption: clip(p.caption, 160), credit: clip(p.credit, 100), page: clip(p.page, 300) }));
  if (!pictures.length) return { status: 422, data: { error: "The report is held: it has no picture of its own yet." } };
  const base = addressOf(report.title);
  const slug = known.some((k) => k.slug === base) ? `${base}-${new Date().toISOString().slice(0, 10)}` : base;
  const row = toStoryRow({ ...report, slug, event, sources, pictures, group: question ? body.group : "", about: question ? clip(body.about, 60) : "", topics: (Array.isArray(body.topics) ? body.topics : []).map((t) => headingId(t)).filter(Boolean).slice(0, 5), auto: true });
  const saved = await db`INSERT INTO public.stories (title, slug, content, category, published, meta_title, meta_description, cover_image_url, og_image_url, reading_time_minutes, tags)
    VALUES (${row.title}, ${row.slug}, ${row.content}, ${row.category}, true, ${row.meta_title}, ${row.meta_description}, ${row.cover_image_url}, ${row.og_image_url}, ${row.reading_time_minutes}, ${row.tags})
    RETURNING id, slug`;
  return { status: 200, data: { saved: true, slug: saved[0]?.slug || slug } };
}

/** Another first picture for one article: one of its own that fits better, or a new one that no other article shows. */
export async function changePicture(body, db) {
  const slug = clip(body.slug, 200), url = String(body.picture?.url || "");
  if (!slug || !/^https:\/\/upload\.wikimedia\.org\//.test(url)) return { status: 400, data: { error: "An article and an openly licensed picture are needed." } };
  const [row] = await db`SELECT id, tags FROM public.stories WHERE slug = ${slug} AND deleted_at IS NULL AND category = ANY(${DESK_CATEGORIES}) LIMIT 1`;
  if (!row) return { status: 404, data: { error: "There is no such article." } };
  const tags = row.tags || [], own = readNewsTags(tags)?.pictures || [], mine = own.find((p) => p.url === url);
  if (!mine && (await usedPictures(db)).includes(url)) return { status: 200, data: { skipped: "Another article shows this picture." } };
  const picture = mine || { url, caption: clip(body.picture.caption, 160), credit: clip(body.picture.credit, 100), page: clip(body.picture.page, 300) };
  if (!picture.credit) return { status: 422, data: { error: "A picture needs its credit." } };
  // the old first picture goes, unless the new one was in the article already: then the unfit one is dropped too
  const next = [...tags.filter((x) => !x.startsWith("picture:")), ...[picture, ...own.slice(1).filter((p) => p.url !== url)].map((p) => pack("picture", p.url, p.caption, p.credit, p.page))];
  await db`UPDATE public.stories SET tags = ${next}, cover_image_url = ${url}, og_image_url = ${url} WHERE id = ${row.id}`;
  return { status: 200, data: { saved: true } };
}

/** Articles written and checked by hand and kept with the code (scripts/news/launch). Only that file is published, never text from the request; one that is already there is left alone. */
export async function publishLaunch(db, rows) {
  const known = await db`SELECT slug FROM public.stories WHERE slug = ANY(${rows.map((r) => r.slug)})`;
  const have = new Set(known.map((k) => k.slug)), saved = [], held = [];
  for (const r of rows) {
    if (have.has(r.slug)) continue;
    if (!r.cover_image_url || !r.content) { held.push(r.slug); continue; }
    await db`INSERT INTO public.stories (title, slug, content, category, published, created_at, meta_title, meta_description, cover_image_url, og_image_url, reading_time_minutes, tags)
      VALUES (${r.title}, ${r.slug}, ${r.content}, ${r.category}, true, ${r.created_at}, ${r.meta_title}, ${r.meta_description}, ${r.cover_image_url}, ${r.og_image_url}, ${r.reading_time_minutes}, ${r.tags})`;
    saved.push(r.slug);
  }
  return { status: 200, data: { saved, held, already: have.size } };
}

export async function newsTask(task, body, { db, env, launch = [] }) {
  if (task === "news-known") { const [reports, pictures] = await Promise.all([knownReports(db()), usedPictures(db())]); return { status: 200, data: { reports, pictures } }; }
  if (task === "news-questions") { const [questions, pictures, news] = await Promise.all([knownReports(db(), [QUESTIONS_CATEGORY], 5000), usedPictures(db()), knownReports(db(), [NEWS_CATEGORY], 60)]); return { status: 200, data: { questions, pictures, news: news.map((n) => ({ title: n.title, time: n.time })) } }; }
  if (task === "news-draft") return draftReport(body, env);
  if (task === "news-reword") return rewordReport(body, env);
  if (task === "news-grow") return growReport(body, env);
  if (task === "news-check") return checkReport(body, env);
  if (task.startsWith("news-sw-")) return kiswahiliTask(task, body, { db, env });
  if (task === "news-launch") return publishLaunch(db(), launch);
  if (task === "news-save") return saveReport(body, db());
  if (task === "news-picture") return changePicture(body, db());
  return null;
}
