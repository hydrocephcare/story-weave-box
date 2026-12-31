import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { ChevronDown, Phone, X } from "lucide-react";
import HealthShell from "@/components/health/HealthShell";
import { FIRST_AID } from "@/health/firstAid.js";
import { useSay } from "@/health/lang";
import { cn } from "@/lib/utils";

/** Emergency steps. The page is part of the app's own code, so once opened it also works without internet. */
export default function FirstAid() {
  const say = useSay(), { hash } = useLocation();
  const [open, setOpen] = useState(() => hash.slice(1) || "cpr");
  useEffect(() => { if (hash) { setOpen(hash.slice(1)); document.getElementById(hash.slice(1))?.scrollIntoView(); } }, [hash]);
  return (
    <HealthShell path="/first-aid" title={["First aid", "Huduma ya kwanza"]} lead={["What to do in the first minutes, in short steps. Read it now, before you need it.", "La kufanya dakika za kwanza, kwa hatua fupi. Soma sasa, kabla hujaihitaji."]}>
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl bg-[#8f1d1d] px-5 py-4 text-white sm:px-7"><p className="mr-auto text-lg font-bold">{say(["Call for help first", "Ita msaada kwanza"])}</p>{["999", "112", "1199"].map((n) => <a key={n} href={`tel:${n}`} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-base font-bold text-[#8f1d1d]"><Phone className="h-4 w-4" aria-hidden />{n}</a>)}</div>
      <div className="mt-6 divide-y divide-border border-y border-border">
        {FIRST_AID.map((f) => {
          const on = open === f.id;
          return (
            <section key={f.id} id={f.id} className="scroll-mt-24">
              <h2><button type="button" aria-expanded={on} aria-controls={`${f.id}-steps`} onClick={() => setOpen(on ? "" : f.id)} className="flex w-full items-center justify-between gap-4 py-5 text-left font-serif text-[1.4rem] font-bold leading-tight hover:text-primary sm:text-[1.7rem]">{say(f.name)}<ChevronDown className={cn("h-6 w-6 shrink-0 text-muted-foreground transition-transform", on && "rotate-180")} aria-hidden /></button></h2>
              <div id={`${f.id}-steps`} hidden={!on} className="pb-8 lg:grid lg:grid-cols-[1.5fr_1fr] lg:gap-12">
                <ol className="space-y-4">{f.steps.map((s, i) => <li key={s[0]} className="flex gap-4 text-[1.125rem] leading-relaxed"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">{i + 1}</span><span className="pt-0.5">{say(s)}</span></li>)}</ol>
                <div className="mt-6 self-start rounded-xl bg-[#8f1d1d]/[0.07] px-5 py-4 lg:mt-0 dark:bg-[#8f1d1d]/30"><p className="text-lg font-bold">{say(["Never", "Kamwe usifanye"])}</p><ul className="mt-2 space-y-2.5">{f.stop.map((s) => <li key={s[0]} className="flex gap-2.5 text-[1.0625rem] leading-relaxed"><X className="mt-1 h-5 w-5 shrink-0 text-[#b42318]" strokeWidth={3} aria-hidden />{say(s)}</li>)}</ul></div>
              </div>
            </section>
          );
        })}
      </div>
      <p className="mt-6 text-base text-muted-foreground">{say(["A first aid course with practice is worth a day of your time. The Kenya Red Cross (1199) and St John Ambulance teach them.", "Kozi ya huduma ya kwanza yenye mazoezi inafaa. Msalaba Mwekundu Kenya (1199) na St John Ambulance hufundisha."])}</p>
    </HealthShell>
  );
}
