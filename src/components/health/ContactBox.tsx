import { Link } from "react-router-dom";
import { ChevronRight, MessageCircle, MessageSquare, Phone } from "lucide-react";
import { CONSULTANT, whatsapp } from "@/health/contact.js";
import { useSay } from "@/health/lang";
import { cn } from "@/lib/utils";

/** The ways to reach the student consultant. The first line of the message names the page, so the reader does not have to explain. */
export function ContactButtons({ about = "", text, light = false }: { about?: string; text?: string; light?: boolean }) {
  const say = useSay();
  const message = text ?? say([`Hello, I was reading about ${about || "health"} on OmpathStudy and I have a question.`, `Habari, nilikuwa nasoma kuhusu ${about || "afya"} kwenye OmpathStudy na nina swali.`]);
  const other = cn("inline-flex h-12 items-center gap-2 rounded-full border px-5 text-base font-bold transition-colors", light ? "border-white/35 text-white hover:bg-white/10" : "border-border bg-background hover:border-primary/60 hover:text-primary");
  return (
    <div className="flex flex-wrap gap-2.5">
      <a href={whatsapp(message)} target="_blank" rel="noopener noreferrer" className={cn("inline-flex h-12 items-center gap-2 rounded-full px-6 text-base font-bold transition-opacity hover:opacity-90", light ? "bg-white text-[hsl(var(--ink))]" : "bg-primary text-primary-foreground")}><MessageCircle className="h-5 w-5" aria-hidden />WhatsApp</a>
      <a href={`tel:${CONSULTANT.phone}`} className={other}><Phone className="h-[18px] w-[18px]" aria-hidden />{CONSULTANT.shown}</a>
      <a href={`sms:${CONSULTANT.phone}?body=${encodeURIComponent(message)}`} className={other}><MessageSquare className="h-[18px] w-[18px]" aria-hidden />SMS</a>
    </div>
  );
}

/** "Talk to someone", at the end of topics, answers, news and tools. */
export default function ContactBox({ about, className }: { about?: string; className?: string }) {
  const say = useSay();
  return (
    <aside aria-label={say(["Talk to someone", "Zungumza na mtu"])} className={cn("rounded-2xl bg-[hsl(var(--ink))] px-5 py-6 text-white print:hidden sm:px-8 sm:py-8", className)}>
      <h2 className="font-serif text-2xl font-bold sm:text-[1.75rem]">{say(["Have a question? Talk to our student consultant", "Una swali? Zungumza na mshauri wetu mwanafunzi"])}</h2>
      <p className="mt-2 max-w-2xl text-[1.0625rem] leading-relaxed text-white/80">{say(["A medical student who can explain what you read, help with your studies and tell you where to get care. Not a doctor: no diagnosis and no prescriptions.", "Mwanafunzi wa udaktari anayeweza kukueleza ulichosoma, kukusaidia na masomo na kukuelekeza pa kupata huduma. Si daktari: hatoi utambuzi wa ugonjwa wala dawa."])}</p>
      <div className="mt-5"><ContactButtons about={about} light /></div>
      <Link to="/get-help" className="mt-5 inline-flex items-center gap-1 text-base font-bold text-white underline-offset-4 hover:underline">{say(["Emergency numbers and how to find a hospital", "Namba za dharura na jinsi ya kupata hospitali"])}<ChevronRight className="h-4 w-4" aria-hidden /></Link>
    </aside>
  );
}
