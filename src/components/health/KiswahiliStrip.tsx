import { Link, useLocation } from "react-router-dom";
import { translated, setLang, useLang } from "@/health/lang";

/** Pages with their own Kiswahili text. */
const OWN = /^\/(health|symptom-checker|first-aid|medicines|health-calculators|lab-results|vaccines|outbreaks|visit-plan|wellbeing|get-help|how-we-write|maswali)(\/|$)/;
export const hasKiswahili = (path: string) => OWN.test(path);

/** Shown under the menu on English pages while Kiswahili is chosen: one tap reads the page in Kiswahili. */
export default function KiswahiliStrip() {
  const lang = useLang(), { pathname, search } = useLocation();
  const answers = pathname === "/questions";
  if (lang !== "sw" || pathname.startsWith("/questions/") || hasKiswahili(pathname) || pathname.startsWith("/admin") || /translate\.goog$/.test(window.location.hostname)) return null;
  return (
    <div lang="sw" className="border-b border-border bg-muted print:hidden">
      <p className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-1 px-5 py-2.5 text-base">
        {answers ? <Link to="/maswali" className="font-bold text-primary hover:underline">Soma maswali na majibu kwa Kiswahili</Link> : <><a href={translated("sw", `https://www.ompathstudy.com${pathname}${search}`)} target="_blank" rel="noopener noreferrer" className="font-bold text-primary hover:underline">Soma ukurasa huu kwa Kiswahili</a>
        <span className="text-muted-foreground">Tafsiri ya Google</span></>}
        <button type="button" onClick={() => setLang("en")} className="ml-auto font-semibold text-muted-foreground hover:text-foreground" lang="en">Back to English</button>
      </p>
    </div>
  );
}
