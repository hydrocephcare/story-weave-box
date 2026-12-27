import { useEffect, useMemo, useState } from "react";
import { siteRows, siteRpc } from "@/lib/site-data";
import { supabase } from "@/integrations/supabase/client";
import { isPublicMcqSet } from "@/lib/content-policy";
import { canonicalUnit, examUnit, examYear, isWeekly, setPath, shortTitle, tidyTitle, type CatalogRow } from "@/lib/examMeta";

/** Sep-Dec is trimester 1, Jan-Apr trimester 2, May-Aug trimester 3: the same calendar the MKU timetable follows. */
export function currentSemester(date = new Date()): 1 | 2 | 3 {
  const month = date.getMonth() + 1;
  return month >= 9 ? 1 : month <= 4 ? 2 : 3;
}

export type CutSlot = "CAT 1" | "CAT 2" | "CAT 3" | "End of semester exam" | "Other past papers" | "Practice and weekly exams";
export const SLOTS: CutSlot[] = ["CAT 1", "CAT 2", "CAT 3", "End of semester exam", "Other past papers", "Practice and weekly exams"];

/** Which cut a title belongs to, read from the words in it. Real past papers that name no cut fall under "Other past papers". */
export function cutOf(title: string, category: string, kind: string): CutSlot {
  const text = `${title} ${category}`.toLowerCase();
  const n = /\b(?:cat|cut|midsem|mid[- ]sem(?:ester)?)\s*(?:no\.?\s*)?([1-3])\b/.exec(text)?.[1];
  if (n) return `CAT ${n}` as CutSlot;
  if (/\bcat\b|continuous assessment/.test(text)) return "CAT 1";
  if (/end of (?:the )?(?:\d+(?:st|nd|rd|th) )?sem|end[- ]sem|main exam|final exam|supplementary|end of (?:first|second|third) (?:tri|sem)|(?:first|second|third) semester exam/.test(text)) return "End of semester exam";
  return kind === "past_paper" || /\bpast (?:exam )?papers?\b/.test(text) ? "Other past papers" : "Practice and weekly exams";
}

const ORDER = { first: 1, second: 2, third: 3 } as const;
export function semesterOf(title: string, category: string): 1 | 2 | 3 | null {
  const text = `${title} ${category}`;
  const m = /(?:sem(?:ester)?|trimester|tri)\s*([1-3])\b/i.exec(text);
  if (m) return Number(m[1]) as 1 | 2 | 3;
  const w = /\b(first|second|third)\s+(?:sem(?:ester)?|trimester)\b/i.exec(text);
  return w ? ORDER[w[1].toLowerCase() as keyof typeof ORDER] : null;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export type PaperDate = { month: number; day: number | null; year: number | null };
/** When a paper was sat, if its title says so: "27 November 2018", "June 2023", "CAT 2 12/10/2024". Null when no month is named. */
export function paperDate(title: string): PaperDate | null {
  const word = /\b(?:(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?)?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b\.?(?:\s+(\d{1,2})(?:st|nd|rd|th)?(?!\d))?,?\s*((?:19|20)\d{2})?/gi;
  for (const m of title.matchAll(word)) {
    // "may" and "march" are also ordinary words: they count as months only beside a day or a year
    if (/^(?:may|march)$/i.test(m[2]) && !m[1] && !m[3] && !m[4]) continue;
    const day = Number(m[1] || m[3]) || null;
    return { month: MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, day: day && day <= 31 ? day : null, year: Number(m[4]) || null };
  }
  const digits = /\b(\d{1,2})[./-](\d{1,2})[./-]((?:20)?\d{2})\b/.exec(title);
  if (digits && Number(digits[1]) <= 31 && Number(digits[2]) >= 1 && Number(digits[2]) <= 12) return { month: Number(digits[2]), day: Number(digits[1]), year: Number(digits[3].length === 2 ? `20${digits[3]}` : digits[3]) };
  return null;
}

export const CUTS = SLOTS.slice(0, 4);
export type ExamItem = { id: string; title: string; href: string; slot: CutSlot; unit: string; year: number | null; sem: 1 | 2 | 3 | null; byMonth: boolean; date: PaperDate | null; real: boolean; questions: number; examYear: string; university: string | null };

const make = (raw: string, category: string, rest: Omit<ExamItem, "sem" | "byMonth" | "date">): ExamItem => {
  const said = semesterOf(raw, category), date = rest.real ? paperDate(raw) : null;
  // a paper that names no semester but gives its month goes where that month falls in the calendar
  return { ...rest, date, sem: said ?? (date ? currentSemester(new Date(2026, date.month - 1, 15)) : null), byMonth: !said && !!date };
};

export function buildItems(rows: CatalogRow[], papers: any[], shared: any[]): ExamItem[] {
  const out: ExamItem[] = [], seen = new Set<string>();
  for (const r of rows) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    const real = (r.kind === "past_paper" || /\bpast paper\b/i.test(r.title) || (!!paperDate(r.title)?.year && CUTS.includes(cutOf(r.title, r.category, r.kind)))) && !isWeekly(r.title, r.category);
    out.push(make(r.title, r.category, {
      id: r.id, title: shortTitle(r.title, r.category), href: r.kind === "bank" ? `/mcqs/${(r.slug || "").trim() || r.id}` : setPath(r),
      slot: cutOf(r.title, r.category, r.kind), unit: canonicalUnit(examUnit(r.category)), year: examYear(r.category, r.title), real,
      questions: r.question_count, examYear: /^(?:19|20)\d\d/.test(String(r.exam_year)) ? String(r.exam_year) : "", university: r.university,
    }));
  }
  for (const p of papers) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    const count = [p.mcqs, p.essay_questions, p.short_answer_questions, p.long_answer_questions].reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0);
    out.push(make(`${p.title} ${p.exam_type || ""}`, p.category || "", {
      id: p.id, title: shortTitle(p.title, p.category || ""), href: `/papers/${p.slug || p.id}`, slot: cutOf(`${p.title} ${p.exam_type || ""}`, p.category || "", "past_paper"),
      unit: canonicalUnit(examUnit(p.category || "General")), year: Number(p.academic_year) || examYear(p.category || "", p.title), real: true, questions: count, examYear: String(p.exam_year || ""), university: null,
    }));
  }
  for (const c of shared) {
    if (/course (?:outline|curriculum)/i.test(c.title)) continue;
    out.push(make(c.title, "", {
      id: `shared-${c.slug}`, title: tidyTitle(c.title), href: `/contributed/${c.slug}`, slot: cutOf(`${c.assessment} ${c.title}`, "", "past_paper"),
      unit: canonicalUnit(c.unit), year: c.year, real: true, questions: c.question_count, examYear: c.exam_year || "", university: c.university,
    }));
  }
  return out;
}

