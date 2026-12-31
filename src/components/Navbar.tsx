import { openReadingTools } from "@/components/AccessibilityTools";
import { useTrack, type Track } from "@/lib/courseTrack";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Accessibility, Calculator, ClipboardList, Globe2, Syringe, HeartPulse, Phone, Siren, Smile, BookOpen, GraduationCap, Home, LayoutDashboard, Network, Stethoscope, Menu, Trophy, ChevronRight, UserRound, Target, Database, Smartphone, ListChecks, Pill, Flame, ChevronDown, ChevronLeft, BookMarked, Newspaper, PenLine, TrendingUp, Sparkles, Swords, Gamepad2, FlaskConical, CloudUpload, CircleHelp } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import ThemeToggle from "./ThemeToggle";
import BellSoon from "./BellSoon";
import HeaderSearch from "./HeaderSearch";
import TrackSwitch from "./TrackSwitch";
import paperCategories from "@/data/dentalCategories.json";
import { SECTIONS } from "@/lib/sections";
import { useAuth } from "@/hooks/useAuth";
import { chooseYear, useAllYears, useMyYear } from "@/hooks/useMyYear";

const YEAR_OPTIONS = [1, 2, 3, 4, 5, 6] as const;
const STORAGE_KEY = "nav_year_filter";

const YEAR_SECTIONS = [
  { label: "Blog", path: "blog", icon: BookOpen },
  { label: "Flashcards", path: "flashcards", icon: GraduationCap },
  { label: "Exams", path: "exams", icon: Trophy },
];

function getActiveYear(pathname: string, search: string): number | null {
  const yearRoute = pathname.match(/^\/year\/(\d)$/);
  if (yearRoute) return Number(yearRoute[1]);
  const qp = new URLSearchParams(search).get("year");
  if (qp) {
    const m = qp.match(/Year\s(\d)/);
    if (m) return Number(m[1]);
  }
  const stored = sessionStorage.getItem(STORAGE_KEY);
  if (stored && stored !== "All") {
    const m = stored.match(/Year\s(\d)/);
    if (m) return Number(m[1]);
  }
  return null;
}

type Leaf = { to: string; label: string; icon: typeof Home; children?: { to: string; label: string }[] };
type Group = { label: string; items: Leaf[] };

