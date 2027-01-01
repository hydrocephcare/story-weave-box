import { Answer } from "@/components/ai/AnswerText";
import { essayParts } from "@/lib/essayLayout";

const inline = (t: string) => t.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith("**") && p.endsWith("**") && p.length > 4 ? <strong key={i} className="font-semibold">{p.slice(2, -2)}</strong> : p.replace(/\*\*/g, "")));
/** A model answer laid out the way it is marked: every part under its own heading with its marks, and one point to a line. */
export default function EssayAnswer({ text }: { text: string }) {
  const parts = essayParts(text);
  const named = parts.some((p) => p.h);
  return (
    <div className="space-y-7">
      {parts.map((p, i) => (
        <section key={i}>
          {p.h && (
            <div className="flex items-baseline justify-between gap-4 border-b border-border pb-2">
              <h4 className="min-w-0 text-lg font-bold leading-snug text-foreground sm:text-xl">{p.h}</h4>
              {p.marks ? <span className="shrink-0 text-[15px] font-semibold text-primary">{p.marks} {p.marks === 1 ? "mark" : "marks"}</span> : null}
            </div>
          )}
          {p.raw ? <div className="mt-3"><Answer text={p.raw} /></div> : p.points.length < 2 || (!named && p.points.length < 4) ? (
            <p className={p.h ? "mt-3" : ""}>{inline(p.points.join(" "))}</p>
          ) : (
            <ul className={p.h ? "mt-3 space-y-2.5" : "space-y-2.5"}>
              {p.points.map((x, k) => <li key={k} className="relative pl-5 before:absolute before:left-0 before:top-[0.68em] before:h-1.5 before:w-1.5 before:rounded-full before:bg-primary">{inline(x)}</li>)}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