/** Every real paper and practice set with its unit, semester and cut. `failed` is true when the catalogue could not be read. */
export function useExamItems() {
  const [rows, setRows] = useState<CatalogRow[] | null>(null);
  const [papers, setPapers] = useState<any[]>([]);
  const [shared, setShared] = useState<any[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    siteRpc<CatalogRow>("exam_catalog").then((d) => (d ? { data: d, error: null } : (supabase as any).rpc("exam_catalog", undefined, { get: true }))).then(({ data, error }: { data: CatalogRow[] | null; error: unknown }) => {
      if (!live) return;
      if (error || !data) { setFailed(true); setRows([]); return; }
      setRows(data.filter(isPublicMcqSet).filter((r) => r.question_count > 0));
    });
    const columns = "id,title,slug,category,academic_year,exam_year,exam_type,mcqs,essay_questions,short_answer_questions,long_answer_questions";
    siteRows("full_papers", columns, "created_at", 600)
      .then((d) => (d ? { data: d, error: null } : (supabase as any).from("full_papers").select(columns).eq("published", true).is("deleted_at", null)))
      .then(({ data, error }: { data: any[] | null; error: unknown }) => { if (live && !error) setPapers(data || []); }).catch(() => undefined);
    fetch("/api/contribute").then((r) => (r.ok ? r.json() : { papers: [] })).then((d) => { if (live) setShared(d.papers || []); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  const items = useMemo(() => buildItems(rows || [], papers, shared), [rows, papers, shared]);
  return { items, loading: rows === null, failed: failed && papers.length === 0 };
}

export const slotName = (s: CutSlot) => (s === "End of semester exam" ? "Main exam" : s);
export type UnitExams = { unit: string; items: ExamItem[]; real: number; cuts: CutSlot[]; next: { slot: CutSlot; days: number; from: PaperDate } | null };

/** Days until the same day and month come round again. A month without a day counts from its middle; a sitting stays "now" for a week after. */
export function daysUntil(d: PaperDate, now = new Date()): number {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  let at = Date.UTC(now.getFullYear(), d.month - 1, d.day ?? 15);
  if (at < today - 7 * 86_400_000) at = Date.UTC(now.getFullYear() + 1, d.month - 1, d.day ?? 15);
  return Math.max(0, Math.round((at - today) / 86_400_000));
}

/** The units of a year: first those whose exam month comes round soonest, then those with the most real papers. */
export function unitsByExam(items: ExamItem[], now = new Date()): UnitExams[] {
  const units = new Map<string, ExamItem[]>();
  for (const i of items) units.set(i.unit, [...(units.get(i.unit) ?? []), i]);
  return [...units].map(([unit, list]) => {
    const dated = list.filter((i) => i.real && i.date && CUTS.includes(i.slot)).map((i) => ({ slot: i.slot, days: daysUntil(i.date!, now), from: i.date! })).sort((a, b) => a.days - b.days);
    return { unit, items: list, real: list.filter((i) => i.real).length, cuts: CUTS.filter((c) => list.some((i) => i.slot === c)), next: dated[0] ?? null };
  }).sort((a, b) => (a.next?.days ?? 999) - (b.next?.days ?? 999) || b.real - a.real || b.cuts.length - a.cuts.length || b.items.length - a.items.length);
}

export const monthName = (d: PaperDate) => new Date(2026, d.month - 1, 1).toLocaleDateString("en-GB", { month: "long" });
