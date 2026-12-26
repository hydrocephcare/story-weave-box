import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FileText } from "lucide-react";
import { siteRows } from "@/lib/site-data";
import { buildEssayPath, getCategoryDisplayName, getYearFromCategory } from "@/lib/store";

// "Paediatrics" and "Paediatrics and Child Health" are the same unit; compare on a canonical name.
export const canonUnit = (name: string) => {
  const n = String(name || "").toLowerCase();
  const rules: [RegExp, string][] = [[/paed|pediatr/, "paediatrics"], [/obstet|gynae|gynec|o&g|obgyn/, "obgyn"], [/internal med|\bimed\b|general medicine/, "medicine"], [/surg/, "surgery"], [/psychiatr|behavio/, "psychiatry"], [/community|public health|epidemiolog/, "community"], [/patholog/, "pathology"], [/pharmacolog/, "pharmacology"]];
  return rules.find(([re]) => re.test(n))?.[1] ?? n.replace(/[^a-z0-9]+/g, " ").trim();
};

type Row = { id: string; slug: string | null; title: string; category: string | null; short_answer_questions__len?: number; long_answer_questions__len?: number };

/** Written (essay / short-answer) questions for the same unit and year as an MCQ set, shown right after the MCQs. */
export default function UnitWrittenQuestions({ category, setId }: { category: string; setId?: string }) {
  const [own, setOwn] = useState<{ path: string; count: number } | null>(null);
  useEffect(() => {
    if (!setId) return;
    let live = true;
    fetch(`/api/contribute?forSet=${encodeURIComponent(setId)}`).then((r) => (r.ok ? r.json() : null)).then((j) => { if (live && j?.essayPath) setOwn({ path: j.essayPath, count: j.written || 0 }); }).catch(() => undefined);
    return () => { live = false; };
  }, [setId]);
  const [rows, setRows] = useState<Row[]>([]);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let live = true;
    siteRows<Row>("essays", "id,slug,title,category,short_answer_questions__len,long_answer_questions__len", "created_at", 1800)
      .then((all) => {
        if (!live || !all) return;
        const unit = getCategoryDisplayName(category), year = getYearFromCategory(category);
        setRows(all.filter((r) => r.category && canonUnit(getCategoryDisplayName(r.category)) === canonUnit(unit) && getYearFromCategory(r.category) === year));
      });
    return () => { live = false; };
  }, [category]);
  if (!rows.length && !own) return null;
  return (
    <section className="mt-8 rounded-2xl border bg-card p-5" aria-label="Written questions for this unit">
      <h2 className="flex items-center gap-2 text-lg font-bold"><FileText className="h-5 w-5 text-primary" /> Written questions for this unit</h2>
      <p className="mt-1 text-sm text-muted-foreground">Essay and short-answer practice on the same topics as the MCQs above.</p>
      {own && (
        <Link to={own.path} className="mt-3 flex items-center justify-between gap-3 rounded-xl border-2 border-primary/40 bg-primary/5 px-4 py-3 text-sm font-semibold hover:bg-primary/10">
          <span>Written questions from this same paper</span><span className="shrink-0 text-xs text-primary">{own.count ? `${own.count} questions →` : "Open →"}</span>
        </Link>
      )}
      <ul className="mt-3 divide-y">
        {(all ? rows : rows.slice(0, 8)).map((r) => {
          const n = (r.short_answer_questions__len || 0) + (r.long_answer_questions__len || 0);
          return (
            <li key={r.id}>
              <Link to={buildEssayPath({ id: r.id, title: r.title, slug: r.slug })} className="flex items-center justify-between gap-3 py-3 text-sm font-medium hover:text-primary">
                <span>{r.title}</span>{n > 0 && <span className="shrink-0 text-xs text-muted-foreground">{n} questions</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      {!all && rows.length > 8 && <button type="button" onClick={() => setAll(true)} className="mt-2 text-sm font-medium text-primary hover:underline">Show all {rows.length}</button>}
    </section>
  );
}