/** The whole menu as a tree: hover a heading for its list, hover an item with an arrow for its own list. On phones the same tree folds open in the side menu. */
function buildMenu(isAdmin: boolean, years: readonly number[] = YEAR_OPTIONS, track: Track = "medicine"): Group[] {
  // the dental section is a separate site: its own short menu, none of the medical menus
  if (track !== "medicine") {
    const sec = SECTIONS.find((s) => s.slug === track) ?? SECTIONS[0];
    const cats = (paperCategories as { slug: string; name: string }[]).filter((c) => sec.categories.includes(c.slug) && c.slug !== "other-units");
    const more: Leaf[] = [{ to: "/account", label: "Account", icon: UserRound }];
    if (isAdmin) more.push({ to: "/admin", label: "Admin", icon: Database });
    return [
      { label: sec.name, items: [{ to: `/${sec.slug}`, label: `${sec.name} home`, icon: Home }, { to: `/${sec.slug}/papers`, label: "All past papers", icon: ListChecks }] },
      ...(cats.length > 1 ? [{ label: "Subjects", items: cats.map((c) => ({ to: `/${sec.slug}/category/${c.slug}`, label: c.name, icon: BookOpen })) }] : []),
      { label: "More", items: more },
    ];
  }
  // Four headings and a short list under each. Related pages sit in a small submenu instead of a row of their own.
  const groups: Group[] = [
    { label: "Study", items: [
      { to: "/blog", label: "Notes", icon: BookOpen, children: [{ to: "/blog", label: "All notes" }, ...years.map((y) => ({ to: `/year/${y}`, label: `Year ${y}` }))] },
      { to: "/papers", label: "Past papers", icon: ListChecks, children: [{ to: "/papers", label: "All past papers" }, { to: "/exam-revision", label: "Revise by CAT" }, { to: "/my-uploads", label: "My uploads" }, { to: "/contribute", label: "Add a paper" }] },
      { to: "/pharmacology", label: "Pharmacology", icon: Pill, children: [{ to: "/pharmacology", label: "Drug cards" }, { to: "/pharmacology/quiz", label: "Drug quiz" }] },
      { to: "/topics", label: "Topics A–Z", icon: Network },
      { to: "/my-uploads", label: "My uploads", icon: CloudUpload },
    ] },
    { label: "Practice", items: [
      { to: "/mcqs", label: "MCQs", icon: ListChecks, children: [{ to: "/mcqs", label: "All MCQs" }, { to: "/smart-practice", label: "Smart practice" }] },
      { to: "/flashcards", label: "Flashcards", icon: GraduationCap, children: [{ to: "/flashcards", label: "All flashcards" }, { to: "/flashcards/today", label: "Daily review" }] },
      { to: "/friend-zone", label: "Friend Zone", icon: Gamepad2, children: [{ to: "/friend-zone", label: "Play with friends" }, { to: "/friend-zone#zone-join", label: "Join with a code" }] },
      { to: "/exams", label: "Exams", icon: Trophy },
      { to: "/daily", label: "Daily", icon: Flame, children: [{ to: "/daily", label: "Daily dose" }, { to: "/daily/week", label: "This week" }] },
      { to: "/clinical", label: "Clinical", icon: Stethoscope, children: [{ to: "/clinical", label: "Cases" }, { to: "/clinical?tab=round", label: "Ward round" }, { to: "/clinical/osce", label: "OSCE circuit" }] },
    ] },
    { label: "My study", items: [
      { to: "/dashboard", label: "My study", icon: LayoutDashboard, children: [{ to: "/dashboard", label: "Overview" }, { to: "/revise", label: "Due today" }, { to: "/revision-planner", label: "Exam plan" }] },
      { to: "/performance", label: "My progress", icon: TrendingUp, children: [{ to: "/performance", label: "Scores" }, { to: "/mistakes", label: "Mistakes" }, { to: "/smart-practice", label: "Practice" }] },
      { to: "/study-map", label: "Body systems", icon: Target, children: [{ to: "/study-map", label: "Study by system" }, { to: "/must-knows", label: "Must-knows" }] },
      { to: "/revision-pack", label: "Revision pack", icon: BookMarked },
    ] },
  ];
  groups.push({ label: "Health", items: [
    { to: "/health", label: "Health for everyone", icon: HeartPulse },
    { to: "/symptom-checker", label: "Symptom checker", icon: Stethoscope },
    { to: "/first-aid", label: "First aid", icon: Siren },
    { to: "/medicines", label: "Medicines", icon: Pill },
    { to: "/health-calculators", label: "Health calculators", icon: Calculator },
    { to: "/vaccines", label: "Child vaccines", icon: Syringe },
    { to: "/wellbeing", label: "Mind and mood", icon: Smile },
    { to: "/lab-results", label: "Understand test results", icon: FlaskConical },
    { to: "/outbreaks", label: "Outbreaks now", icon: Globe2 },
    { to: "/visit-plan", label: "Get ready for a visit", icon: ClipboardList },
    { to: "/get-help", label: "Get help", icon: Phone },
  ] });
  const more: Leaf[] = [
    { to: "/news", label: "Health news", icon: Newspaper, children: [{ to: "/news", label: "Latest" }, { to: "/news?section=kenya", label: "Kenya" }, { to: "/news?section=training", label: "Medical training" }] },
    { to: "/questions", label: "Health questions", icon: CircleHelp, children: [{ to: "/questions", label: "All questions" }, { to: "/questions?about=signs", label: "Symptoms" }, { to: "/questions?about=medics", label: "For medics" }, { to: "/maswali", label: "Kiswahili" }] },
    { to: "/stories", label: "Student stories", icon: PenLine },
    { to: "/research", label: "Research Hub", icon: FlaskConical },
    { to: "/contests", label: "Mega Contest", icon: Trophy },
    { to: "/books", label: "Books", icon: BookMarked },
    { to: "/account", label: "Account", icon: UserRound },
    { to: "/anki-card-maker", label: "Anki card maker", icon: GraduationCap },
    { to: "/download-app", label: "Download APK", icon: Smartphone },
  ];
  if (isAdmin) more.push({ to: "/admin", label: "Admin", icon: Database, children: [{ to: "/admin", label: "Dashboard" }, { to: "/admin/study-system", label: "Study System" }, { to: "/admin/contests", label: "Contest Admin" }] });
  groups.push({ label: "More", items: more });
  return groups;
}

const PRIMARY = [
  { to: "/blog", label: "Notes" }, { to: "/mcqs", label: "MCQs" }, { to: "/papers", label: "Past papers" }, { to: "/news", label: "News" }, { to: "/questions", label: "Questions" },
];

