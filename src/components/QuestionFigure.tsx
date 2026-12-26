import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ImageIcon } from "lucide-react";

export type PaperFigures = { slug: string; pages: number; have: number[]; byQuestion: Map<string, number> };
export const normQuestion = (text: string) => String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Page scans for a contributed paper's figure questions. Resolves to null for sets that are not from an uploaded paper. */
export function usePaperFigures(setId: string | undefined): PaperFigures | null {
  const [figures, setFigures] = useState<PaperFigures | null>(null);
  useEffect(() => {
    let live = true;
    setFigures(null);
    if (!setId) return;
    fetch(`/api/contribute?forSet=${encodeURIComponent(setId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!live || !j?.slug || !Array.isArray(j.figures) || !j.figures.length || !j.pages) return;
        setFigures({ slug: j.slug, pages: j.pages, have: Array.isArray(j.have) ? j.have : [], byQuestion: new Map(j.figures.map((f: { q: string; page: number }) => [f.q, f.page])) });
      })
      .catch(() => undefined);
    return () => { live = false; };
  }, [setId]);
  return figures;
}

/** The scanned page that holds this question's figure, with arrows in case the estimate is a page off. */
export default function QuestionFigure({ slug, pages, page, have = [] }: { slug: string; pages: number; page: number; have?: number[] }) {
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(page);
  useEffect(() => setN(page), [page]);
  return (
    <div className="mt-3">
      <button type="button" onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-primary hover:border-primary">
        <ImageIcon className="h-3.5 w-3.5" /> {open ? "Hide the figure" : "See the figure from the paper"}
      </button>
      {open && (
        <div className="mt-2 rounded-xl border border-border bg-card p-2">
          <img src={`/api/contribute?page=${encodeURIComponent(slug)}&n=${n}`} alt={`Scanned page ${n} of the paper, with the figure for this question`} loading="lazy" className="mx-auto max-h-[70vh] w-auto rounded-md" />
          <div className="mt-2 flex items-center justify-center gap-3 text-xs text-muted-foreground">
            <button type="button" disabled={!have.some((h) => h < n)} onClick={() => setN(Math.max(...have.filter((h) => h < n)))} aria-label="Previous page" className="rounded-full border p-1 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
            <span>Page {n} of {pages}. Not the right page? Use the arrows.</span>
            <button type="button" disabled={!have.some((h) => h > n)} onClick={() => setN(Math.min(...have.filter((h) => h > n)))} aria-label="Next page" className="rounded-full border p-1 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      )}
    </div>
  );
}
