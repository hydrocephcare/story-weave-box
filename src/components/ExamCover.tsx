import { cn } from "@/lib/utils";

/** The front page of an exam or a past paper in small, so that none stands in a list without a picture: what it is, the year or the number of questions, and the time. */
export default function ExamCover({ kind, year, questions, minutes, level, className }: { kind: string; year?: string | number | null; questions?: number; minutes?: number; level?: string; className?: string }) {
  const sat = /^(19|20)\d\d/.exec(String(year ?? ""))?.[0], big = sat ?? (questions ? String(questions) : ""), under = sat ? (questions ? `${questions} questions` : level ?? "") : questions ? "questions" : level ?? "";
  return (
    <span aria-hidden className={cn("relative flex h-[6.25rem] w-[4.75rem] shrink-0 flex-col overflow-hidden rounded-[3px] bg-white text-center text-slate-900 shadow-[0_1px_2px_rgb(0_0_0/0.18),0_6px_14px_-8px_rgb(0_0_0/0.35)] ring-1 ring-black/10", className)}>
      <span className="bg-[#175c4f] px-1 py-1 text-[0.6875rem] font-bold leading-tight text-white">{kind}</span>
      <span className="flex flex-1 flex-col items-center justify-center px-1">
        {big ? <span className="text-[1.3rem] font-bold leading-none tabular-nums">{big}</span> : <span className="w-9 space-y-1">{[0, 1, 2].map((i) => <span key={i} className="block h-[3px] rounded bg-slate-300" />)}</span>}
        {under && <span className="mt-1 text-[0.6875rem] leading-tight text-slate-600">{under}</span>}
      </span>
      {(minutes || (sat && level)) && <span className="mx-2 border-t border-slate-300 py-1 text-[0.6875rem] font-semibold leading-tight">{minutes ? `${minutes} min` : level}</span>}
    </span>
  );
}
