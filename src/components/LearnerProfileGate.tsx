import { useEffect, useState } from "react";
import { GraduationCap, Loader2, Sparkles } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { celebrate } from "@/lib/celebration";
import { setUniversity as rememberUniversity } from "@/lib/university";
import { rememberProfile } from "@/lib/campus";
import UniversityPicker from "@/components/UniversityPicker";
import { COURSES, STAGES, allCountries, countryCalled, stageToYear, tidyUniversity } from "@/lib/profileForm";
import { useCountry } from "@/health/country";

export default function LearnerProfileGate() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const [checking, setChecking] = useState(false);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [name, setName] = useState("");
  const [university, setUniversity] = useState("");
  const [course, setCourse] = useState("MBChB / MBBS / MD — Medicine & Surgery");
  const [year, setYear] = useState("");
  const here = useCountry().id;
  const [country, setCountry] = useState("");
  useEffect(() => { if (!country && countryCalled(here)) setCountry(here); }, [here]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (authLoading || !user || isAdmin || navigator.onLine === false) { setOpen(false); return; }
    let alive = true;
    setChecking(true);
    (supabase as any).from("profiles").select("display_name,university,course,study_year,country,onboarding_completed").eq("user_id", user.id).maybeSingle()
      .then(({ data, error }) => {
        if (!alive) return;
        setName(data?.display_name || String(user.user_metadata?.full_name || ""));
        setUniversity((data as any)?.university || "");
        setCourse((data as any)?.course || "MBChB / MBBS / MD — Medicine & Surgery");
        if ((data as any)?.country) setCountry((data as any).country);
        setYear((data as any)?.study_year ? String((data as any).study_year) : "");
        const snoozed = Date.now() - Number(localStorage.getItem("ompath_profile_gate_snoozed_at") || 0) < 86400000;
        setOpen(!error && !(data as any)?.onboarding_completed && !snoozed); // no answer is not an empty profile
      })
      .finally(() => { if (alive) setChecking(false); });
    return () => { alive = false; };
  }, [user, isAdmin, authLoading]);

  if (!user || isAdmin || authLoading || checking || !open) return null;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const uniName = tidyUniversity(university);
    if (!name.trim() || !uniName || !course || !year) return;
    setSaving(true);
    const { error } = await (supabase as any).from("profiles").upsert({
      user_id: user.id,
      display_name: name.trim(),
      university: uniName,
      course,
      study_year: stageToYear(year),
      country: country || null,
      onboarding_completed: true,
      updated_at: new Date().toISOString(),
    } as any, { onConflict: "user_id" });
    setSaving(false);
    if (!error) { rememberProfile(user.id, { year: stageToYear(year), university: uniName }); void rememberUniversity(uniName, true); }
    if (error) { toast({ title: "Profile was not saved", description: error.message, variant: "destructive" }); return; }
    celebrate();
    setCelebrating(true);
    toast({ title: "Study profile ready", description: "What you see now follows your course." });
    setTimeout(() => { setOpen(false); setCelebrating(false); }, 1100);
  };

  return <div className="fixed inset-0 z-[200] grid place-items-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm">
    {celebrating ? (
      <div className="w-full max-w-md animate-in fade-in zoom-in-95 rounded-3xl border border-border bg-card p-8 text-center shadow-2xl duration-300">
        <div className="mx-auto flex h-16 w-16 animate-in zoom-in spin-in-6 items-center justify-center rounded-full bg-primary/10 text-primary duration-500">
          <Sparkles className="h-8 w-8" />
        </div>
        <h2 className="mt-4 font-serif text-xl font-bold text-foreground">You're all set, {name.trim().split(" ")[0]}!</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">Opening your pages…</p>
      </div>
    ) : (
    <form onSubmit={save} className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-2xl sm:p-8">
      <button type="button" aria-label="Close" onClick={() => { localStorage.setItem("ompath_profile_gate_snoozed_at", String(Date.now())); setOpen(false); }} className="float-right -mr-2 -mt-2 h-10 w-10 rounded-full text-xl text-muted-foreground hover:bg-muted">×</button>
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><GraduationCap /></div>
      <h1 className="mt-4 font-serif text-2xl font-bold">Tell us what you study</h1>
      <p className="mt-2 text-sm text-muted-foreground">Any university or college in the world. What you see is then chosen for your course.</p>
      <label className="mt-5 block text-sm font-semibold" htmlFor="profile-name">Your name</label>
      <Input id="profile-name" value={name} onChange={e => setName(e.target.value)} required className="mt-1" />
      <label className="mt-4 block text-sm font-semibold" htmlFor="profile-university">University or college</label>
      <div className="mt-1"><UniversityPicker id="profile-university" value={university} onChange={setUniversity} onPlace={(p) => { if (countryCalled(p.code)) setCountry(p.code); }} required /></div>
      <label className="mt-4 block text-sm font-semibold" htmlFor="profile-country">Country</label>
      <select id="profile-country" value={country} onChange={e => setCountry(e.target.value)} required className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3">
        <option value="">Select country</option>{allCountries().map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
      </select>
      <label className="mt-4 block text-sm font-semibold" htmlFor="profile-course">Course</label>
      <select id="profile-course" value={course} onChange={e => setCourse(e.target.value)} required className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3">
        <option value="">Select course</option>{course && !COURSES.includes(course) && <option>{course}</option>}{COURSES.map(x => <option key={x}>{x}</option>)}
      </select>
      <label className="mt-4 block text-sm font-semibold" htmlFor="profile-year">How far are you?</label>
      <select id="profile-year" value={year} onChange={e => setYear(e.target.value)} required className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3">
        <option value="">Select</option>{STAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <Button type="submit" disabled={saving} className="mt-6 min-h-11 w-full">{saving ? <Loader2 className="animate-spin" /> : "Save and continue"}</Button>
      <button type="button" onClick={() => { localStorage.setItem("ompath_profile_gate_snoozed_at", String(Date.now())); setOpen(false); }} className="mt-3 min-h-10 w-full text-sm font-semibold text-muted-foreground hover:text-foreground">Skip for now — remind me later</button>
    </form>
    )}
  </div>;
}
