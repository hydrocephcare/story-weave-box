import HealthShell, { wrap } from "@/components/health/HealthShell";
import { ContactButtons } from "@/components/health/ContactBox";
import { POLICY } from "@/health/policy.js";
import { cn } from "@/lib/utils";

export default function HowWeWrite() {
  const row = "grid gap-x-8 gap-y-5 border-t hx-line py-8 sm:py-8 lg:grid-cols-[1fr_1.6fr]", head = "hx text-[1.35rem] leading-tight sm:text-[1.6rem]";
  return (
    <HealthShell path="/how-we-write" contact={false} title="How we write and check" lead="Who writes our health pages, what is checked, and what we do not claim.">
      <div className={cn(wrap, "py-6 sm:py-8 [&>section:first-child]:border-t-0")}>
        {POLICY.map((s) => <section key={s.h[0]} className={row}><h2 className={head}>{s.h[0]}</h2><div className="max-w-2xl space-y-5">{s.p.map((p) => <p key={p[0]} className="text-[1.0625rem] leading-relaxed text-foreground/85">{p[0]}</p>)}</div></section>)}
        <section className={row}><h2 className={head}>Found a mistake?</h2><ContactButtons text="Hello, I found a mistake on this OmpathStudy page: " /></section>
        <section className={row}><h2 className={head}>Are you a health worker?</h2><div><p className="mb-5 max-w-2xl text-[1.0625rem] leading-relaxed text-foreground/85">We are looking for doctors, clinical officers, nurses and pharmacists, in any country, who will check pages under their own name.</p><ContactButtons text="Hello, I am a health worker and I would like to check pages on OmpathStudy." /></div></section>
      </div>
    </HealthShell>
  );
}
