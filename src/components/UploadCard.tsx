import { Link } from "react-router-dom";
import { CheckCircle2, RotateCcw, Trash2 } from "lucide-react";
import { cancelJob, removeJob, retryJob, type Job } from "@/lib/upload-queue";

/** A circle that fills up. Without a number it turns slowly: work goes on, but nobody can say how long. */
export function Ring({ value, size = 56, label }: { value: number | null; size?: number; label: string }) {
  const r = 24, round = 2 * Math.PI * r, share = value === null ? 0.28 : Math.max(0.04, Math.min(1, value));
  return (
    <span role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value === null ? undefined : Math.round(share * 100)} className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 56 56" className={`h-full w-full ${value === null ? "animate-spin [animation-duration:2.4s] motion-reduce:animate-none" : "-rotate-90"}`} aria-hidden>
        <circle cx="28" cy="28" r={r} fill="none" strokeWidth="5" className="stroke-muted" />
        <circle cx="28" cy="28" r={r} fill="none" strokeWidth="5" strokeLinecap="round" strokeDasharray={round} strokeDashoffset={round * (1 - share)} className="stroke-primary transition-[stroke-dashoffset] duration-500" />
      </svg>
      {value !== null && <span className="absolute text-[13px] font-bold tabular-nums">{Math.round(share * 100)}%</span>}
    </span>
  );
}

/** How far a paper is: reading and sending fill the circle; after that it turns until the questions are ready. */
export function progressOf(job: Job): { value: number | null; text: string } {
  if (job.state === "queued") return { value: 0, text: "Starts in a moment" };
  if (job.state === "working") return { value: job.fraction * 0.7, text: "Adding your paper" };
  if (job.pages) return { value: 0.7 + 0.29 * (job.pages.total ? job.pages.sent / job.pages.total : 0), text: "Adding the pages" };
  return { value: null, text: "Your paper is in. We're finishing the questions" };
}

export default function UploadCard({ job, title }: { job: Job; title?: string }) {
  const stopped = job.state === "error" || job.state === "declined";
  const { value, text } = progressOf(job);
  const own = "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold";
  return (
    <li className="flex min-w-0 items-center gap-4 rounded-2xl border border-border bg-card p-4">
      {job.state === "duplicate" && !job.pages ? <CheckCircle2 className="h-12 w-12 shrink-0 text-primary" aria-hidden />
        : stopped ? <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-[5px] border-muted text-xl font-bold text-muted-foreground" aria-hidden>!</span>
          : <Ring value={value} label={`${title || job.name}: ${text}`} />}
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 break-words text-[15px] font-semibold leading-snug text-foreground">{title || job.name}</p>
        <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{stopped || (job.state === "duplicate" && !job.pages) ? job.message || "We could not add this file." : text}</p>
        {(stopped || job.slug) && <div className="mt-2 flex flex-wrap gap-2">
          {job.state === "error" && <button type="button" onClick={() => retryJob(job.id)} className={`${own} bg-primary text-primary-foreground`}><RotateCcw className="h-3 w-3" aria-hidden /> Try again</button>}
          {job.slug && <Link to={`/contributed/${job.slug}`} className={`${own} border border-border hover:border-primary hover:text-primary`}>Open the paper</Link>}
        </div>}
      </div>
      {(job.state === "queued" || job.state === "working" || stopped || (job.state === "duplicate" && !job.pages)) && (
        <button type="button" onClick={() => { if (job.state === "queued" || job.state === "working") cancelJob(job.id); void removeJob(job.id); }} aria-label={`Remove ${job.name}`} className="self-start rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground"><Trash2 className="h-4 w-4" /></button>
      )}
    </li>
  );
}
