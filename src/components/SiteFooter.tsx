import { useCampusPlan } from "@/lib/campus";
import { openReadingTools } from "@/components/AccessibilityTools";
import { useEffect, useState, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, Mail, MessageCircle, Phone } from "lucide-react";
import { useScopedYear } from "@/hooks/useMyYear";
import { useTrack } from "@/lib/courseTrack";

const STUDY = [
  { to: "/blog", label: "Study notes" },
  { to: "/topics", label: "Topics A–Z" },
  { to: "/papers", label: "Past papers" },
  { to: "/mcqs", label: "MCQ banks" },
  { to: "/exams", label: "Timed exams" },
  { to: "/flashcards", label: "Flashcards" },
  { to: "/pharmacology", label: "Pharmacology guide" },
  { to: "/books", label: "Books" },
  { to: "/dental", label: "Dental papers" },
];
const DENTAL_STUDY = [
  { to: "/dental", label: "Dental home" },
  { to: "/dental/papers", label: "Past papers" },
  { to: "/library/year-1/oral-biology-and-dental-bds", label: "MBChB notes: oral biology" },
  { to: "/topics", label: "Topics A–Z (MBChB)" },
];
const COMPANY = [
  { to: "/about-us", label: "About Ompath Study" },
  { to: "/partners", label: "Partners" },
  { to: "/contact", label: "Contact us" },
  { to: "/download-app", label: "Get the app" },
  { to: "/stories", label: "Student stories" },
  { to: "/research", label: "Research Hub" },
  { to: "/health", label: "OmpathStudy Health" },
  { to: "/course/nursing", label: "Nursing" },
  { to: "/course/clinical-medicine", label: "Clinical medicine" },
  { to: "/course/pharmacy", label: "Pharmacy" },
  { to: "/courses", label: "Other courses" },
  { to: "/privacy", label: "Privacy, terms and disclaimer" },
];

