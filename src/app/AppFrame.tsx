import { useEffect, useLayoutEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Search } from "lucide-react";
import { useTheme } from "next-themes";
import BellSoon from "@/components/BellSoon";
import { openSearch } from "@/lib/searchEvents";
import { keepOffline, saveYearQuietly } from "@/app/keepOffline";
import { useMyYear } from "@/hooks/useMyYear";
import { appOutdated, canPull, connectApp, fullScreen, onApp, tabOf, tellApp } from "@/lib/phoneApp";

const ROOTS = ["/", "/blog", "/practice", "/papers", "/me"];
const NAMES: Record<string, string> = { "/blog": "Notes", "/practice": "Practice", "/papers": "Past papers", "/me": "Me" };
const PARENT = { home: "/", notes: "/blog", practice: "/practice", papers: "/papers", me: "/me", "": "/" } as const;
const SECTION: [RegExp, string][] = [
  [/^\/mcqs/, "MCQs"], [/^\/flashcards/, "Flashcards"], [/^\/topics?/, "Topics"], [/^\/news/, "Health news"], [/^\/questions/, "Health questions"], [/^\/maswali/, "Maswali ya afya"], [/^\/health$/, "Health"], [/^\/symptom/, "Symptoms"], [/^\/conditions/, "Conditions"], [/^\/first-aid/, "First aid"], [/^\/medicines/, "Medicines"], [/^\/health-calculators/, "Health calculators"], [/^\/vaccines/, "Child vaccines"], [/^\/outbreaks/, "Outbreaks now"], [/^\/lab-results/, "Test results"], [/^\/visit-plan/, "Clinic visit"], [/^\/wellbeing/, "Mind and mood"], [/^\/get-help/, "Get help"], [/^\/stories/, "Stories"], [/^\/exams/, "Timed exams"],
  [/^\/clinical/, "Clinical"], [/^\/pharmacology/, "Pharmacology"], [/^\/contribute$/, "Upload a paper"], [/^\/my-uploads/, "My uploads"], [/^\/contributed/, "Past paper"], [/^\/login/, "Sign in"],
  [/^\/daily/, "Daily"], [/^\/(friend-zone|zone|games)/, "Friend Zone"], [/^\/account/, "Account"], [/^\/admin/, "Admin"], [/^\/wrap/, "Wrap"], [/^\/year/, "Your year"],
];
const nameOf = (path: string) => NAMES[path] ?? SECTION.find(([p]) => p.test(path))?.[1] ?? { home: "", notes: "Notes", practice: "Practice", papers: "Past papers", me: "Me", "": "OmpathStudy" }[tabOf(path)];

/** The bar at the top of the Android app, and the messages that keep Android's tabs in step with the page. */
export default function AppFrame() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { resolvedTheme } = useTheme();
  const [later, setLater] = useState(false);
  const root = ROOTS.includes(pathname);
  const { year } = useMyYear();
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  useEffect(() => { const t = window.setTimeout(() => void saveYearQuietly(year), 20000); return () => window.clearTimeout(t); }, [year]);

  useEffect(() => { connectApp(); const t = window.setTimeout(() => void keepOffline(), 5000); return () => window.clearTimeout(t); }, []);
  useEffect(() => { // a list opened without internet fills itself when the internet is back
    let missed = !navigator.onLine;
    const off = () => { missed = true; setOnline(false); };
    const on = () => { setOnline(true); if (missed && canPull(window.location.pathname)) window.location.reload(); missed = false; };
    window.addEventListener("offline", off); window.addEventListener("online", on);
    return () => { window.removeEventListener("offline", off); window.removeEventListener("online", on); };
  }, []);
  useEffect(() => {
    const go = (path: string) => navigate(path);
    (window as Window & { ompathGo?: typeof go }).ompathGo = go;
    return onApp("go", (m) => { if (typeof m.path === "string" && m.path.startsWith("/")) { if (m.path === window.location.pathname) window.scrollTo({ top: 0, behavior: "smooth" }); else go(m.path); } });
  }, [navigate]);
  useLayoutEffect(() => { tellApp("page", { path: pathname, tab: tabOf(pathname), full: fullScreen(pathname), pull: canPull(pathname), root }); }, [pathname, root]);
  useEffect(() => { tellApp("theme", { dark: resolvedTheme === "dark" }); }, [resolvedTheme]);

  if (fullScreen(pathname)) return null;
  const back = () => { if ((window.history.state as { idx?: number } | null)?.idx) navigate(-1); else navigate(PARENT[tabOf(pathname)], { replace: true }); };
  const button = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white active:bg-white/15";
  return (
    <>
      <header className="sticky top-0 z-40 flex h-14 items-center bg-[hsl(174,62%,22%)] pl-1.5 pr-2 text-white print:hidden">
        {pathname === "/" ? (
          <span className="flex min-w-0 flex-1 items-center gap-2 pl-2.5">
            <img src="/brand/mark-dark.png" alt="" width="34" height="34" className="h-[34px] w-[34px] object-contain" />
            <span className="brand-word text-lg leading-none">Ompath<span className="text-[#5eead4]">Study</span></span>
          </span>
        ) : (
          <>
            {root ? <span className="w-2.5" /> : <button type="button" onClick={back} aria-label="Back" className={button}><ArrowLeft className="h-5 w-5" aria-hidden /></button>}
            <p className="min-w-0 flex-1 truncate px-1 text-[17px] font-bold">{nameOf(pathname)}</p>
          </>
        )}
        <button type="button" onClick={() => openSearch()} aria-label="Search" className={button}><Search className="h-5 w-5" aria-hidden /></button>
        <BellSoon />
      </header>
      {!online && <p role="status" className="bg-slate-800 px-4 py-1.5 text-center text-sm font-semibold text-white">No internet. Showing what is saved on your phone.</p>}
      {root && !later && appOutdated() && (
        <div role="status" className="flex items-center gap-3 bg-[hsl(var(--highlight))] px-4 py-2.5 text-[15px] font-semibold text-slate-900">
          <span className="min-w-0 flex-1">A newer app is ready.</span>
          <button type="button" onClick={() => tellApp("update")} className="min-h-9 rounded-lg bg-slate-900 px-3.5 text-sm font-bold text-white">Update</button>
          <button type="button" onClick={() => setLater(true)} className="min-h-9 px-1 text-sm">Later</button>
        </div>
      )}
    </>
  );
}
