import { useMemo } from "react";
import UnitExamRow from "@/components/UnitExamRow";
import { unitsByExam, useExamItems } from "@/lib/examItems";

/** The exams of the student's year on the home page, nearest first. */
export default function HomeExams({ year }: { year: number | null }) {
  const { items, loading } = useExamItems();
  const units = useMemo(() => unitsByExam(items.filter((i) => !year || i.year === year)).slice(0, 6), [items, year]);
  if (loading) return <div className="mt-5 grid gap-x-8 sm:grid-cols-2" aria-busy="true">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-[4.6rem] animate-pulse border-b border-white/15 bg-white/5" />)}</div>;
  if (!units.length) return <p className="mt-5 text-base text-white/75">No papers{year ? ` for Year ${year}` : ""} yet. Add the first one and it will show here.</p>;
  return <ul className="mt-5 grid gap-x-8 sm:grid-cols-2">{units.map((u) => <UnitExamRow key={u.unit} unit={u} year={year} dark />)}</ul>;
}
