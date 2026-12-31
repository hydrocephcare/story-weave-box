import { Link } from "react-router-dom";
import { MessageCircle, Phone } from "lucide-react";
import { CONSULTANT, whatsapp } from "@/health/contact.js";
import { cn } from "@/lib/utils";

/** The ways to reach the student consultant. The first line of the message names the page, so the reader does not have to explain. */
export function ContactButtons({ about = "", text, light = false }: { about?: string; text?: string; light?: boolean }) {
  const message = text ?? `Hello, I was reading about ${about || "health"} on OmpathStudy and I have a question.`;
  return (
    <div className="flex flex-wrap gap-3">
      <a href={whatsapp(message)} target="_blank" rel="noopener noreferrer" className={cn("inline-flex h-14 items-center gap-2.5 rounded-full px-7 text-lg font-bold transition-opacity hover:opacity-90", light ? "bg-white text-[hsl(var(--ink))]" : "bg-primary text-primary-foreground")}><MessageCircle className="h-5 w-5" aria-hidden />WhatsApp</a>
      <a href={`tel:${CONSULTANT.phone}`} className={cn("inline-flex h-14 items-center gap-2.5 rounded-full px-7 text-lg font-bold transition-colors", light ? "bg-white/15 hover:bg-white/25" : "bg-foreground/[0.07] hover:bg-foreground/[0.12]")}><Phone className="h-5 w-5" aria-hidden />{CONSULTANT.shown}</a>
    </div>
  );
}

/** "Ask a person", at the end of topics, answers, news and tools. `wide` is the full-width form of the health site. */
export default function ContactBox({ about, className, wide = false }: { about?: string; className?: string; wide?: boolean }) {
  const words = <><h2 className={cn(wide ? "hx text-[2.1rem] leading-[1.1] sm:text-[3.25rem]" : "font-serif text-2xl font-bold sm:text-[1.75rem]")}>Ask our student consultant</h2><p className={cn("max-w-xl leading-relaxed", wide ? "mt-4 text-xl text-foreground/70" : "mt-2 text-[1.0625rem] text-white/80")}>A medical student who explains what you read, helps with your studies and points you to the right care. Not a doctor: no diagnosis, no prescriptions.</p></>;
  if (wide) return <aside aria-label="Ask our student consultant" className="site-frame py-16 sm:py-28"><div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-end justify-between gap-x-12 gap-y-8 px-6 sm:px-10"><div>{words}</div><ContactButtons about={about} /></div></aside>;
  return (
    <aside aria-label="Ask our student consultant" className={cn("rounded-2xl bg-[hsl(var(--ink))] px-6 py-8 text-white print:hidden sm:px-9", className)}>
      {words}
      <div className="mt-6"><ContactButtons about={about} light /></div>
      <Link to="/get-help" className="mt-5 inline-block text-base font-bold underline-offset-4 hover:underline">Emergency numbers and finding care</Link>
    </aside>
  );
}
