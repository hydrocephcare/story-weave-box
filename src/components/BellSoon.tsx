import { Suspense, lazy, useEffect, useState } from "react";
import { Bell } from "lucide-react";

const NotificationsBell = lazy(() => import("./NotificationsBell"));

/** The bell is drawn at once; its list, which needs the notes and contest code, is fetched after the page itself. */
export default function BellSoon() {
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setReady(true), 2500); return () => window.clearTimeout(t); }, []);
  const still = <button type="button" aria-label="Notifications" onClick={() => setReady(true)} className="relative inline-flex h-9 w-9 items-center justify-center rounded-md text-white/80"><Bell className="h-[18px] w-[18px]" /></button>;
  return ready ? <Suspense fallback={still}><NotificationsBell /></Suspense> : still;
}
