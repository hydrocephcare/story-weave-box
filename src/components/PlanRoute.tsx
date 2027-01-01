import { useEffect, useState, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { loadProfile, useCampusPlan } from "@/lib/campus";
import { isGuest } from "@/lib/signedInFlag";

/** Year, timetable and course-outline pages belong to one university's course plan. Everyone else is taken to the same material by subject. */
export default function PlanRoute({ to, children }: { to: string; children: ReactNode }) {
  const plan = useCampusPlan(), { user, loading } = useAuth();
  const [asked, setAsked] = useState(false);
  useEffect(() => { if (plan || loading || !user) return; let on = true; void loadProfile(user.id).finally(() => { if (on) setAsked(true); }); return () => { on = false; }; }, [plan, loading, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (plan) return <>{children}</>;
  if (!isGuest() && (loading || (user && !asked))) return <div className="mx-auto max-w-6xl px-5 py-10" aria-busy="true"><div className="h-10 w-2/3 animate-pulse rounded bg-muted" /><div className="mt-6 h-64 animate-pulse rounded-xl bg-muted" /></div>;
  return <Navigate to={to} replace />;
}
