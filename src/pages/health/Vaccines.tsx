import { useState } from "react";
import { CalendarPlus, Printer } from "lucide-react";
import HealthShell, { H2 } from "@/components/health/HealthShell";
import { MALARIA_COUNTIES, VISITS, YELLOW_COUNTIES, calendar, plan } from "@/health/vaccines.js";
import { useLang, useSay } from "@/health/lang";
import { cn } from "@/lib/utils";

const today = () => new Date().toLocaleDateString("en-CA");
const box = "mt-1.5 h-12 w-full rounded-xl border border-border bg-card px-4 text-base font-normal outline-none focus:border-primary";

/** The vaccines of a child in Kenya, with the day of every visit. */
export default function Vaccines() {
  const say = useSay(), lang = useLang();
  const [born, setBorn] = useState(""), [county, setCounty] = useState("");
  const visits = born && born <= today() ? plan(born, county, today()) : null, next = visits?.find((v) => !v.past);
  const day = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString(lang === "sw" ? "sw-KE" : "en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
  const save = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([calendar(visits!, "Vaccines")], { type: "text/calendar" })); a.download = "vaccines.ics"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const rows = visits ?? VISITS.map((v) => ({ ...v, day: "", past: false }));
  return (
    <HealthShell path="/vaccines" about="vaccines for a child" title={["Child vaccines in Kenya", "Chanjo za mtoto Kenya"]} lead={["Enter the birth date and see the day of every visit. The vaccines are free at public health facilities.", "Weka tarehe ya kuzaliwa uone siku ya kila ziara. Chanjo ni bure katika vituo vya afya vya umma."]}>
      <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
        <label className="block min-w-0 text-base font-bold">{say(["Date of birth", "Tarehe ya kuzaliwa"])}<input type="date" max={today()} value={born} onChange={(e) => setBorn(e.target.value)} className={box} /></label>
        <label className="block min-w-0 text-base font-bold">{say(["County", "Kaunti"])}<select value={county} onChange={(e) => setCounty(e.target.value)} className={box}><option value="">{say(["Another county", "Kaunti nyingine"])}</option>{[...MALARIA_COUNTIES, ...YELLOW_COUNTIES].sort().map((c) => <option key={c}>{c}</option>)}</select></label>
      </div>
      {next && <section aria-live="polite" className="mt-7 rounded-2xl bg-[hsl(var(--ink))] px-5 py-6 text-white sm:px-8 sm:py-8"><p className="text-base text-white/75">{say(["Next visit", "Ziara ijayo"])}, {say(next.age).toLowerCase()}</p><p className="mt-1 font-serif text-3xl font-bold sm:text-4xl">{day(next.day)}</p><p className="mt-2 text-lg text-white/85">{next.give.map((g) => g[0]).join(", ")}</p>
        <div className="mt-5 flex flex-wrap gap-2.5 print:hidden"><button type="button" onClick={save} className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-base font-bold text-[hsl(var(--ink))]"><CalendarPlus className="h-5 w-5" aria-hidden />{say(["Add to my calendar", "Weka kwenye kalenda"])}</button><button type="button" onClick={() => window.print()} className="inline-flex h-12 items-center gap-2 rounded-full border border-white/35 px-6 text-base font-bold"><Printer className="h-5 w-5" aria-hidden />{say(["Print", "Chapisha"])}</button></div></section>}
      <ol className="mt-8 border-t-2 border-foreground">{rows.map((v) => (
        <li key={v.id} className={cn("border-b border-border py-5 sm:grid sm:grid-cols-[15rem_1fr] sm:gap-8", next?.id === v.id && "border-l-4 border-l-primary pl-4")}>
          <div><h2 className="font-serif text-2xl font-bold">{say(v.age)}</h2>{v.day && <p className="text-base text-muted-foreground">{day(v.day)}{v.past ? `. ${say(["Should be done", "Inapaswa kuwa imetolewa"])}` : ""}</p>}</div>
          <ul className="mt-2 space-y-2 sm:mt-0">{v.give.map((g) => <li key={g[0]}><span className="text-lg font-bold">{g[0]}</span><span className="block text-base text-foreground/75">{lang === "sw" ? g[2] : g[1]}{!visits && g[3] === "malaria" && `. ${say(["Only in", "Kaunti za"])} ${MALARIA_COUNTIES.join(", ")}`}{!visits && g[3] === "yellow" && `. ${say(["Only in", "Kaunti za"])} ${YELLOW_COUNTIES.join(", ")}`}</span></li>)}</ul>
        </li>))}</ol>
      <H2>{say(["Missed a visit?", "Umekosa ziara?"])}</H2>
      <p className="mt-3 max-w-3xl text-[1.125rem] leading-relaxed">{say(["Go as soon as you can and take the Mother and Child booklet. The nurse will continue from where you stopped. Rotavirus vaccine is not started after 1 year.", "Nenda mapema uwezavyo na ubebe kitabu cha Mama na Mtoto. Muuguzi ataendelea mlipoachia. Chanjo ya rotavirus haianzwi baada ya mwaka 1."])}</p>
      <H2>{say(["After the injection", "Baada ya sindano"])}</H2>
      <p className="mt-3 max-w-3xl text-[1.125rem] leading-relaxed">{say(["A sore place, a mild fever or crying for a day or two is usual. Go back at once for trouble breathing, a swollen face, a fit, or a baby who will not feed.", "Maumivu kidogo, homa ndogo au kulia kwa siku moja au mbili ni kawaida. Rudi mara moja mtoto akipumua kwa shida, akivimba uso, akipata degedege au akikataa kunyonya."])}</p>
      <H2>{say(["Pregnant women", "Wajawazito"])}</H2>
      <p className="mt-3 max-w-3xl text-[1.125rem] leading-relaxed">{say(["The tetanus and diphtheria vaccine (Td) is given twice in a first pregnancy and once in each later one, up to five doses.", "Chanjo ya pepopunda na dondakoo (Td) hutolewa mara mbili katika ujauzito wa kwanza na mara moja katika kila unaofuata, hadi dozi tano."])}</p>
      <p className="mt-8 text-base text-muted-foreground">{say(["Source: Kenya National Immunization Schedule 2025, Ministry of Health.", "Chanzo: Ratiba ya Kitaifa ya Chanjo Kenya 2025, Wizara ya Afya."])}</p>
    </HealthShell>
  );
}
