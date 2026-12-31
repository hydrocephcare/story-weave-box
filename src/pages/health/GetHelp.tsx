import { ExternalLink, MapPin, Phone } from "lucide-react";
import HealthShell, { EmergencyBar, Part, quiet, solid } from "@/components/health/HealthShell";
import { ContactButtons } from "@/components/health/ContactBox";
import { FIND_LISTENER } from "@/health/countries.js";
import { listenerOf, useCountry } from "@/health/country";
import { HELPLINES } from "@/health/contact.js";

const PLACES = [["hospital", "Hospital"], ["clinic", "Clinic"], ["pharmacy", "Pharmacy"], ["laboratory medical", "Laboratory"], ["dentist", "Dentist"], ["counselling centre", "Counsellor"]];
const REGISTERS = [["https://kmhfr.health.go.ke/public/facilities", "Is this hospital or clinic registered?", "Kenya Master Health Facility Registry"], ["https://kmpdc.go.ke/", "Is this person a licensed doctor or dentist?", "Kenya Medical Practitioners and Dentists Council"], ["https://practice.pharmacyboardkenya.org/LicenseStatus", "Is this pharmacy licensed?", "Pharmacy and Poisons Board"]];

/** Who to call and where to go, for the reader's own country. */
export default function GetHelp() {
  const c = useCountry(), listener = listenerOf(c), more = c.id === "KE" ? HELPLINES.filter((h) => !["emergency", "befrienders"].includes(h.id)) : [];
  return (
    <HealthShell path="/get-help" contact={false} title="Get help now" hero={<EmergencyBar className="sm:py-8" />}>
      <Part title="Someone who will listen" lead="If life feels too heavy, or you think of ending it, please talk to someone today."><div className="flex flex-wrap items-center gap-x-6 gap-y-5">{listener && <a href={`tel:${listener[1]}`} className={solid}><Phone className="h-5 w-5" aria-hidden />{listener[0]}: {listener[2]}</a>}<a href={FIND_LISTENER} target="_blank" rel="noopener noreferrer" className={listener ? quiet : solid}>Free helplines by country<ExternalLink className="h-5 w-5" aria-hidden /></a></div>
        {more.length > 0 && <ul className="mt-8 grid gap-8 md:grid-cols-3">{more.map((h) => <li key={h.id}><a href={`tel:${h.call}`} className="group block"><span className="hx block text-[1.6rem] leading-none group-hover:text-primary">{h.shown}</span><span className="mt-4 block text-[1.0625rem] font-bold">{h.en[0]}</span><span className="mt-1.5 block text-base leading-snug text-foreground/65">{h.en[1]}</span></a></li>)}</ul>}</Part>
      <Part soft title="Find care near you" lead="Opens Google Maps with places around you."><ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">{PLACES.map(([q, l]) => <li key={q} className="border-b hx-line"><a href={`https://www.google.com/maps/search/${encodeURIComponent(`${q} near me`)}`} target="_blank" rel="noopener noreferrer" className="hx flex items-center justify-between py-5 text-[1.2rem] hover:text-primary">{l}<MapPin className="h-6 w-6 text-primary" aria-hidden /></a></li>)}</ul></Part>
      <Part title="Check before you pay" lead={c.id === "KE" ? "Use a doctor, clinic or pharmacy that is on the official register." : `Doctors, clinics and pharmacies have to be on an official register${c.id ? ` in ${c.name}` : " in most countries"}. Ask for the registration number and look it up.`}>{c.id === "KE" ? <ul>{REGISTERS.map(([url, q, who]) => <li key={url} className="border-t hx-line"><a href={url} target="_blank" rel="noopener noreferrer" className="group flex items-center justify-between gap-6 py-5"><span><span className="hx block text-[1.2rem] leading-snug group-hover:text-primary">{q}</span><span className="mt-1 block text-base text-foreground/60">{who}</span></span><ExternalLink className="h-6 w-6 shrink-0 text-primary" aria-hidden /></a></li>)}</ul> : <a href={`https://www.google.com/search?q=${encodeURIComponent(`official medical register check a doctor ${c.id ? c.name : "my country"}`)}`} target="_blank" rel="noopener noreferrer" className={quiet}>Find the register<ExternalLink className="h-5 w-5" aria-hidden /></a>}</Part>
      <Part soft title="Our student consultant" lead="A medical student who can explain what you read, help you prepare for a visit and tell you which kind of health worker to see. Not a doctor: no diagnosis, no prescriptions, no emergencies."><ContactButtons text="Hello, I found you on OmpathStudy and I need help with: " /></Part>
    </HealthShell>
  );
}
