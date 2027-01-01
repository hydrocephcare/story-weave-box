import { useState, useEffect, createContext, useContext, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { rememberSignedIn } from "@/lib/signedInFlag";
import { reachable } from "@/lib/savedYear";
import { offlineUser, rememberUser } from "@/lib/offlineUser";
import type { User, Session } from "@supabase/supabase-js";
import { syncLocalProgress } from "@/lib/study";
import { syncTrailToAccount } from "@/lib/readingTrail";
import { wipePersonalData } from "@/lib/signOutCleanup";
import { openSite } from "@/lib/here";
import { dropPass, leavePass } from "@/lib/member";
import { useCampusWatch } from "@/lib/campus";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  isAdmin: boolean;
  loading: boolean;
  adminLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, admission?: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [adminLoading, setAdminLoading] = useState(true);

  useCampusWatch(user?.id, loading);

  const checkAdmin = useCallback(async (userId: string, email?: string | null): Promise<boolean> => {
    // The verified site owner must retain administrator access even when the
    // migrated role table has not yet been reconciled with Neon Auth user IDs.
    if (email?.trim().toLowerCase() === "hydrocephcare@gmail.com") return true;
    try {
      const roleRequest = supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
      const timeout = new Promise<{ data: false; error: Error }>((resolve) =>
        window.setTimeout(() => resolve({ data: false, error: new Error("Role check timed out") }), 5000),
      );
      const { data, error } = await Promise.race([roleRequest, timeout]);
      return !error && Boolean(data);
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    // the health and courses sites are open to everyone: nobody signs in there, so there is no session to ask for
    if (openSite) { setAdminLoading(false); setLoading(false); return; }
    let active = true;
    let hadUser = false;
    const ensurePromises = new Map<string, Promise<boolean>>();
    let activeUserId: string | null = null;
    const applySession = async (nextSession: Session | null) => {
      if (!active) return;
      // No internet is not a sign-out: the student keeps their pages, and the real check runs when the internet is back.
      if (!nextSession && (navigator.onLine === false || (offlineUser() && !(await reachable())))) {
        if (!active) return;
        const known = offlineUser();
        hadUser = Boolean(known);
        setSession(null); setUser((current) => (current && known && current.id === known.id ? current : known));
        setIsAdmin(false); setAdminLoading(false); setLoading(false);
        return;
      }
      const hadBefore = hadUser;
      rememberUser(nextSession?.user ?? null);
      hadUser = Boolean(nextSession?.user);
      rememberSignedIn(hadUser);
      activeUserId = nextSession?.user.id ?? null;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);

      if (nextSession?.user) {
        const userId = nextSession.user.id;
        const email = nextSession.user.email;
        // Session hydration is enough to render study pages. Role checks and
        // account migration run independently so a slow API cannot hold the
        // whole application behind a full-screen loader.
        setLoading(false);
        setAdminLoading(true);
        void checkAdmin(userId, email).then((admin) => {
          if (active && activeUserId === userId) setIsAdmin(admin);
        }).finally(() => {
          if (active && activeUserId === userId) setAdminLoading(false);
        });

        void leavePass(nextSession.access_token); // the health, courses and pulse sites know the reader too
        let ready = ensurePromises.get(userId);
        if (!ready) {
          ready = fetch("/api/ensure-user", {
            method: "POST",
            headers: { Authorization: "Bearer " + nextSession.access_token },
            signal: AbortSignal.timeout(12000),
          }).then(async (response) => {
            if (!response.ok) throw new Error("Your account could not be opened. Please try again.");
            const result = await response.json().catch(() => ({}));
            const canSync = !result.migration_pending;
            if (!canSync) ensurePromises.delete(userId);
            return canSync;
          });
          ensurePromises.set(userId, ready);
          void ready.catch(() => ensurePromises.delete(userId));
        }
        void ready.then((canSync) => {
          if (canSync && active && activeUserId === userId) {
            void syncLocalProgress(userId).catch(() => undefined);
            void syncTrailToAccount(userId).catch(() => undefined);
          }
        }).catch((error) => {
          console.warn("[auth] Neon account preparation failed:", error);
        });
      } else {
        setIsAdmin(false);
        setAdminLoading(false);
        setLoading(false);
        if (hadBefore) wipePersonalData(); // signed out (here, in another tab, or the session ended): leave nothing of the student behind
      }
    };

    // Keep this callback synchronous. Awaiting a backend request here can hold
    // the auth client's session lock and leave the entire app loading forever.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      window.setTimeout(() => { void applySession(nextSession); }, 0);
    });

    const check = () => supabase.auth.getSession()
      .then(({ data }) => applySession(data.session))
      .catch(() => applySession(null));
    if (navigator.onLine === false && offlineUser()) void applySession(null); // do not wait for an answer that cannot come
    void check();
    const back = () => { void check(); };
    window.addEventListener("online", back);

    return () => { active = false; subscription.unsubscribe(); window.removeEventListener("online", back); };
  }, [checkAdmin]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signUp = async (email: string, password: string, admission?: string) => {
    // The admission number rides along as sign-up data; the database checks it the moment the account exists.
    const { error } = await supabase.auth.signUp({ email, password, options: admission ? { data: { admission_no: admission } } : undefined });
    if (error) throw error;
  };

  const signOut = async () => {
    rememberUser(null);
    await Promise.all([supabase.auth.signOut(), dropPass()]);
    setUser(null);
    setSession(null);
    setIsAdmin(false);
    setAdminLoading(false);
  };

  return (
    <AuthContext.Provider value={{ user, session, isAdmin, loading, adminLoading, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

const defaultAuth: AuthContextType = {
  user: null,
  session: null,
  isAdmin: false,
  loading: true,
  adminLoading: true,
  signIn: async () => { throw new Error("Auth not ready"); },
  signUp: async () => { throw new Error("Auth not ready"); },
  signOut: async () => {},
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  return ctx ?? defaultAuth;
}
