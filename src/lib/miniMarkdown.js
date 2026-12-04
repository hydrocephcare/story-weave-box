// A small markdown renderer for notes that ship with the site. It is plain JavaScript so the build-time
// prerender (Node) and the app (browser) produce the same HTML. It handles what the notes use:
// headings, paragraphs, bold/italic/code, bullet and numbered lists (nested), checkbox lists, tables and rules.
// Everything is escaped first, so a note can never inject markup.
//
// With { questions: true } it also lays out practice questions the way a student wants them:
//   - an MCQ ("**1. Stem?**", then A. B. C. D. options, then "**Answer: C.** why") becomes a card with tappable options and the
//     answer and reasoning behind a "Show answer" button;
//   - a short question followed by its answer ("**3. Name the four domains.**" and a paragraph) becomes a tap-to-open answer;
//   - "Key points" and "Learning objectives" sections become a highlighted card, and "**Core rule:**"-style lines become call-outs.
// Past papers do not use this: they have their own layout (PaperBody).

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const slugify = (s) => String(s).toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function inline(text) {
  let t = esc(text);
  // [text](/path) is an in-site link (class note-link, so the note page can remember where you were);
  // Markdown images must be handled before links, otherwise ![alt](url) becomes a broken text/link.
  // Restrict remote images to HTTPS so notes cannot load insecure mixed-content resources.
  t = t.replace(/!\[([^\]]*)\]\((https:\/\/[^)\s]+)\)/g, (_, alt, src) =>
    `<img class="note-inline-image" src="${src}" alt="${alt}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`);
  // [text](https://...) opens in a new tab.
  t = t.replace(/\[([^\]]+)\]\((\/[^)\s]*|https?:\/\/[^)\s]+)\)/g, (_, label, href) => (href.startsWith("/")
    ? `<a class="note-link" href="${href}">${label}</a>`
    : `<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`));
  t = t.replace(/`([^`]+)`/g, "<code>$1</code>");
  t = t.replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/(^|[^*])\*([^*\s][^*]*)\*(?!\*)/g, "$1<em>$2</em>");
  return t;
}

const LIST = /^(\s*)([-*]|\d+\.)\s+(.*)$/;

function parseList(lines, start, indent) {
  const first = lines[start].match(LIST);
  const ordered = /\d+\./.test(first[2]);
  const startAt = ordered ? parseInt(first[2], 10) : 1;
  let html = "";
  let i = start;
  while (i < lines.length) {
    const m = lines[i].match(LIST);
    if (!m || m[1].length !== indent || /\d+\./.test(m[2]) !== ordered) break;
    let text = m[3];
    let box = "";
    const cb = text.match(/^\[( |x)\]\s+(.*)$/i);
    if (cb) { box = `<input type="checkbox" disabled ${cb[1].toLowerCase() === "x" ? "checked " : ""}/> `; text = cb[2]; }
    i++;
    let more = "";
    let nested = "";
    for (;;) {
      // indented lines under an item (a model answer, a second sentence) belong to that item, also after a blank line
      let j = i;
      while (j < lines.length && !lines[j].trim()) j++;
      const l = lines[j];
      if (l === undefined) break;
      const lead = l.match(/^(\s*)/)[1].length;
      const asList = l.match(LIST);
      if (asList && lead > indent) { const [sub, after] = parseList(lines, j, lead); nested += sub; i = after; continue; }
      if (!asList && lead > indent && !/^\s*\|/.test(l)) { more += `<br />${inline(l.trim())}`; i = j + 1; continue; }
      // a blank line, then the next item of the same list: keep it in this list (so numbering carries on)
      if (j > i && asList && lead === indent && /\d+\./.test(asList[2]) === ordered) i = j;
      break;
    }
    html += `<li>${box}${inline(text)}${more}${nested}</li>`;
  }
  const tag = ordered ? "ol" : "ul";
  return [`<${tag}${ordered && startAt !== 1 ? ` start="${startAt}"` : ""}>${html}</${tag}>`, i];
}

function table(rows) {
  // Split only on unescaped pipes; a leading/trailing pipe is optional in Markdown.
  const cells = (r) => {
    let line = r.trim().replace(/^\|/, "").replace(/\|$/, "");
    const out = [];
    let cell = "";
    let escaped = false;
    for (const ch of line) {
      if (ch === "|" && !escaped) { out.push(cell.trim()); cell = ""; }
      else if (ch === "\\" && !escaped) { cell += ch; escaped = true; continue; }
      else { cell += ch; }
      escaped = false;
    }
    out.push(cell.trim());
    return out;
  };
  const head = cells(rows[0]);
  const body = rows.slice(2).map(cells).filter((r) => r.some((cell) => cell.length));
  const columns = head.length;
  const alignments = cells(rows[1]).map((cell) => cell.startsWith(":") && cell.endsWith(":") ? "center" : cell.endsWith(":") ? "right" : "left");
  const allRows = [head, ...body];
  const columnLengths = head.map((_, index) => Math.max(...allRows.map((row) => (row[index] ?? "").replace(/<[^>]*>/g, "").length), 0));
  const longestCell = Math.max(0, ...allRows.flat().map((cell) => cell.replace(/<[^>]*>/g, "").length));
  const meanCellLength = body.length && columns ? body.flat().reduce((sum, cell) => sum + cell.length, 0) / (body.length * columns) : 0;
  // Fit short tables to the viewport; reserve scrolling for genuinely wide or text-heavy data.
  const needsScroll = columns > 3 || (columns >= 3 && (longestCell > 72 || meanCellLength > 34));
  const tableClass = needsScroll ? "note-table-wide" : "note-table-fit";
  const th = head.map((cell, i) => `<th scope="col" style="text-align:${alignments[i] || "left"}">${inline(cell)}</th>`).join("");
  const tr = body.map((row) => `<tr>${head.map((label, i) => {
    const value = row[i] ?? "";
    return `<td style="text-align:${alignments[i] || "left"}">${inline(value)}</td>`;
  }).join("")}</tr>`).join("");
  const hint = needsScroll ? '<p class="note-table-hint" aria-hidden="true">Swipe horizontally to compare columns</p>' : "";
  return `<div class="note-table ${tableClass}" data-columns="${columns}" role="region" aria-label="Data table" tabindex="0">${hint}<table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></div>`;
}

// ---------- practice questions ----------
const Q_BOLD = /^\*\*\s*(?:Question\s*|Q)?(\d{1,3})\s*[.):]\s*(.+?)\s*\*\*\s*$/i;
const Q_PLAIN = /^(?:Question\s*|Q)(\d{1,3})\s*[.):]\s*(.+?)\s*$/i;
// "**1.** stem": only the number in bold, the way the Year 4 notes are written
const Q_BOLDNUM = /^\*\*\s*(\d{1,3})\s*[.):]\s*\*\*\s+(.+?)\s*$/;
const Q_NUM = /^(\d{1,3})[.)]\s+(.+?)\s*$/;
const OPT = /^\\s*(?:[-*]\\s+)?\\(?([A-Ea-e])[.)]\\s+(.*?)\\s*$/;
/** Options written on one line, "A. one · B. two · **C. three**": split into [letter, text] pairs, or null when the line is not like that. */
export function inlineOptions(line) {
  const t = String(line ?? "").trim();
  if (!/^\**\s*\(?[A-Ea-e][.)]\s/.test(t) || !/\s·\s/.test(t)) return null;
  const out = [];
  for (const part of t.split(/\s+·\s+/)) {
    const m = part.trim().replace(/^\*\*\s*/, "").replace(/\s*\*\*$/, "").match(/^\(?([A-Ea-e])[.)]\s+(.+)$/);
    if (!m) return null;
    out.push([m[1].toUpperCase(), m[2].trim()]);
  }
  return out.length >= 2 ? out : null;
}
const ANS = /^\*{0,2}\s*(?:correct\s+)?answer\s*:?\s*\*{0,2}\s*:?\s*\(?([A-Ea-e])\)?\s*[.)]?\s*\*{0,2}\s*(.*)$/i;
const EXPL = /^\*{0,2}\s*(?:explanation|rationale|reasoning)\s*:?\s*\*{0,2}\s*:?\s*(.*)$/i;
const MODEL = /^\*{0,2}\s*(?:model\s+answer|suggested\s+answer|answer)\s*:?\s*\*{0,2}\s*:?\s*(.*)$/i;
const isBlock = (l) => /^(#{1,4}\s|-{3,}\s*$|\s*\||>)/.test(l);

function questionStart(line) {
  const t = line.trim();
  const m = t.match(Q_BOLDNUM) || t.match(Q_BOLD) || t.match(Q_PLAIN) || t.match(Q_NUM);
  return m ? { n: m[1], stem: m[2].replace(/\*\*/g, "").trim() } : null;
}
const nextNonBlank = (lines, i) => { let j = i; while (j < lines.length && !lines[j].trim()) j++; return j; };

/** "Question, options, answer" starting at line i, or null. Returns [html, nextIndex]. */
function mcqBlock(lines, i) {
  const q = questionStart(lines[i]);
  if (!q) return null;
  let j = i + 1;
  const stem = [q.stem];
  // a stem that runs on to a second line
  while (j < lines.length && lines[j].trim() && !OPT.test(lines[j]) && !isBlock(lines[j]) && !questionStart(lines[j]) && stem.length < 3) stem.push(lines[j++].trim());
  j = nextNonBlank(lines, j);
  const opts = [];
  while (j < lines.length && (inlineOptions(lines[j]) || OPT.test(lines[j]))) {
    const inl = inlineOptions(lines[j]);
    if (inl) opts.push(...inl); else { const m = lines[j].match(OPT); opts.push([m[1].toUpperCase(), m[2]]); }
    j++;
  }
  if (opts.length < 2) return null;
  let k = nextNonBlank(lines, j);
  let letter = null;
  const why = [];
  const a = k < lines.length ? lines[k].trim().match(ANS) : null;
  if (a) {
    letter = a[1].toUpperCase();
    const sameAsOption = (t) => { const o = opts.find((x) => x[0] === letter); const n = (v) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]+/g, ""); return Boolean(o) && n(t).length > 0 && n(o[1]).startsWith(n(t).slice(0, 24)); };
    if (a[2] && !sameAsOption(a[2])) why.push(a[2].replace(/\*+\s*$/, "").replace(/^\*+\s*/, "").replace(/^(?:explanation|rationale)\s*:?\s*/i, ""));
    k++;
    // explanation lines directly after the answer
    while (k < lines.length && lines[k].trim() && !questionStart(lines[k]) && !isBlock(lines[k]) && !OPT.test(lines[k])) {
      const e = lines[k].trim().match(EXPL);
      why.push(e ? e[1] : lines[k].trim());
      k++;
    }
    j = k;
  }
  const letters = opts.map((o) => o[0]);
  const reveal = letter && letters.includes(letter);
  const optHtml = opts.map(([l, t]) => `<li class="qa-opt" data-l="${l}"${reveal ? ` role="button" tabindex="0"` : ""}><span class="qa-l">${l}</span><span>${inline(t.replace(/\*\*/g, ""))}</span></li>`).join("");
  const right = reveal ? opts.find((o) => o[0] === letter)[1].replace(/\*\*/g, "") : "";
  const explain = why.join(" ").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
  const ansHtml = reveal
    ? `<details class="qa-ans"><summary>Show answer</summary><div class="qa-a"><p><strong>Answer: ${letter}.</strong> ${inline(right)}</p>${explain ? `<p class="qa-why">${inline(explain)}</p>` : ""}</div></details>`
    : "";
  return [`<div class="qa qa-mcq"${reveal ? ` data-correct="${letter}"` : ""}><p class="qa-q"><span class="qa-n">${esc(q.n)}</span><span>${inline(stem.join(" "))}</span></p><ul class="qa-opts">${optHtml}</ul>${ansHtml}</div>`, j];
}

/** "Short question" followed by its answer paragraph(s): the answer opens on tap. */
function recallBlock(lines, i) {
  const t = lines[i].trim();
  const m = t.match(Q_BOLD);
  if (!m) return null;

  // Notes commonly put a blank line between the question and its answer.
  // Skip that separator, then collect the answer until the next question or heading.
  let j = i + 1;
  while (j < lines.length && !lines[j].trim()) j++;
  const body = [];
  while (j < lines.length && !questionStart(lines[j]) && (!isBlock(lines[j]) || /^\s*\|/.test(lines[j])) && !/^\*\*\s*(?:Question\s*|Q)?\d/.test(lines[j].trim())) {
    if (!lines[j].trim()) {
      const next = nextNonBlank(lines, j + 1);
      if (next >= lines.length || questionStart(lines[next]) || isBlock(lines[next]) || /^\*\*\s*(?:Question\s*|Q)?\d/.test(lines[next].trim())) break;
      body.push("");
      j++;
      continue;
    }
    body.push(lines[j++]);
  }
  if (!body.some((line) => line.trim())) return null;
  const first = body.findIndex((line) => line.trim());
  const model = body[first].trim().match(MODEL);
  if (model) body[first] = model[1] || "";
  const inner = mdToHtml(body.join("\n")).html;
  return ['<details class="qa qa-recall"><summary><span class="qa-n">' + esc(m[1]) + '</span><span class="qa-q">' + inline(m[2].replace(/\*\*/g, "")) + '</span><span class="qa-show">Click to view answer</span></summary><div class="qa-a">' + inner + '</div></details>', j];
}
const CALLOUT = /^\*\*(core rule|remember|key point|key points|exam tip|high yield|high-yield|red flag|red flags|safety|important|mnemonic|clinical pearl|pearl|tip|warning|note)\b[^*]*\*\*/i;
const CARD_HEADING = /^(key points?|learning objectives?|objectives?|at a glance|high[- ]yield( points)?|summary)$/i;

// "### Question 3" on its own line, then the stem, the options (one per line) and the answer: read as the question "**3.** stem" so it becomes a card
const QUESTION_HEADING = /^#{3,4}\\s+Question\\s+(\\d{1,3})\\s*$/i;\nconst NUMBERED_MCQ_HEADING = /^#{3,4}\\s+(\\d{1,3})[.)]\\s+(.+?)\\s*$/;
function foldQuestionHeadings(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const numbered = lines[i].match(NUMBERED_MCQ_HEADING);
    if (numbered) {
      let optionAt = i + 1;
      while (optionAt < lines.length && !lines[optionAt].trim()) optionAt++;
      // Older papers use numbered headings followed by Markdown-bulleted A–E options.
      if (optionAt < lines.length && OPT.test(lines[optionAt])) {
        out.push("**" + numbered[1] + ".** " + numbered[2].trim());
        continue;
      }
    }
    const m = lines[i].match(QUESTION_HEADING);
    if (!m) { out.push(lines[i]); continue; }
    let j = i + 1;
    while (j < lines.length && !lines[j].trim()) j++;
    if (j >= lines.length || isBlock(lines[j]) || LIST.test(lines[j])) { out.push(lines[i]); continue; }
    // the stem may run over several paragraphs before the first option: join them
    const stem = [];
    let k = j;
    while (k < lines.length && !OPT.test(lines[k]) && !isBlock(lines[k]) && !/^#{2,4}\s/.test(lines[k])) { if (lines[k].trim()) stem.push(lines[k].trim()); k++; }
    if (k < lines.length && OPT.test(lines[k]) && stem.length) { out.push(`**${m[1]}.** ${stem.join(" ")}`, ""); i = k - 1; continue; }
    out.push(`**${m[1]}.** ${lines[j].trim()}`);
    i = j;
  }
  return out;
}

/** Markdown to HTML. Returns { html, headings } where headings lists the ## sections for a table of contents. */
export function mdToHtml(source, { skipTitle = false, questions = false } = {}) {
  let lines = String(source).replace(/\r\n/g, "\n").split("\n");
  if (questions) lines = foldQuestionHeadings(lines);
  if (skipTitle) { const first = lines.findIndex((l) => l.trim()); if (first >= 0 && /^#\s/.test(lines[first])) lines.splice(first, 1); }
  const out = [];
  const headings = [];
  let card = false;
  let inQuestions = false; // under a heading about questions: only there is "bold line + paragraph" read as a question and its answer
  const closeCard = () => { if (card) { out.push("</div>"); card = false; } };
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      const id = slugify(h[2].replace(/\*+/g, ""));
      closeCard();
      if (level <= 2) inQuestions = /question|practice|recall|quiz|mcq|viva|osce|test yourself|self[- ]check/i.test(h[2]);
      if (level === 2) headings.push({ id, text: h[2].replace(/\*+/g, "") });
      out.push(`<h${level} id="${id}">${inline(h[2])}</h${level}>`);
      if (questions && level <= 3 && CARD_HEADING.test(h[2].replace(/\*+/g, "").replace(/^\d+\.\s*/, "").trim())) { out.push('<div class="note-card">'); card = true; }
      i++; continue;
    }
    // A standalone Markdown image: accept HTTPS image URLs from trusted note sources, not just Wikimedia.
    const pic = line.match(/^!\[([^\]]*)\]\((https:\/\/[^)\s]+)\)\s*$/);
    if (pic) { out.push(`<figure class="note-figure"><img src="${esc(pic[2])}" alt="${esc(pic[1])}" loading="lazy" decoding="async" referrerpolicy="no-referrer" /><figcaption>${esc(pic[1])}</figcaption></figure>`); i++; continue; }
    if (/^-{3,}\s*$/.test(line)) { out.push("<hr />"); i++; continue; }
    if (/^>\s?/.test(line)) {
      const quoted = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) quoted.push(lines[i++].replace(/^>\s?/, ""));
      out.push(`<blockquote><p>${inline(quoted.join(" "))}</p></blockquote>`); continue;
    }
    const separatorRow = (value) => /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(value ?? "");
    const hasTableSeparator = separatorRow(lines[i + 1]);
    if (hasTableSeparator && line.includes("|")) {
      const rows = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) rows.push(lines[i++]);
      if (rows.length >= 2) { out.push(table(rows)); continue; }
    }
    // A pipe-led non-table line should remain readable as prose.
    if (/^\s*\|/.test(line)) { out.push(`<p>${inline(line.replace(/^\s*\|\s*/, "").replace(/\|/g, " · "))}</p>`); i++; continue; }
    if (questions) {
      const mcq = mcqBlock(lines, i);
      if (mcq) { closeCard(); out.push(mcq[0]); i = mcq[1]; continue; }
      const recall = inQuestions ? recallBlock(lines, i) : null;
      if (recall) { closeCard(); out.push(recall[0]); i = recall[1]; continue; }
    }
    if (LIST.test(line)) {
      const [html, next] = parseList(lines, i, line.match(LIST)[1].length);
      out.push(html); i = next; continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|-{3,}\s*$|\s*\||>)/.test(lines[i]) && !LIST.test(lines[i])) para.push(lines[i++]);
    // a line that ends with two spaces keeps its line break
    const html = para.map((l, k) => inline(l.trim()) + (k < para.length - 1 && / {2,}$/.test(l) ? "<br />" : "")).join(" ").replace(/<br \/> /g, "<br />");
    out.push(questions && CALLOUT.test(para[0].trim()) ? `<p class="callout">${html}</p>` : `<p>${html}</p>`);
  }
  closeCard();
  // pictures that follow each other are grouped so they can sit side by side
  const html = out.join("\n").replace(/(?:<figure class="note-figure">[\s\S]*?<\/figure>\s*){2,}/g, (run) => `<div class="fig-row fig-${Math.min((run.match(/<figure /g) || []).length, 4)}">${run.trim()}</div>`);
  return { html, headings };
}
