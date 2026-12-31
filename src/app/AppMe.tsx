import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Accessibility, BarChart3, BellRing, Bookmark, CalendarDays, CloudUpload, CreditCard, Download, Info, LayoutDashboard, LogOut, MessageSquare, Moon, Newspaper, RotateCcw, Share2, ShieldCheck, Stethoscope, Trash2, Users } from "lucide-react";
import { useTheme } from "next-themes";
import AppList from "./AppList";
import { Switch } from "@/components/ui/switch";
import { openReadingTools } from "@/components/AccessibilityTools";
import { useAuth } from "@/hooks/useAuth";
import SavedYearRow from "@/app/SavedYearRow";
import { forget } from "@/lib/savedYear";
import { useMyYear } from "@/hooks/useMyYear";
import { appOutdated, appVersion, onApp, tellApp } from "@/lib/phoneApp";

const TIMES = ["06:00", "12:30", "16:00", "18:00", "20:00", "21:30"];

/** The Me tab: your account, your study records and the app's settings. */
export default function AppMe() {
  const { user, isAdmin, signOut } = useAuth();
  const { year } = useMyYear();
  const { resolvedTheme, setTheme } = useTheme();
  const [reminder, setReminder] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => {
    const off = onApp("reminder", (m) => { setReminder(String(m.time ?? "")); setNote(m.refused ? "Allow notifications for OmpathStudy in your phone's settings first." : ""); });
    tellApp("reminder-ask");
    return off;
  }, []);
  const meta = (user?.user_metadata ?? {}) as { full_name?: string; name?: string };
  const name = String(meta.full_name || meta.name || user?.email || "");
  const dark = resolvedTheme === "dark";
  return (
    <div className="pb-10">
      <section className="bg-[hsl(var(--ink))] px-5 py-6 text-white">
        {user ? (
          <Link to="/account" className="flex items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/15 font-serif text-2xl font-bold" aria-hidden>{name.charAt(0).toUpperCase()}</span>
            <span className="min-w-0"><span className="block truncate font-serif text-xl font-bold">{name}</span><span className="block truncate text-[15px] text-white/75">{year ? `Year ${year}, ` : ""}{user.email}</span></span>
          </Link>
        ) : (
          <>
            <h1 className="font-serif text-2xl font-bold">Keep your progress</h1>
            <p className="mt-1 text-[15px] text-white/75">Sign in to save scores, cards and uploads to your account.</p>
            <Link to="/login?redirect=/me" className="mt-4 flex h-12 items-center justify-center rounded-xl bg-[hsl(var(--highlight))] text-base font-bold text-slate-900">Sign in</Link>
          </>
        )}
      </section>
      <AppList title="My study" rows={[
        { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
        { to: "/performance", label: "My scores", icon: BarChart3 },
        { to: "/mistakes", label: "My mistakes", icon: RotateCcw },
        { to: "/saved", label: "Saved pages", icon: Bookmark },
        { to: "/my-uploads", label: "My uploads", detail: "Three new papers give 14 days of Premium", icon: CloudUpload },
        { to: year ? `/timetable/year-${year}` : "/timetable", label: "Timetable", icon: CalendarDays },
        { to: "/account", label: "Subscription", icon: CreditCard },
      ]} />
      <SavedYearRow year={year ?? 1} />
      <AppList title="App settings" rows={[
        { label: "Daily reminder", detail: note || (reminder ? `Every day at ${reminder}` : "Off"), icon: BellRing, end: (
          <select aria-label="Reminder time" value={reminder} onChange={(e) => tellApp("reminder-set", { time: e.target.value })} className="h-11 rounded-lg border border-border bg-background px-2 text-[15px] font-semibold">
            <option value="">Off</option>
            {[...new Set([...TIMES, reminder].filter(Boolean))].sort().map((t) => <option key={t}>{t}</option>)}
          </select>) },
        { label: "Dark mode", icon: Moon, end: <Switch checked={dark} onCheckedChange={(on) => setTheme(on ? "dark" : "light")} aria-label="Dark mode" /> },
        { label: "Reading tools", detail: "Text size, contrast, read aloud", icon: Accessibility, onClick: openReadingTools },
        { label: "Clear saved pages", detail: "Frees space. Your account keeps your progress.", icon: Trash2, onClick: () => { void forget(""); window.dispatchEvent(new Event("ompath:saved-year")); tellApp("clear"); } },
      ]} />
      <AppList title="More" rows={[
        { to: "/news", label: "Health news", icon: Newspaper },
        { to: "/health", label: "Health help", icon: Stethoscope },
        { to: "/questions", label: "Health questions", icon: MessageSquare },
        { to: "/stories", label: "Student stories", icon: Users },
        { label: "Share the app", icon: Share2, onClick: () => tellApp("share", { title: "OmpathStudy", text: "Medical notes, MCQs and past papers on your phone:", url: "https://www.ompathstudy.com/download-app" }) },
        { to: "/contact", label: "Send us a message", icon: MessageSquare },
        { to: "/about-us", label: "About OmpathStudy", icon: Info },
        ...(isAdmin ? [{ to: "/admin", label: "Admin", icon: ShieldCheck }] : []),
        ...(appOutdated() ? [{ label: "Update the app", icon: Download, onClick: () => { tellApp("update"); } }] : []),
        ...(user ? [{ label: "Sign out", icon: LogOut, onClick: () => { void signOut(); } }] : []),
      ]} />
      <p className="px-5 pt-6 text-center text-sm text-muted-foreground">{appVersion && `Version ${appVersion}. `}<Link to="/privacy" className="underline">Privacy and terms</Link></p>
    </div>
  );
}
