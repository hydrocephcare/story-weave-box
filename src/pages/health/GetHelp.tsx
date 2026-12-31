import { useState } from "react";
import { ExternalLink, MapPin, Phone } from "lucide-react";
import HealthShell, { H2 } from "@/components/health/HealthShell";
import { ContactButtons } from "@/components/health/ContactBox";
import { HELPLINES, whatsapp } from "@/health/contact.js";
import { useSay } from "@/health/lang";

const PLACES = [["hospital", ["Hospital", "Hospitali"]], ["clinic", ["Clinic", "Kliniki"]], ["pharmacy", ["Pharmacy", "Duka la dawa"]], ["laboratory medical", ["Laboratory", "Maabara"]], ["dentist", ["Dentist", "Daktari wa meno"]], ["counselling centre", ["Counsellor", "Mshauri nasaha"]]] as const;
const REGISTERS = [
  ["https://kmhfr.health.go.ke/public/facilities", ["Is this hospital or clinic registered?", "Je, hospitali au kliniki hii imesajiliwa?"], ["Kenya Master Health Facility Registry, Ministry of Health", "Rejista ya Vituo vya Afya, Wizara ya Afya"]],
  ["https://kmpdc.go.ke/", ["Is this person a licensed doctor or dentist?", "Je, huyu ni daktari mwenye leseni?"], ["Kenya Medical Practitioners and Dentists Council", "Baraza la Madaktari na Madaktari wa Meno Kenya"]],
  ["https://practice.pharmacyboardkenya.org/LicenseStatus", ["Is this pharmacy licensed?", "Je, duka hili la dawa lina leseni?"], ["Pharmacy and Poisons Board", "Bodi ya Famasia na Sumu"]],
] as const;
const FIELDS = [
  ["problem", ["What is the problem?", "Tatizo ni nini?"], ["Cough for 3 weeks", "Kikohozi kwa wiki 3"]],
  ["since", ["When did it start, and is it getting worse?", "Lilianza lini, na linazidi?"], ["", ""]],
  ["tried", ["What have you tried?", "Umejaribu nini?"], ["", ""]],
  ["taking", ["Medicines you take, and allergies", "Dawa unazotumia, na mzio"], ["", ""]],
  ["history", ["Past illnesses, or pregnancy", "Magonjwa ya awali, au ujauzito"], ["", ""]],
  ["ask", ["What do you want to ask?", "Unataka kuuliza nini?"], ["", ""]],
] as const;

