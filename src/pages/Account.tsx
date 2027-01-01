import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Loader2 } from "lucide-react";
import PageBand from "@/components/PageBand";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import {
  AccountInfo, fetchAccount, normalizePassCode, readStoredPass, renamePassCode, useAccess, verifyCode,
} from "@/lib/access";
import UniversityPicker from "@/components/UniversityPicker";
import { COURSES, STAGES, allCountries, countryCalled, stageToYear, tidyUniversity } from "@/lib/profileForm";
import { rememberProfile, useCampusPlan } from "@/lib/campus";
import { setUniversity as rememberUniversity } from "@/lib/university";
import { celebrate } from "@/lib/celebration";
import { toast } from "@/hooks/use-toast";
import AuthorProfileCard from "@/components/AuthorProfileCard";

interface StudyProfile {
  display_name: string;
  university: string;
  course: string;
  study_year: string;
  country: string;
}

const EMPTY_PROFILE: StudyProfile = { display_name: "", university: "", course: "", study_year: "", country: "" };

const field = "min-h-11 w-full rounded-xl border border-border bg-background px-3.5 text-[15px] text-foreground outline-none focus:border-primary";
const solid = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50";
const plain = "inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-5 font-semibold hover:border-primary";

/** One setting: what it is on the left, the setting itself on the right. */
function Setting({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-x-12 gap-y-4 border-b border-border py-8 first:pt-0 last:border-b-0 md:grid-cols-[260px_minmax(0,1fr)]">
      <div><h2 className="font-serif text-2xl font-bold">{title}</h2>{note && <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">{note}</p>}</div>
      <div className="min-w-0 max-w-xl">{children}</div>
    </section>
  );
}

/** Subscriber account page: plan, pass code, study profile and sign-out. */
export default function Account() {
  const { user, isAdmin, signOut } = useAuth();
  const access = useAccess();
  const [info, setInfo] = useState<AccountInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [codeInput, setCodeInput] = useState("");
  const [newCode, setNewCode] = useState("");
  const [busy, setBusy] = useState(false);

  const [profile, setProfile] = useState<StudyProfile>(EMPTY_PROFILE);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileDraft, setProfileDraft] = useState<StudyProfile>(EMPTY_PROFILE);
  const [savingProfile, setSavingProfile] = useState(false);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [savingNotifications, setSavingNotifications] = useState(false);

  const [adminStats, setAdminStats] = useState<{ articles: number; students: number } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetchAccount(readStoredPass()?.code);
    setInfo(res);
    setNewCode(res.code || "");
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load, user?.id]);

  useEffect(() => {
    if (!user) { setProfile(EMPTY_PROFILE); setProfileLoaded(false); return; }
    let alive = true;
    (supabase as any)
      .from("profiles")
      .select("display_name,university,course,study_year,country,onboarding_completed")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }: { data: any }) => {
        if (!alive) return;
        const next: StudyProfile = {
          display_name: data?.display_name || "",
          university: data?.university || "",
          course: data?.course || "",
          study_year: data?.study_year ? String(data.study_year) : data?.onboarding_completed ? "done" : "",
          country: data?.country || "",
        };
        setProfile(next);
        setProfileDraft(next);
        setProfileLoaded(true);
      });
    return () => { alive = false; };
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    (supabase as any).from("notification_preferences").select("email_enabled").eq("user_id", user.id).maybeSingle()
      .then(({ data }: { data: { email_enabled?: boolean } | null }) => setEmailNotifications(data?.email_enabled !== false));
  }, [user?.id]);

  const updateEmailNotifications = async (enabled: boolean) => {
    if (!user) return;
    setSavingNotifications(true);
    const { error } = await (supabase as any).from("notification_preferences").upsert({
      user_id: user.id, email_enabled: enabled, updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    setSavingNotifications(false);
    if (error) return toast({ title: "Preference was not saved", description: error.message, variant: "destructive" });
    setEmailNotifications(enabled);
    toast({ title: enabled ? "Email notifications enabled" : "Email notifications disabled" });
  };

  useEffect(() => {
    if (!isAdmin) { setAdminStats(null); return; }
    let alive = true;
    Promise.all([
      supabase.from("articles").select("id", { count: "exact", head: true }).eq("published", true),
      (supabase as any).from("profiles").select("id", { count: "exact", head: true }),
    ]).then(([articlesRes, profilesRes]) => {
      if (!alive) return;
      setAdminStats({ articles: articlesRes.count || 0, students: (profilesRes as any).count || 0 });
    });
    return () => { alive = false; };
  }, [isAdmin]);

  const plan = useCampusPlan();
  const startEditProfile = () => { setProfileDraft(profile); setEditingProfile(true); };
  const cancelEditProfile = () => { setProfileDraft(profile); setEditingProfile(false); };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profileDraft.display_name.trim() || !profileDraft.university || !profileDraft.course || !profileDraft.study_year) return;
    setSavingProfile(true);
    const university = tidyUniversity(profileDraft.university);
    const { error } = await (supabase as any).from("profiles").upsert({
      user_id: user.id,
      display_name: profileDraft.display_name.trim(),
      university,
      course: profileDraft.course,
      study_year: stageToYear(profileDraft.study_year),
      country: profileDraft.country || null,
      onboarding_completed: true,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    setSavingProfile(false);
    if (error) { toast({ title: "Profile was not saved", description: error.message, variant: "destructive" }); return; }
    setProfile({ ...profileDraft, university });
    rememberProfile(user.id, { year: stageToYear(profileDraft.study_year), university });
    void rememberUniversity(university, true);
    setEditingProfile(false);
    celebrate();
    toast({ title: "Study profile updated" });
  };

  const link = async () => {
    setBusy(true);
    const res = await verifyCode(codeInput);
    setBusy(false);
    if (!res.ok) {
      toast({ title: "Could not link that code", description: res.error, variant: "destructive" });
      return;
    }
    access.applyPass(res.pass!);
    toast({ title: "Subscription linked" });
    load();
  };

  const rename = async () => {
    if (!info?.code) return;
    setBusy(true);
    const res = await renamePassCode(info.code, newCode);
    setBusy(false);
    if (!res.ok) {
      toast({ title: "Could not change the code", description: res.error, variant: "destructive" });
      return;
    }
    access.applyPass(res.pass!);
    toast({ title: "Code updated" });
    load();
  };

  const day = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "");
  const pick = (id: keyof StudyProfile, label: string, options: [string, string][]) => (
    <label className="block text-sm font-semibold">{label}
      <select value={profileDraft[id]} onChange={(e) => setProfileDraft((d) => ({ ...d, [id]: e.target.value }))} required className={`mt-1 font-normal ${field}`}>
        <option value="">Choose</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );

  return (
    <main className="min-h-[65vh]">
      <Helmet>
        <title>My account | OmpathStudy</title>
        <meta name="description" content="Your OmpathStudy profile, subscription and settings." />
        <meta name="robots" content="noindex" />
      </Helmet>
      <PageBand crumbs={[{ label: "Home", to: "/" }, { label: "My account" }]} title={profile.display_name || "My account"} lead={user?.email ? `Signed in as ${user.email}` : "You are not signed in."}
        aside={user
          ? <button type="button" onClick={async () => { await signOut(); toast({ title: "Signed out" }); }} className="rounded-full border border-white/30 px-5 py-2.5 text-sm font-semibold hover:bg-white/10">Sign out</button>
          : <Link to="/login?redirect=/account" className="rounded-full bg-[hsl(var(--highlight))] px-5 py-2.5 text-sm font-bold text-[hsl(var(--ink))] hover:opacity-90">Sign in</Link>} />

      <div className="mx-auto max-w-6xl px-5 py-8 pb-24">
        {!user && <Setting title="Why sign in?" note="You can read without an account, but your progress stays on this device only.">
          <ul className="space-y-2 text-[15px] leading-relaxed">
            <li>Your progress and question results are kept on every device.</li>
            <li>Notes and questions are chosen for your course.</li>
            <li>Your subscription stays linked to your email.</li>
          </ul>
        </Setting>}

        {user && <Setting title="Study profile" note={plan ? "Used to show you the right year and units." : "Used to choose what you see for your course."}>
          {!profileLoaded ? <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            : editingProfile ? (
              <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold sm:col-span-2">Name
                  <input value={profileDraft.display_name} onChange={(e) => setProfileDraft((d) => ({ ...d, display_name: e.target.value }))} required className={`mt-1 font-normal ${field}`} />
                </label>
                <label className="block text-sm font-semibold" htmlFor="account-university">University or college
                  <div className="mt-1 font-normal"><UniversityPicker id="account-university" value={profileDraft.university} onChange={(university) => setProfileDraft((d) => ({ ...d, university }))} onPlace={(p) => { if (countryCalled(p.code)) setProfileDraft((d) => ({ ...d, country: p.code })); }} required className="rounded-xl" /></div>
                </label>
                {pick("country", "Country", allCountries().map((c) => [c.code, c.name]))}
                {pick("course", "Course", [...new Set([profileDraft.course, ...COURSES])].filter(Boolean).map((x) => [x, x]))}
                {pick("study_year", "How far are you?", STAGES)}
                <div className="flex gap-3 sm:col-span-2">
                  <button type="submit" disabled={savingProfile} className={solid}>{savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}Save</button>
                  <button type="button" onClick={cancelEditProfile} className={plain}>Cancel</button>
                </div>
              </form>
            ) : profile.display_name ? <>
              <dl className="text-[15px]">
                {[["Name", profile.display_name], ["University", profile.university], ["Course", profile.course], ["Country", countryCalled(profile.country)], ["Stage", STAGES.find(([v]) => v === profile.study_year)?.[1] ?? ""]].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-6 border-b border-border py-2.5"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-semibold">{v || "Not set"}</dd></div>
                ))}
              </dl>
              <button type="button" onClick={startEditProfile} className={`mt-4 ${plain}`}>Edit profile</button>
            </> : <button type="button" onClick={startEditProfile} className={solid}>Set up my profile</button>}
        </Setting>}

        {user && <AuthorProfileCard name={profile.display_name} university={profile.university} year={profile.study_year === "done" ? "" : profile.study_year} />}

        <Setting title="Subscription" note={info?.found ? undefined : "Already paid? Enter your pass code once and it is linked to this account."}>
          {loading ? <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            : info?.found ? <>
              <p className="text-lg font-bold">{info.plan}</p>
              <p className="mt-0.5 text-[15px] text-muted-foreground">{info.expires_at ? `${info.expired ? "Ended on" : "Active until"} ${day(info.expires_at)}` : ""}{info.allow_download ? ". PDF handouts included." : ""}</p>
              <label className="mt-5 block text-sm font-semibold" htmlFor="acc-code">Your pass code</label>
              <div className="mt-1 flex gap-2">
                <input id="acc-code" value={newCode} onChange={(e) => setNewCode(normalizePassCode(e.target.value))} className={`font-mono font-bold ${field}`} />
                <button type="button" onClick={rename} disabled={busy || !newCode || newCode === info.code} className={solid}>Save</button>
              </div>
              <p className="mt-2 text-[13px] text-muted-foreground">Capitals, spaces and dashes do not matter when you enter it.</p>
            </> : (
              <div className="flex gap-2">
                <input value={codeInput} onChange={(e) => setCodeInput(normalizePassCode(e.target.value))} placeholder="OM-XXXXXXXX" aria-label="Pass code" className={`font-mono ${field}`} />
                <button type="button" onClick={link} disabled={busy || !codeInput} className={solid}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Link</button>
              </div>
            )}
          {access.hasPass && <button type="button" onClick={() => { access.signOutPass(); toast({ title: "Saved pass cleared" }); load(); }} className="mt-4 text-sm font-semibold text-muted-foreground hover:text-foreground hover:underline">Remove the pass saved on this device</button>}
        </Setting>

        {user && <Setting title="Email" note="Important updates about your account and new study material.">
          <div className="flex items-center justify-between gap-6">
            <span id="acc-mail" className="text-[15px] font-semibold">Send me emails</span>
            <button type="button" role="switch" aria-labelledby="acc-mail" aria-checked={emailNotifications} disabled={savingNotifications} onClick={() => void updateEmailNotifications(!emailNotifications)} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${emailNotifications ? "bg-primary" : "bg-muted-foreground/40"}`}>
              <span className={`absolute left-0 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${emailNotifications ? "translate-x-6" : "translate-x-1"}`} />
            </button>
          </div>
        </Setting>}

        {isAdmin && <Setting title="Admin" note={adminStats ? `${adminStats.articles.toLocaleString()} published notes, ${adminStats.students.toLocaleString()} student profiles.` : undefined}>
          <div className="flex flex-wrap gap-x-6 gap-y-3 text-[15px] font-semibold text-primary">
            {[["/admin", "Dashboard"], ["/admin/editor", "Editor"], ["/admin/categories", "Categories"], ["/admin/study-system", "Study system"]].map(([to, l]) => <Link key={to} to={to} className="hover:underline">{l}</Link>)}
          </div>
        </Setting>}
      </div>
    </main>
  );
}
