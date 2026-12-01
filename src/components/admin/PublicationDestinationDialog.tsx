import { Button } from "@/components/ui/button";

export type PublicationDestination = "mcq_library" | "past_papers" | "exam_center" | "full_papers";

const OPTIONS: { value: PublicationDestination; label: string; description: string }[] = [
  { value: "mcq_library", label: "MCQ Library", description: "Self-paced practice with instant answers." },
  { value: "past_papers", label: "Past Papers", description: "Archive this assessment as a previous paper." },
  { value: "exam_center", label: "Exam Center", description: "Make it available as an assessment." },
  { value: "full_papers", label: "Full Papers", description: "List it in the complete examination-paper collection." },
];

export function PublicationDestinationDialog({
  open, value, onChange, onCancel, onConfirm, allowed = OPTIONS.map((o) => o.value), title = "Where should this content be published?", busy = false,
}: {
  open: boolean;
  value: PublicationDestination[];
  onChange: (value: PublicationDestination[]) => void;
  onCancel: () => void;
  onConfirm: () => void;
  allowed?: PublicationDestination[];
  title?: string;
  busy?: boolean;
}) {
  if (!open) return null;
  const options = OPTIONS.filter((o) => allowed.includes(o.value));
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/55 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="publication-destination-title" className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-border bg-background p-5 shadow-2xl sm:rounded-3xl sm:p-6">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">Publishing destinations</p>
        <h2 id="publication-destination-title" className="mt-2 font-serif text-2xl font-bold">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Select every section where learners should find this content. You can choose more than one.</p>
        <div className="mt-5 space-y-2">
          {options.map((option) => {
            const checked = value.includes(option.value);
            return <label key={option.value} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${checked ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"}`}>
              <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked ? [...value, option.value] : value.filter((v) => v !== option.value))} className="mt-1 h-4 w-4 accent-primary" />
              <span className="min-w-0"><span className="block text-sm font-semibold">{option.label}</span><span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{option.description}</span></span>
            </label>;
          })}
        </div>
        {!value.some((v) => allowed.includes(v)) && <p className="mt-3 text-xs font-medium text-destructive">Select at least one destination to continue.</p>}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button onClick={onConfirm} disabled={busy || !value.some((v) => allowed.includes(v))}>{busy ? "Publishing…" : "Continue to publish"}</Button>
        </div>
      </section>
    </div>
  );
}