/** One flat panel instead of four dropdowns with fly-out submenus: every destination is visible at once. */
function MegaMenu({ groups, isActive }: { groups: Group[]; isActive: (to: string) => boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${open ? "bg-white text-[hsl(174,62%,22%)]" : "bg-white/10 text-white hover:bg-white/20"}`}>
        Explore <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 pt-2">
          <div role="menu" className="grid w-[min(1020px,92vw)] grid-cols-5 gap-x-6 gap-y-5 rounded-2xl border border-white/10 bg-[hsl(174,62%,16%)] p-6 shadow-2xl">
            {groups.map((g) => (
              <div key={g.label}>
                <p className="mb-2 text-[11px] font-bold text-[#5eead4]">{g.label}</p>
                <ul className="space-y-0.5">
                  {g.items.filter((i) => !PRIMARY.some((p) => p.to === i.to) && i.to !== "/contribute").map((i) => (
                    <li key={i.to + i.label}>
                      <Link to={i.to} role="menuitem" onClick={() => setOpen(false)} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium ${isActive(i.to) ? "bg-white/15 text-white" : "text-white/80 hover:bg-white/10 hover:text-white"}`}><i.icon className="h-4 w-4 shrink-0 opacity-70" aria-hidden /> {i.label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const panel = "rounded-xl border border-white/10 bg-[hsl(174,62%,18%)] p-1.5 shadow-xl";
const row = (on: boolean) => `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${on ? "bg-white/20" : "text-white/80 hover:bg-white/10 hover:text-white"}`;

function HoverMenu({ group, isActive, last }: { group: Group; isActive: (to: string) => boolean; last?: boolean }) {
  const [open, setOpen] = useState(false);
  const timer = useRef<number>();
  const ref = useRef<HTMLDivElement>(null);
  const enter = () => { window.clearTimeout(timer.current); setOpen(true); };
  const leave = () => { timer.current = window.setTimeout(() => setOpen(false), 140); };
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const anyActive = group.items.some((i) => isActive(i.to) || i.children?.some((c) => c.to !== i.to && isActive(c.to)));
  return (
    <div className="relative" ref={ref} onMouseEnter={enter} onMouseLeave={leave}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${anyActive || open ? "bg-white/20" : "text-white/70 hover:bg-white/10 hover:text-white"}`}>{group.label} <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} /></button>
      {open && (
        <div className={`absolute top-full z-50 pt-1.5 ${last ? "right-0" : "left-0"}`}>
          <ul role="menu" className={`w-56 ${panel}`}>
            {group.items.map((i) => i.children ? (
              <li key={i.to} className="group/sub relative">
                <Link to={i.to} role="menuitem" onClick={() => setOpen(false)} className={row(isActive(i.to))}><i.icon className="h-4 w-4 shrink-0 opacity-80" /> {i.label} {last ? <ChevronLeft className="ml-auto h-3.5 w-3.5 opacity-60" /> : <ChevronRight className="ml-auto h-3.5 w-3.5 opacity-60" />}</Link>
                <div className={`invisible absolute top-0 opacity-0 group-hover/sub:visible group-hover/sub:opacity-100 group-focus-within/sub:visible group-focus-within/sub:opacity-100 ${last ? "right-full pr-1.5" : "left-full pl-1.5"}`}>
                  <ul role="menu" className={`w-44 ${panel}`}>{i.children.map((c) => <li key={c.label}><Link to={c.to} role="menuitem" onClick={() => setOpen(false)} className={row(false)}>{c.label}</Link></li>)}</ul>
                </div>
              </li>
            ) : (
              <li key={i.to}><Link to={i.to} role="menuitem" onClick={() => setOpen(false)} className={row(isActive(i.to))}><i.icon className="h-4 w-4 shrink-0 opacity-80" /> {i.label}</Link></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAdmin, user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [expandedYear, setExpandedYear] = useState<number | null>(null);
  const [hidden, setHidden] = useState(false);

  const { year: myYear } = useMyYear();
  const [allYears, setAllYears] = useAllYears();
  // a student with a chosen year sees only that year in the menu, unless "All years" is switched on
  const scopedYear = myYear && !allYears ? myYear : null;
  const track = useTrack();
  const menu = useMemo(() => buildMenu(isAdmin, scopedYear ? [scopedYear] : YEAR_OPTIONS, track).map((g) => (myYear ? { ...g, items: g.items.filter((i) => !(myYear < 4 && i.to.startsWith("/clinical")) && !(myYear < 2 && i.to.startsWith("/pharmacology"))) } : g)), [isAdmin, scopedYear, track, myYear]);

  const isExamPage = /^\/exams\/[^/]+\/start/.test(location.pathname);

  const activeYear = useMemo(
    () => getActiveYear(location.pathname, location.search),
    [location.pathname, location.search]
  );

  useEffect(() => {
    if (activeYear) setExpandedYear(activeYear);
  }, [activeYear]);

  useEffect(() => {
    if (activeYear) {
      sessionStorage.setItem(STORAGE_KEY, `Year ${activeYear}`);
    }
  }, [activeYear]);

  useEffect(() => {
    let lastY = Math.max(0, window.scrollY);
    let direction: "up" | "down" | null = null;
    let distance = 0;
    let ticking = false;

    const updateHeader = () => {
      const nextY = Math.max(0, window.scrollY);
      const delta = nextY - lastY;
      const nextDirection = delta > 0 ? "down" : delta < 0 ? "up" : direction;

      if (nextY <= 32 || sidebarOpen) {
        setHidden(false);
        distance = 0;
      } else if (nextDirection) {
        if (nextDirection !== direction) distance = 0;
        direction = nextDirection;
        distance += Math.abs(delta);
        if (distance >= 12) {
          setHidden(direction === "down");
          distance = 0;
        }
      }

      lastY = nextY;
      ticking = false;
    };

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(updateHeader);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [sidebarOpen]);

  const selectYear = (yr: number | null) => {
    if (!yr) {
      sessionStorage.setItem(STORAGE_KEY, "All");
      setAllYears(true);
    } else {
      sessionStorage.setItem(STORAGE_KEY, `Year ${yr}`);
      setAllYears(false);
      chooseYear(yr, user?.id);
    }
    // The year selector changes the learner's homepage context. The dedicated
    // year hub remains available from the year links and the homepage itself.
    navigate("/");
  };

  const activeSection = useMemo(() => {
    for (const s of YEAR_SECTIONS) {
      if (location.pathname.startsWith(`/${s.path}`)) return s.path;
    }
    if (location.pathname.match(/^\/blog\//)) return "blog";
    return null;
  }, [location.pathname]);

  const isActive = (to: string) => location.pathname === to || location.pathname.startsWith(`${to}/`);

  if (isExamPage) return null;

  return (
    <>
      <nav className={`sticky top-0 z-40 border-b border-border bg-[hsl(174,62%,22%)] text-white transition-[transform,opacity] duration-300 ease-out will-change-transform ${hidden ? "-translate-y-full opacity-0 pointer-events-none" : "translate-y-0 opacity-100 pointer-events-auto"}`}>
        <div className="mx-auto flex w-full max-w-[1680px] min-w-0 items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-6">
          <Link to="/" className="flex shrink-0 items-center gap-1.5 text-lg font-bold text-white sm:gap-2">
            <img src="/brand/mark-dark.png" alt="" width="40" height="40" className="h-8 w-8 shrink-0 object-contain sm:h-10 sm:w-10" decoding="async" />
            <span className="brand-word whitespace-nowrap text-[clamp(0.95rem,4.6vw,1.2rem)] leading-none sm:text-xl">Ompath<span className="text-[#5eead4]">Study</span></span>
          </Link>

          <div className="hidden min-w-0 items-center gap-1 whitespace-nowrap lg:flex">
            <label className="relative mr-1 flex items-center">
              <span className="sr-only">Academic year</span>
              <select
                value={activeYear ?? scopedYear ?? ""}
                onChange={(e) => selectYear(e.target.value ? Number(e.target.value) : null)}
                className="h-9 cursor-pointer appearance-none rounded-full bg-white/10 py-0 pl-3.5 pr-8 text-sm font-semibold text-white outline-none transition hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white/50"
              >
                <option value="" className="text-slate-900">All years</option>
                {YEAR_OPTIONS.map((yr) => <option key={yr} value={yr} className="text-slate-900">Year {yr}{yr === myYear ? " (my year)" : ""}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-white/70" aria-hidden />
            </label>
            <HeaderSearch variant="desktop" />
            <TrackSwitch />

            {PRIMARY.map((l) => (
              <Link key={l.to} to={l.to} className={`rounded-full px-3 py-1.5 text-sm font-semibold transition-colors ${isActive(l.to) ? "bg-white/20 text-white" : "text-white/80 hover:bg-white/10 hover:text-white"}`}>{l.label}</Link>
            ))}
            <Link to="/contribute" className="inline-flex items-center gap-1.5 rounded-full bg-[#5eead4] px-3.5 py-1.5 text-sm font-bold text-[hsl(174,62%,16%)] transition hover:bg-white"><CloudUpload className="h-4 w-4" aria-hidden /> Upload</Link>
            <MegaMenu groups={menu} isActive={isActive} />
            <BellSoon />
            <ThemeToggle />
          </div>

          <div className="flex shrink-0 items-center gap-0.5 lg:hidden sm:gap-2">
            <HeaderSearch variant="desktop" />
            <BellSoon />
            <ThemeToggle />
            <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
              <SheetTrigger asChild>
                <button className="shrink-0 rounded-md p-1.5 text-white" aria-label="Open menu">
                  <Menu className="h-5 w-5" />
                </button>
              </SheetTrigger>
              <SheetContent side="left" className="!w-[min(86vw,20rem)] !max-w-none bg-[hsl(174,62%,16%)] border-r-0 p-0 text-white [&>button]:text-white">
                <div className="flex items-center gap-2 border-b border-white/10 px-4 py-4">
                  <img src="/brand/mark-dark.png" alt="" width="40" height="40" className="h-10 w-auto object-contain" decoding="async" />
                  <span className="brand-word text-xl leading-none">Ompath<span className="text-[#5eead4]">Study</span></span>
                </div>

                <div className="flex flex-col overflow-y-auto overscroll-contain pb-24 h-[calc(100dvh-65px)]">
                  <div className="border-b border-white/10 px-3 py-3">
                    <TrackSwitch className="mb-3" onSwitch={() => setSidebarOpen(false)} />
                    <HeaderSearch variant="mobile" onNavigate={() => setSidebarOpen(false)} />
                  </div>

                  <div className="border-b border-white/10 px-3 py-3">
                    <Link to="/" onClick={() => setSidebarOpen(false)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${location.pathname === "/" ? "bg-white/15 text-white" : "text-white/70 hover:bg-white/10 hover:text-white"}`}><Home className="h-4 w-4" /> Home</Link>
                    {menu.map((g) => (
                      <details key={g.label} className="group" open={g.items.some((i) => isActive(i.to))}>
                        <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-3 py-2.5 text-sm font-semibold text-white/90 hover:bg-white/10 [&::-webkit-details-marker]:hidden">{g.label}<ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" /></summary>
                        <div className="ml-3 border-l border-white/10 pl-2">
                          {g.items.map((l) => (
                            <Link key={l.to} to={l.to} onClick={() => setSidebarOpen(false)} className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${isActive(l.to) ? "bg-white/15 text-white" : "text-white/70 hover:bg-white/10 hover:text-white"}`}><l.icon className="h-4 w-4" /> {l.label}</Link>
                          ))}
                        </div>
                      </details>
                    ))}
                  </div>

                  <div className="border-b border-white/10 px-3 py-3">
                    <p className="mb-2 px-1 text-xs font-semibold text-white/60">{scopedYear ? "Your year" : "Academic years"}</p>
                    <div className={scopedYear ? "grid grid-cols-1 gap-1.5" : "grid grid-cols-6 gap-1.5"}>
                      {(scopedYear ? [scopedYear] : YEAR_OPTIONS).map((yr) => (
                        <Link
                          key={yr}
                          to={`/year/${yr}`}
                          onClick={() => setSidebarOpen(false)}
                          aria-label={`Year ${yr}`}
                          className={`rounded-lg py-2 text-center text-sm font-bold transition-colors ${activeYear === yr ? "bg-white/20 text-white" : "bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"}`}
                        >
                          {scopedYear ? `Year ${yr}` : yr}
                        </Link>
                      ))}
                    </div>
                    {myYear && (
                      <button type="button" onClick={() => setAllYears(!allYears)} className="mt-2 w-full rounded-lg bg-white/5 py-2 text-center text-xs font-bold text-white/80 hover:bg-white/10">
                        {allYears ? `Show only Year ${myYear}` : "Browse all years"}
                      </button>
                    )}
                  </div>

                  <div className="px-3 py-3">
                    <button type="button" onClick={() => { setSidebarOpen(false); window.setTimeout(openReadingTools, 250); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-white/80 hover:bg-white/10 hover:text-white"><Accessibility className="h-4 w-4" aria-hidden /> Reading tools: text size, contrast, read aloud</button>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>

      </nav>
    </>
  );
}
