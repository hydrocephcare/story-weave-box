import { lazy, Suspense, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import StickyRail from "@/components/StickyRail";

const StudyPanel = lazy(() => import("@/components/StudyPanel"));

/**
 * The study desk is desktop-only. Do not mount its data hooks, Drive viewer,
 * file shelf or timetable queries on phones/tablets where the rail is hidden.
 * Load the desktop panel as a separate chunk so it cannot block the page bundle.
 */
export default function RailLayout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const viewed = pathname.match(/^\/(?:year|timetable)\/(?:year-)?([1-6])/);
  const [wide, setWide] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(min-width: 1280px)").matches
  );

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1280px)");
    const update = () => setWide(media.matches);
    update();
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", update);
      return () => media.removeEventListener("change", update);
    }
    media.addListener(update);
    return () => media.removeListener(update);
  }, []);

  return (
    <div className="mx-auto w-full max-w-[1760px] xl:grid xl:grid-cols-[minmax(0,1fr)_320px] xl:gap-6 xl:pr-6">
      <div className="min-w-0">{children}</div>
      {wide && (
        <aside className="hidden xl:block" aria-label="Study desk">
          <StickyRail className="py-6">
            <Suspense fallback={<div className="py-6" aria-hidden="true"><div className="h-32 animate-pulse rounded-xl bg-muted/50" /><div className="mt-3 h-40 animate-pulse rounded-xl bg-muted/50" /></div>}>
              <StudyPanel year={viewed ? Number(viewed[1]) : undefined} />
            </Suspense>
          </StickyRail>
        </aside>
      )}
    </div>
  );
}
