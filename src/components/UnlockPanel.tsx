import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Gift, Loader2, LockOpen } from "lucide-react";
import { getJobs, initQueue, subscribe } from "@/lib/upload-queue";
import { verifyCode } from "@/lib/access";

const KEY = "ompath_upload_unlock";
const NEEDED = 3;
type Saved = { code: string; expires_at: string; redeemed: boolean } | null;
const read = (): Saved => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } };

/** Upload three accepted papers, get premium for two weeks: no payment. */
export default function UnlockPanel({ compact = false, bar = false }: { compact?: boolean; bar?: boolean }) {
  const jobs = useSyncExternalStore(subscribe, getJobs);
  const items = useMemo(() => jobs.filter((j) => j.state === "uploaded" && j.slug && j.token).map((j) => ({ slug: j.slug, token: j.token })), [jobs]);
  const [status, setStatus] = useState<{ have: number; processing: number } | null>(null);
  const [saved, setSaved] = useState<Saved>(read);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => { void initQueue(); }, []);
  const itemKey = items.map((i) => i.slug).join(",");
  useEffect(() => {
    if (!items.length || saved) { setStatus(null); return; }
    let live = true, timer = 0;
    const check = async () => {
      try {
        const r = await fetch("/api/contribute", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "unlock", items }) });
        const d = await r.json();
        if (live && r.ok) { setStatus({ have: d.have || 0, processing: d.processing || 0 }); if (d.processing) timer = window.setTimeout(check, 12000); }
      } catch { if (live) timer = window.setTimeout(check, 20000); }
    };
    void check();
    return () => { live = false; window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemKey, !!saved]);

  const have = Math.min(status?.have ?? 0, NEEDED);
  const claim = async () => {
    setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/contribute", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "unlock", claim: true, items }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not unlock just now.");
      const res = await verifyCode(d.code);
      const next = { code: d.code, expires_at: d.expires_at, redeemed: res.ok };
      localStorage.setItem(KEY, JSON.stringify(next)); setSaved(next);
      if (!res.ok) setMessage("Your pass is ready. Sign in, then enter this code under Unlock with a code.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Could not unlock just now."); }
    setBusy(false);
  };

  const active = saved && new Date(saved.expires_at).getTime() > Date.now();
  if (bar) {
    return (
      <div className="fixed inset-x-0 bottom-0 z-30 px-3 pb-3 sm:px-6" aria-label="Upload to unlock">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 rounded-2xl border border-border bg-card/95 p-3 shadow-[0_8px_30px_rgba(0,0,0,0.12)] backdrop-blur sm:flex-nowrap sm:p-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">{active ? <LockOpen className="h-5 w-5" aria-hidden /> : <Gift className="h-5 w-5" aria-hidden />}</span>
          <div className="min-w-0 flex-1">
            <p className="text-xl font-bold leading-none text-foreground">{active ? `Premium until ${new Date(saved!.expires_at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : have >= NEEDED ? "14 days ready" : "0 days"}</p>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="flex w-16 gap-1" aria-label={`${have} of ${NEEDED} papers accepted`}>{Array.from({ length: NEEDED }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < have || active ? "bg-primary" : "bg-muted"}`} />)}</span>
              <span className="truncate rounded-full border border-border px-2.5 py-0.5 text-xs text-muted-foreground">Upload {NEEDED} papers for 14 days of Premium</span>
            </div>
            {!!status?.processing && <p className="mt-1 text-xs text-muted-foreground">Checking {status.processing} paper{status.processing > 1 ? "s" : ""}…</p>}
            {message && <p role="status" className="mt-1 text-xs text-foreground">{message}</p>}
          </div>
          {have >= NEEDED && !active && <button type="button" onClick={claim} disabled={busy} className="inline-flex shrink-0 items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-60">{busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <LockOpen className="h-4 w-4" aria-hidden />} Unlock premium</button>}
        </div>
      </div>
    );
  }
  return (
    <section className={`${compact ? "mt-4" : "mt-8"} overflow-hidden rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/10 via-card to-card p-5`} aria-label="Upload to unlock">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">{active ? <LockOpen className="h-5 w-5" aria-hidden /> : <Gift className="h-5 w-5" aria-hidden />}</span>
        <div className="min-w-0 flex-1">
          {active ? (
            <>
              <p className="font-serif text-lg font-bold text-foreground">Premium unlocked until {new Date(saved!.expires_at).toLocaleDateString(undefined, { day: "numeric", month: "long" })}</p>
              <p className="mt-1 text-sm text-muted-foreground">Thank you for sharing. Your pass code is <span className="font-mono font-bold text-foreground">{saved!.code}</span>{saved!.redeemed ? "." : ". Sign in and enter it under “Unlock with a code” to switch it on."}</p>
            </>
          ) : (
            <>
              <p className="font-serif text-lg font-bold text-foreground">Upload {NEEDED} papers, unlock premium for 2 weeks</p>
              <p className="mt-1 text-sm text-muted-foreground">No payment. Each paper must be a real, new question paper. Copies of papers already on the site do not count.</p>
              <div className="mt-3 flex items-center gap-2" aria-label={`${have} of ${NEEDED} papers accepted`}>
                {Array.from({ length: NEEDED }, (_, i) => <span key={i} className={`h-2.5 flex-1 rounded-full transition-colors ${i < have ? "bg-primary" : "bg-muted"}`} />)}
                <span className="ml-1 text-xs font-bold tabular-nums text-muted-foreground">{have}/{NEEDED}</span>
              </div>
              {!!status?.processing && <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" aria-hidden /> Checking {status.processing} paper{status.processing > 1 ? "s" : ""}…</p>}
              {have >= NEEDED && <button type="button" onClick={claim} disabled={busy} className="mt-3 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-60">{busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <LockOpen className="h-4 w-4" aria-hidden />} Unlock premium</button>}
            </>
          )}
          {message && <p role="status" className="mt-2 text-sm text-foreground">{message}</p>}
        </div>
      </div>
    </section>
  );
}