export default function GetHelp() {
  const say = useSay();
  const [form, setForm] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const note = FIELDS.filter(([k]) => form[k]?.trim()).map(([k, l]) => `${say(l)}\n${form[k].trim()}`).join("\n\n");
  const copy = async () => { try { await navigator.clipboard.writeText(note); setCopied(true); window.setTimeout(() => setCopied(false), 2500); } catch { setCopied(false); } };
  return (
    <HealthShell path="/get-help" contact={false} title={["Get help", "Pata msaada"]} lead={["Numbers to call now, how to find a hospital near you, and a student consultant you can write to.", "Namba za kupiga sasa, jinsi ya kupata hospitali iliyo karibu, na mshauri mwanafunzi unayeweza kumwandikia."]}>
      <section aria-labelledby="call" className="rounded-2xl bg-[hsl(var(--ink))] px-5 py-6 text-white sm:px-8 sm:py-8">
        <h2 id="call" className="font-serif text-2xl font-bold sm:text-[1.75rem]">{say(["Call now", "Piga sasa"])}</h2>
        <ul className="mt-2 divide-y divide-white/15">{HELPLINES.map((h) => <li key={h.id}><a href={`tel:${h.call}`} className="group flex items-center gap-4 py-4 sm:gap-6"><span className="w-[7.5rem] shrink-0 font-serif text-2xl font-bold leading-tight sm:w-52 sm:text-3xl">{h.shown}</span><span className="min-w-0 flex-1"><span className="block text-lg font-bold">{say([h.en[0], h.sw[0]])}</span><span className="block text-base leading-snug text-white/75">{say([h.en[1], h.sw[1]])}</span></span><Phone className="h-5 w-5 shrink-0 text-white/70 group-hover:text-white" aria-hidden /></a></li>)}</ul>
      </section>

      <H2>{say(["Talk to our student consultant", "Zungumza na mshauri wetu mwanafunzi"])}</H2>
      <p className="mt-3 max-w-3xl text-[1.0625rem] leading-relaxed">{say(["A medical student at OmpathStudy who can explain what you read, help you prepare for a clinic visit, help with your studies and tell you which kind of health worker to see.", "Mwanafunzi wa udaktari wa OmpathStudy anayeweza kukueleza ulichosoma, kukusaidia kujiandaa kwenda kliniki, kukusaidia na masomo na kukuambia ni mhudumu gani wa afya wa kumuona."])}</p>
      <p className="mt-2 max-w-3xl text-[1.0625rem] leading-relaxed text-foreground/80">{say(["The consultant is not a doctor and does not diagnose, prescribe or handle emergencies. Share only what you are comfortable with.", "Mshauri si daktari: hatambui ugonjwa, haandiki dawa wala hashughulikii dharura. Shiriki tu unachojisikia huru kusema."])}</p>
      <div className="mt-5"><ContactButtons text={say(["Hello, I found you on OmpathStudy and I need help with: ", "Habari, nimekupata kwenye OmpathStudy na nahitaji msaada kuhusu: "])} /></div>

      <H2>{say(["Find care near you", "Pata huduma karibu nawe"])}</H2>
      <p className="mt-3 text-[1.0625rem] text-foreground/80">{say(["Opens Google Maps with places around you.", "Hufungua Ramani za Google na maeneo yaliyo karibu nawe."])}</p>
      <div className="mt-4 flex flex-wrap gap-2.5">{PLACES.map(([q, l]) => <a key={q} href={`https://www.google.com/maps/search/${encodeURIComponent(`${q} near me`)}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center gap-2 rounded-full border border-border bg-background px-5 text-base font-bold hover:border-primary/60 hover:text-primary"><MapPin className="h-[18px] w-[18px] text-primary" aria-hidden />{say(l)}</a>)}</div>

      <H2>{say(["Check before you pay", "Hakikisha kabla ya kulipa"])}</H2>
      <p className="mt-3 max-w-3xl text-[1.0625rem] text-foreground/80">{say(["Use a doctor, clinic or pharmacy that is on the official register, in person or online.", "Tumia daktari, kliniki au duka la dawa lililo kwenye rejista rasmi, ana kwa ana au mtandaoni."])}</p>
      <ul className="mt-3 divide-y divide-border border-y border-border">{REGISTERS.map(([url, q, who]) => <li key={url}><a href={url} target="_blank" rel="noopener noreferrer" className="group flex items-center justify-between gap-4 py-4"><span><span className="block text-lg font-bold group-hover:text-primary">{say(q)}</span><span className="block text-base text-muted-foreground">{say(who)}</span></span><ExternalLink className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden /></a></li>)}</ul>

      <H2>{say(["Prepare for your visit", "Jiandae kwa ziara yako"])}</H2>
      <p className="mt-3 max-w-3xl text-[1.0625rem] text-foreground/80">{say(["Fill in what you can and show it to the health worker. It stays on this page only: we do not receive or keep it.", "Jaza unachoweza na umwonyeshe mhudumu wa afya. Inabaki kwenye ukurasa huu tu: hatuipokei wala kuihifadhi."])}</p>
      <div className="mt-5 grid gap-5 md:grid-cols-2">{FIELDS.map(([k, l, hint]) => <label key={k} className="block text-base font-bold">{say(l)}<textarea rows={2} value={form[k] ?? ""} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} placeholder={say(hint)} className="mt-1.5 block w-full rounded-xl border border-border bg-card px-4 py-3 text-base font-normal outline-none focus:border-primary" /></label>)}</div>
      <div className="mt-5 flex flex-wrap gap-2.5">
        <button type="button" disabled={!note} onClick={() => void copy()} className="h-12 rounded-full bg-primary px-6 text-base font-bold text-primary-foreground disabled:opacity-40">{copied ? say(["Copied", "Imenakiliwa"]) : say(["Copy my notes", "Nakili maelezo yangu"])}</button>
        <button type="button" disabled={!note} onClick={() => window.print()} className="h-12 rounded-full border border-border px-6 text-base font-bold disabled:opacity-40">{say(["Print", "Chapisha"])}</button>
        {note && <a href={whatsapp(note)} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center rounded-full border border-border px-6 text-base font-bold hover:border-primary/60">{say(["Send to the student consultant", "Tuma kwa mshauri mwanafunzi"])}</a>}
      </div>
    </HealthShell>
  );
}
