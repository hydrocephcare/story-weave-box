import { Link } from "react-router-dom";
import { MessageCircle, Phone } from "lucide-react";
import { CONSULTANT, whatsapp } from "@/health/contact.js";
import { cn } from "@/lib/utils";

/** The ways to reach the student consultant. The first line of the message names the page, so the reader does not have to explain. */
export function ContactButtons({ about = "", text, light = false }: { about?: string; text?: string; light?: boolean }) {
  const message = text ?? `Hello, I was reading about ${about || "health"} on OmpathStudy and I have a question.`;
  return (
    <div className="flex flex-wrap gap-3">
      <a href={whatsapp(message)} target="_blank" rel="noopener noreferrer" className={cn("inline-flex h-11 items-center gap-2 rounded-lg px-5 text-base font-bold transition-opacity hover:opacity-90", light ? "bg-white text-[hsl(var(--ink))]" : "bg-primary text-primary-foreground")}><MessageCircle className="h-4 w-4" aria-hidden />WhatsApp</a>
      <a href={`tel:${CONSULTANT.phone}`} className={cn("inline-flex h-11 items-center gap-2 rounded-lg px-5 text-base font-bold transition-colors", light ? "bg-white/15 hover:bg-white/25" : "bg-foreground/[0.07] hover:bg-foreground/[0.12]")}><Phone className="h-4 w-4" aria-hidden />{CONSULTANT.shown}</a>
    </div>
  );
}

/** "Ask a person", at the end of topics, answers, news and tools. `wide` is the full-width form of the health site. */
export default function ContactBox({ about, className, wide = false }: { about?: string; className?: string; wide?: boolean }) {
  const words = <><h2 className={cn(wide ? "hx text-[1.35rem] leading-tight" : "font-serif text-2xl font-bold sm:text-[1.75rem]")}>Ask our student consultant</h2><p className={cn("max-w-xl leading-relaxed", wide ? "mt-1.5 text-base text-foreground/70" : "mt-2 text-[1.0625rem] text-white/80")}>A medical student who explains what you read, helps with your studies and points you to the right care. Not a doctor: no diagnosis, no prescriptions.</p></>;
  if (wide) return <aside aria-label="Ask our student consultant" className="site-frame border-t hx-line hx-soft py-8"><div className="mx-auto flex w-full max-w-[1180px] flex-wrap items-center justify-between gap-x-12 gap-y-5 px-5 sm:px-8"><div>{words}</div><ContactButtons about={about} /></div></aside>;
  return (
    <aside aria-label="Ask our student consultant" className={cn("rounded-2xl bg-[hsl(var(--ink))] px-6 py-8 text-white print:hidden sm:px-9", className)}>
      {words}
      <div className="mt-6"><ContactButtons about={about} light /></div>
      <Link to="/get-help" className="mt-5 inline-block text-base font-bold underline-offset-4 hover:underline">Emergency numbers and finding care</Link>
    </aside>
  );
}

/** The same offer in the middle of an article, in one quiet row between two sections. */
export function ContactLine({ about, className }: { about: string; className?: string }) {
  return <aside aria-label="Questions about this page" className={cn("my-10 flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-y hx-line py-5 print:hidden", className)}><p className="max-w-sm text-base leading-snug"><strong className="block text-[1.0625rem]">Something not clear?</strong>Ask our student consultant about {about}.</p><ContactButtons about={about} /></aside>;
}
