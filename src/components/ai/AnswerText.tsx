import type { ReactNode } from "react";

/** Safe inline Markdown: links are restricted to local paths, anchors and HTTPS. */
function inline(source: string): ReactNode[] {
  const token = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  return source.split(token).filter(Boolean).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index} className="font-semibold text-foreground">{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={index} className="rounded-md bg-muted px-1.5 py-0.5 text-[0.9em]">{part.slice(1, -1)}</code>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={index}>{part.slice(1, -1)}</em>;
    if (part.startsWith("[") && part.includes("](") && part.endsWith(")")) {
      const split = part.indexOf("](");
      const label = part.slice(1, split);
      const href = part.slice(split + 2, -1).trim();
      const safe = href.startsWith("/") || href.startsWith("#") || /^https:\/\//i.test(href);
      if (safe) return <a key={index} href={href} className="font-semibold text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary" {...(/^https:\/\//i.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{label}</a>;
    }
    return <span key={index}>{part}</span>;
  });
}

const cells = (row: string) => row.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
const isDivider = (row: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(row);
const emptyPipeRow = (row: string) => cells(row).every((cell) => !cell);

/** Render model and note Markdown as structured, readable content without executing HTML. */
export function Answer({ text, compact = false }: { text: string; compact?: boolean }) {
  const lines = String(text ?? "").replace(/\r\n?/g, "\n").split("\n").map((line) => line.trimEnd());
  const out: ReactNode[] = [];
  const paragraph: string[] = [];
  const flushParagraph = (key: number) => {
    if (!paragraph.length) return;
    const content = paragraph.splice(0).join(" ");
    out.push(<p key={`p-${key}`} className="break-words leading-relaxed">{inline(content)}</p>);
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) { flushParagraph(i); continue; }

    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      flushParagraph(i);
      out.push(<hr key={i} className="my-4 border-border/80" />);
      continue;
    }

    if (line.startsWith("|")) {
      flushParagraph(i);
      const rows: string[] = [];
      let j = i;
      while (j < lines.length && lines[j].trim().startsWith("|")) {
        if (!emptyPipeRow(lines[j]) || isDivider(lines[j])) rows.push(lines[j].trim());
        j++;
      }
      const divider = rows.findIndex(isDivider);
      if (divider === 1 && rows.length >= 3) {
        const head = cells(rows[0]);
        const body = rows.slice(2).filter((row) => !isDivider(row) && !emptyPipeRow(row)).map(cells);
        out.push(
          <div key={i} className="my-4 max-w-full overflow-x-auto rounded-xl border border-border bg-card">
            <table className={`w-full min-w-[320px] border-collapse text-left ${compact ? "text-xs" : "text-sm"}`}>
              <thead className="bg-muted/80"><tr>{head.map((cell, k) => <th key={k} className="px-3 py-2.5 font-semibold text-foreground">{inline(cell)}</th>)}</tr></thead>
              <tbody>{body.map((row, k) => <tr key={k} className="border-t border-border">{head.map((_, m) => <td key={m} className="px-3 py-2.5 align-top leading-relaxed">{inline(row[m] ?? "")}</td>)}</tr>)}</tbody>
            </table>
          </div>,
        );
      } else {
        // Malformed model tables (for example rows containing only "| |") should not
        // become broken one-column tables. Keep any meaningful text readable.
        const meaningful = rows.filter((row) => !isDivider(row) && !emptyPipeRow(row)).map((row) => cells(row).filter(Boolean).join(" · ")).filter(Boolean);
        if (meaningful.length) out.push(<div key={i} className="my-2 space-y-1 text-sm">{meaningful.map((row, k) => <p key={k}>{inline(row)}</p>)}</div>);
      }
      i = j - 1;
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      flushParagraph(i);
      const level = heading[1].length;
      const cls = level === 1 ? "mt-5 text-xl" : level === 2 ? "mt-5 text-lg" : "mt-3 text-base";
      out.push(<h3 key={i} className={`${cls} font-serif font-bold leading-snug tracking-tight text-foreground first:mt-0`}>{inline(heading[2])}</h3>);
      continue;
    }

    const answer = line.match(/^(?:\*\*)?(?:Correct answer|Answer|Best answer)\s*:\s*([A-E])(?:\*\*)?\s*$/i);
    if (answer) {
      flushParagraph(i);
      out.push(<div key={i} className="my-2 inline-flex items-center gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-sm"><span className="font-semibold text-muted-foreground">Correct answer</span><span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{answer[1].toUpperCase()}</span></div>);
      continue;
    }

    const quote = line.match(/^>\s?(.*)$/);
    if (quote) {
      flushParagraph(i);
      out.push(<blockquote key={i} className="my-3 rounded-r-lg border-l-2 border-primary/60 bg-muted/40 py-2 pl-3 pr-2 text-muted-foreground">{inline(quote[1])}</blockquote>);
      continue;
    }

    const bullet = line.match(/^[-*•]\s+(.*)$/);
    if (bullet) {
      flushParagraph(i);
      out.push(<div key={i} className="flex items-start gap-2.5 pl-1"><span className="mt-[0.62em] h-1.5 w-1.5 shrink-0 rounded-full bg-primary" /><p className="min-w-0 flex-1 leading-relaxed">{inline(bullet[1])}</p></div>);
      continue;
    }

    const numbered = line.match(/^(\d+)[.)]\s+(.*)$/);
    if (numbered) {
      flushParagraph(i);
      out.push(<div key={i} className="flex items-start gap-2.5 pl-1"><span className="min-w-4 font-semibold tabular-nums text-primary">{numbered[1]}.</span><p className="min-w-0 flex-1 leading-relaxed">{inline(numbered[2])}</p></div>);
      continue;
    }

    paragraph.push(line);
  }
  flushParagraph(lines.length);
  return <div className={compact ? "space-y-2 text-sm leading-6 text-foreground" : "max-w-none space-y-3 text-[15px] leading-7 text-foreground sm:text-base"}>{out}</div>;
}
