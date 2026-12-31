import { useState } from "react";
import { CalendarPlus, Check, ExternalLink, Printer } from "lucide-react";
import HealthShell, { CountryPick, Part, button, field, quiet, wrap } from "@/components/health/HealthShell";
import { useCountry } from "@/health/country";
import { scheduleOf } from "@/health/countries.js";
import { MALARIA_COUNTIES, VISITS, WHO_VISITS, YELLOW_COUNTIES, calendar, plan } from "@/health/vaccines.js";
import { cn } from "@/lib/utils";

const today = () => new Date().toLocaleDateString("en-CA");
const day = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" });

/** The vaccines of a child with the day of every visit: the WHO schedule everywhere, and the national one where we have it. */
export default function Vaccines() {
  const country = useCountry(), national = country.id === "KE";
  const [born, setBorn] = useState(""), [county, setCounty] = useState("");
  const schedule = national ? VISITS : WHO_VISITS;
  const visits = born && born <= today() ? plan(born, national ? county : "", today(), schedule) : null, next = visits?.find((v) => !v.past);
  const save = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([calendar(visits!, "Vaccines")], { type: "text/calendar" })); a.download = "vaccines.ics"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const rows = visits ?? schedule.map((v) => ({ ...v, day: "", past: false }));
  return (
    <HealthShell path="/vaccines" about="vaccines for a child" title="When is my child's next vaccine?" hero={
      <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
        <div className="max-w-xl space-y-6"><label className="block text-base font-bold">Date of birth<input type="date" max={today()} value={born} onChange={(e) => setBorn(e.target.value)} className={cn(field, "bg-background")} /></label>
          <div className="flex flex-wrap items-center gap-3"><CountryPick />{national && <select aria-label="County" value={county} onChange={(e) => setCounty(e.target.value)} className="h-12 rounded-lg bg-foreground/[0.07] px-5 text-base font-bold"><option value="">Another county</option>{[...MALARIA_COUNTIES, ...YELLOW_COUNTIES].sort().map((c) => <option key={c}>{c}</option>)}</select>}</div></div>
        <div aria-live="polite" className="flex min-h-[15rem] flex-col justify-center rounded-xl bg-[hsl(var(--ink))] px-5 py-6 text-white sm:px-8">
          {next ? <><p className="text-base text-white/70">Next visit, {next.age[0].toLowerCase()}</p><p className="hx mt-2 text-[1.35rem] leading-tight sm:text-[1.75rem]">{day(next.day)}</p><p className="mt-4 text-base leading-relaxed text-white/85">{next.give.map((g) => g[0]).join(", ")}</p><div className="mt-5 flex flex-wrap gap-3 print:hidden"><button type="button" onClick={save} className={cn(button, "bg-white text-[hsl(var(--ink))]")}><CalendarPlus className="h-5 w-5" aria-hidden />Add to my calendar</button><button type="button" onClick={() => window.print()} className={cn(button, "bg-white/15")}><Printer className="h-5 w-5" aria-hidden />Print</button></div></>
            : <p className="hx text-[1.35rem] leading-tight sm:text-[1.6rem]">{visits ? "All the visits on this list are in the past." : "Enter the birth date to see the day of every visit."}</p>}
        </div>
      </div>}>
      <Part title={national ? "Kenya's national schedule" : "The schedule WHO recommends"} lead={national ? "Free at public health facilities." : `Every country sets its own ages and may add vaccines. Follow the schedule of ${country.id ? country.name : "your country"} where it differs.`} side={!national && <a href={scheduleOf(country)} target="_blank" rel="noopener noreferrer" className={quiet}>{country.id ? `Schedule of ${country.name}` : "Schedules by country"}<ExternalLink className="h-5 w-5" aria-hidden /></a>}>
        <ol>{rows.map((v) => (
          <li key={v.id} className={cn("grid gap-x-8 gap-y-5 border-t hx-line py-6 md:grid-cols-[17rem_1fr]", v.past && "opacity-55")}>
            <div><h3 className={cn("hx text-[1.35rem] leading-tight", next?.id === v.id && "text-primary")}>{v.age[0]}</h3>{v.day && <p className="mt-2 flex items-center gap-2 text-base text-foreground/65">{v.past && <Check className="h-5 w-5" aria-hidden />}{day(v.day)}{v.past && <span className="sr-only">, should be done</span>}</p>}</div>
            <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2">{v.give.map((g) => <li key={g[0]}><p className="text-[1.0625rem] font-bold leading-snug">{g[0]}</p><p className="mt-1 text-base leading-snug text-foreground/65">{g[1]}{!visits && g[3] && `. Only in ${(g[3] === "malaria" ? MALARIA_COUNTIES : YELLOW_COUNTIES).join(", ")}`}</p></li>)}</ul>
          </li>))}</ol>
      </Part>
      <div className="hx-soft py-8 sm:py-14"><div className={cn(wrap, "grid gap-9 md:grid-cols-3 md:gap-8")}>{[
        ["Missed a visit?", "Go as soon as you can and take the child's vaccine card. The nurse continues from where you stopped; you do not start again."],
        ["After the injection", "A sore place, a mild fever or crying for a day or two is usual. Go back at once for trouble breathing, a swollen face, a fit, or a baby who will not feed."],
        ["In pregnancy", "A tetanus and diphtheria vaccine protects mother and newborn. How many doses depends on earlier ones: ask at the first antenatal visit."],
      ].map(([h, t]) => <section key={h}><h2 className="hx text-[1.35rem] leading-tight">{h}</h2><p className="mt-4 text-[1.0625rem] leading-relaxed text-foreground/75">{t}</p></section>)}</div>
        <p className={cn(wrap, "mt-9 text-base text-foreground/55")}>{national ? "Source: Kenya National Immunization Schedule 2025, Ministry of Health." : "Source: WHO recommendations for routine immunization."}</p></div>
    </HealthShell>
  );
}