/** The foot of every page: who we are, where to go, what is new, how to reach us. */
export default function SiteFooter() {
  const { year: myYearFooter } = useScopedYear();
  const plan = useCampusPlan();
  const track = useTrack(); const dental = track !== "medicine";
  const location = useLocation();
  // the list of notes is loaded only when the reader gets near the foot of the page, so the footer never slows the first view
  const [recent, setRecent] = useState<{ slug: string; year: number; title: string; to: string; at: number }[]>([]);
  const foot = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near || !foot.current) return;
    if (typeof IntersectionObserver === "undefined") { setNear(true); return; }
    const seen = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setNear(true); }, { rootMargin: "500px" });
    // while a page is still filling in, the foot is near the top: it is watched once the reader moves, or after a few seconds
    const watch = () => { if (foot.current) seen.observe(foot.current); }, later = window.setTimeout(watch, 5000);
    window.addEventListener("scroll", watch, { once: true, passive: true });
    return () => { window.clearTimeout(later); window.removeEventListener("scroll", watch); seen.disconnect(); };
  }, [near, location.pathname]);
  useEffect(() => {
    if (!near) return;
    let on = true;
    void import("@/components/RecentlyPublished").then((m) => m.loadPublishedResources()).then((rows) => {
      if (!on) return;
      const live = rows.filter((row) => row.year && row.year >= 1 && row.year <= 6)
        .map((row) => ({ slug: row.key, year: row.year as number, title: row.title, to: row.to, at: row.at }));
      const unique = new Map<string, typeof live[number]>();
      for (const item of live.sort((a, b) => b.at - a.at)) if (!unique.has(item.to)) unique.set(item.to, item);
      setRecent([...unique.values()].slice(0, 12));
    }).catch(() => { if (on) setRecent([]); });
    return () => { on = false; };
  }, [near]);
  if (/^\/exams\/[^/]+\/start/.test(location.pathname)) return null;

  const icon = "flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground transition-colors hover:border-primary/60 hover:text-primary";
  const head = "text-[15px] font-bold text-foreground";
  const link = "block py-1 text-[15px] text-muted-foreground transition-colors hover:text-primary";
  return (
    <footer ref={foot} className="mt-16 border-t border-border bg-muted/30 pb-24 sm:pb-8">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-8 px-5 py-9 lg:grid-cols-[15rem_minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-10 lg:py-12">
        <div className="col-span-2 lg:col-span-1">
          <Link to="/" aria-label="Ompath Study" className="inline-flex items-center gap-2.5">
            <img src="/brand/mark-light.png" alt="" width="44" height="44" className="h-11 w-auto object-contain" decoding="async" />
            <span className="brand-word text-2xl leading-none text-[#0b2a5b] dark:text-white">Ompath<span className="text-[#0f8f82] dark:text-[#5eead4]">Study</span></span>
          </Link>
          <p className="mt-3 max-w-xs text-[15px] leading-relaxed text-muted-foreground">Free notes, past papers, MCQs and a page on every topic.</p>
          <div className="mt-4 flex items-center gap-2">
            <a href="mailto:ompathstudy@gmail.com" aria-label="Email us" className={icon}><Mail className="h-[18px] w-[18px]" /></a>
            <a href="https://wa.me/254115475543" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className={icon}><MessageCircle className="h-[18px] w-[18px]" /></a>
            <a href="tel:+254115475543" aria-label="Call" className={icon}><Phone className="h-[18px] w-[18px]" /></a>
          </div>
        </div>

        <nav aria-label="Study" className="order-2 lg:order-none">
          <p className={head}>Study</p>
          <ul className="mt-3">{(dental ? [{ to: `/${track}`, label: "Papers home" }, { to: `/${track}/papers`, label: "All past papers" }, ...(track === "dental" ? DENTAL_STUDY.slice(2) : [{ to: "/topics", label: "Topics A–Z (MBChB)" }])] : STUDY).map((l) => <li key={l.to}><Link to={l.to} className={link}>{l.label}</Link></li>)}</ul>
          {plan && !myYearFooter && <p className={`${head} mt-6`}>Your year</p>}
          {plan && <ul className={`mt-3 flex flex-wrap gap-2 ${myYearFooter || dental ? "hidden" : ""}`}>{[1, 2, 3, 4, 5, 6].map((y) => <li key={y}><Link to={`/year/${y}`} aria-label={`Year ${y}`} className="inline-flex h-9 min-w-9 items-center justify-center rounded-lg border border-border bg-background px-2.5 text-sm font-bold text-foreground/80 hover:border-primary/60 hover:text-primary">{y}</Link></li>)}</ul>}
        </nav>

        {!dental && <div className="order-4 col-span-2 lg:order-none lg:col-span-1">
          <p className={head}>Recently updated</p>
          <ul className="mt-3 space-y-0.5">
            {recent.filter((n) => !myYearFooter || n.year === myYearFooter).slice(0, 5).map((n, i) => (
              <li key={n.slug} className={i >= 3 ? "hidden sm:block" : undefined}><Link to={n.to} className="block py-1 text-[15px] leading-snug text-muted-foreground hover:text-primary">{n.title}{plan && <span className="block text-[13px] text-muted-foreground/80">Year {n.year}</span>}</Link></li>
            ))}
          </ul>
          <Link to="/recent" className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline">See everything new <ArrowRight className="h-4 w-4" aria-hidden /></Link>
        </div>}

        <nav aria-label="Company" className="order-3 lg:order-none">
          <p className={head}>Ompath Study</p>
          <ul className="mt-3">{COMPANY.map((l) => <li key={l.to}><Link to={l.to} className={link}>{l.label}</Link></li>)}<li><button type="button" onClick={openReadingTools} className={`${link} text-left`}>Reading tools</button></li></ul>
        </nav>
      </div>

      <div className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-1.5 px-5 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Ompath Study. Website by <a href="https://www.kenyaadverts.co.ke/" target="_blank" rel="noopener" className="font-semibold underline underline-offset-2 hover:text-primary">KenyaAdverts</a></p>
          <p>For learning only. Not a substitute for medical advice, diagnosis or treatment.</p>
        </div>
      </div>
    </footer>
  );
}
