import { useEffect, useMemo, useState } from "react";

export default function ContestCountdown({ startsAt, className = "" }: { startsAt: string; className?: string }) {
  const target = useMemo(() => new Date(startsAt).getTime(), [startsAt]);
  const [remaining, setRemaining] = useState(() => Math.max(0, target - Date.now()));
  useEffect(() => {
    const tick = () => setRemaining(Math.max(0, target - Date.now()));
    tick(); const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [target]);
  const total = Math.floor(remaining / 1000);
  const units: [number, string][] = [[Math.floor(total / 86400), "days"], [Math.floor((total % 86400) / 3600), "hours"], [Math.floor((total % 3600) / 60), "minutes"], [total % 60, "seconds"]];
  const scheduled = new Intl.DateTimeFormat("en-KE", { dateStyle: "full", timeStyle: "short", timeZone: "Africa/Nairobi" }).format(new Date(startsAt));
  return <div className={className}>
    {remaining > 0 ? <><p className="text-sm font-bold text-white/80">Contest starts in</p><div className="mt-2 grid grid-cols-4 divide-x divide-white/15">{units.map(([value, label]) => <div key={label} className="min-w-0 px-2 text-center first:pl-0"><p className="font-serif text-2xl font-bold tabular-nums text-white sm:text-3xl">{String(value).padStart(2, "0")}</p><p className="text-xs text-white/70">{label}</p></div>)}</div></> : <p className="font-bold text-white">The start time has come. Waiting for the moderator to open the round.</p>}
    <p className="mt-3 text-sm text-white/75">{scheduled}, East Africa Time</p>
  </div>;
}
