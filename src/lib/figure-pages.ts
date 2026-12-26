// Which pages of an uploaded paper need a picture kept. Only pages around figure questions are stored,
// so a 22 MB upload leaves a few small images instead of every page.
const FIGURE = /\b(below|shown|shows? in|pictured|picture|photograph|figure|image|illustrated|diagram|slide|arrow)\b/i;

export function figurePages(text: string, total: number, cap = 6): number[] {
  const body = String(text || "");
  if (!body || total < 1) return [];
  if (total === 1) return [1];
  const hit = new Set<number>();
  const re = /(?:^|\n)\s*(\d{1,3})\s*[.)]\s/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    if (!FIGURE.test(body.slice(m.index, m.index + 400))) continue;
    hit.add(Math.min(total, Math.floor((m.index / body.length) * total) + 1));
  }
  const ranked = [...hit].sort((a, b) => a - b);
  const keep = new Set<number>();
  for (const p of ranked) { keep.add(p); if (keep.size >= cap) break; }
  // the estimate can be a page off, so the page after is kept too while room remains
  for (const p of ranked) { if (keep.size >= cap) break; if (p < total) keep.add(p + 1); }
  return [...keep].sort((a, b) => a - b).slice(0, cap);
}
