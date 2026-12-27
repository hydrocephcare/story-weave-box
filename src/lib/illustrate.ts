import type { OwnPicture } from "@/lib/pictures";

const clean = (t: string) => t.replace(/[[\]()\n]/g, " ").replace(/\s+/g, " ").trim();
export const picturesIn = (content: string) => (content.match(/!\[[^\]]*\]\(https?:|<img\b/gi) ?? []).length;

/** Puts a note's own pictures into its text, each under a different section, so the reader meets them beside the words. Notes that already carry two or more pictures of their own are left alone. */
export function illustrate(content: string, pictures: OwnPicture[]): string {
  if (!pictures.length || picturesIn(content) >= 2) return content;
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  // places a picture can go: after the first paragraph of a main section
  const spots: number[] = [];
  lines.forEach((l, i) => {
    if (!/^#{2,3}\s/.test(l)) return;
    let j = i + 1;
    while (j < lines.length && !lines[j].trim()) j++;
    if (j >= lines.length || /^(#{1,6}\s|[-*+]\s|\d+[.)]\s|\||!\[|>|<|[A-E][.)]\s)/.test(lines[j].trim())) return;
    while (j < lines.length && lines[j].trim()) j++;
    spots.push(j);
  });
  if (spots.length < 2) return content;
  const places = [...new Set(pictures.map((_, i) => spots[Math.min(spots.length - 1, Math.floor(((i + 1) * spots.length) / (pictures.length + 1)))]))];
  places.map((at, i) => ({ at, p: pictures[i] })).sort((a, b) => b.at - a.at).forEach(({ at, p }) => {
    lines.splice(at, 0, "", `![${clean(`${p.caption} (${[p.credit, p.licence].filter(Boolean).join(", ")})`)}](${p.url(960).replace(/\(/g, "%28").replace(/\)/g, "%29")})`, "");
  });
  return lines.join("\n");
}
