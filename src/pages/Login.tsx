import { useState, useEffect } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { LogIn, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Helmet } from "react-helmet-async";
import { useAuth } from "@/hooks/useAuth";
import { canonicalOrigin, safePostLoginPath, setPasswordFromLink, signInWithGoogle } from "@/lib/social-auth";
import { supabase } from "@/integrations/supabase/client";

export default function Login() {
  const [email, setEmail] = useState("");
  const [readerPassword, setReaderPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [admission, setAdmission] = useState("");
  const [sent, setSent] = useState(false);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [showEmailAuth, setShowEmailAuth] = useState(() => new URLSearchParams(window.location.search).has("error"));
  const [busy, setBusy] = useState(false);
  const { user, isAdmin, signIn, signUp, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();

  // The link in the reset email comes back here with a one-time token, or with an error when it is too old.
  const linkParams = new URLSearchParams(location.search);
  const resetToken = linkParams.get("token") || "";
  const linkExpired = !resetToken && /token/i.test(linkParams.get("error") || "");

  useEffect(() => {
    if (!authLoading && user && !resetToken) {
      const asked = new URLSearchParams(location.search).get("redirect");
      const redirect = (asked && asked.startsWith("/") && !asked.startsWith("//") ? asked : null) || sessionStorage.getItem("post_login_redirect") || (isAdmin ? "/admin" : "/account");
      sessionStorage.removeItem("post_login_redirect");
      navigate(redirect);
    }
  }, [user, isAdmin, authLoading, navigate, location.search, resetToken]);

  const ogUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${location.pathname}${location.search}`
      : location.pathname;
  const isStoriesSite = typeof window !== "undefined" && window.location.hostname === "stories.ompathstudy.com";
  const title = isStoriesSite ? "Sign In | Stories" : "Sign In | OmpathStudy";
  const description = isStoriesSite ? "Sign in to publish stories, manage your writing and join conversations." : "Sign in to OmpathStudy to access your medical education content, subscriptions, and study materials.";
  const keywords = isStoriesSite ? "Stories, sign in, publish stories, writer account" : "OmpathStudy, login, medical education, student portal, study notes";

  const google = async () => {
    setBusy(true);
    const asked = new URLSearchParams(location.search).get("redirect");
    sessionStorage.setItem("post_login_redirect", safePostLoginPath(asked ?? (location.state as { from?: string } | null)?.from));
    const res = await signInWithGoogle();
    setBusy(false);
    if (res.redirected) return;
    if (res.error) {
      toast({ title: "Google sign-in failed", description: res.error, variant: "destructive" });
      return;
    }
  };

  const emailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        if (readerPassword !== confirmPassword) {
          toast({ title: "Passwords do not match", description: "Type the same password twice.", variant: "destructive" });
          return;
        }
        await signUp(email.trim(), readerPassword, admission.trim());
        setSent(true);
      } else {
        await signIn(email.trim(), readerPassword);
        toast({ title: "Signed in" });
      }
    } catch (err) {
      toast({
        title: mode === "signup" ? "Could not create the account" : "Could not sign in",
        description: err instanceof Error ? err.message : "",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const saveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readerPassword !== confirmPassword) {
      toast({ title: "Passwords do not match", description: "Type the same password twice.", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      await setPasswordFromLink(readerPassword, resetToken);
      setReaderPassword("");
      setConfirmPassword("");
      setMode("signin");
      setShowEmailAuth(true);
      navigate("/login", { replace: true });
      toast({ title: "Password changed", description: "Sign in with your new password." });
    } catch (err) {
      toast({ title: "Could not change the password", description: err instanceof Error ? err.message : "Ask for a new link and try again.", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      toast({ title: "Enter your email first" });
      return;
    }
    setBusy(true);
    const redirectTo = `${canonicalOrigin()}/login`;
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
    setBusy(false);
    toast(error
      ? { title: "Could not send reset email", description: error.message, variant: "destructive" }
      : { title: "Reset email sent", description: "Open the link in your inbox to choose a new password." });
  };

  return (
    <div className="w-full min-w-0">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta name="keywords" content={keywords} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={ogUrl} />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
      </Helmet>
      <div className="grid min-h-[calc(100vh-73px)] w-full lg:grid-cols-[1.05fr_1fr]">
        <div className="relative hidden overflow-hidden bg-[hsl(var(--ink))] text-white lg:block">
          <div className="relative flex h-full max-w-xl flex-col justify-center px-12 py-16">
            <h2 className="font-serif text-4xl font-bold leading-[1.15] tracking-tight xl:text-5xl">{isStoriesSite ? "Read, write and share stories with the world." : "Pick up where you stopped."}</h2>
            <p className="mt-4 text-[17px] leading-relaxed text-white/80">{isStoriesSite ? "One account keeps your writing, saved stories and conversations with you on every device." : "Your scores, mistakes, saved files and revision plan follow you from phone to laptop."}</p>
            {!isStoriesSite && <ul className="mt-8 border-t border-white/15 text-[15px]">{["Question banks with the explanation under each answer", "Real CATs and past papers, timed or untimed", "Flashcards and a short review every day"].map((t) => <li key={t} className="border-b border-white/15 py-3">{t}</li>)}</ul>}
          </div>
        </div>
      <div className="flex min-w-0 items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full min-w-0 max-w-sm">
          <h1 className="font-serif text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            {resetToken ? "Choose a new password" : sent ? "Check your email" : mode === "signup" ? isStoriesSite ? "Create your writer account" : "Create your account" : "Sign in"}
          </h1>
          <p className="mb-7 mt-2 text-[15px] leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
            {resetToken
              ? "Use at least 8 characters. You will sign in with it straight after."
              : linkExpired
              ? "That reset link has expired or was already used. Type your email below and choose Forgot password to get a new one."
              : sent
              ? "We sent a link to confirm your email. Open it, then sign in here. If your admission number could not be matched, the admin will review your request."
              : new URLSearchParams(location.search).get("mku")
                ? "Books, timetables and course files are for Mount Kenya University students. Sign in with your student account."
                : isStoriesSite ? "Continue with Google to create or open your Stories account." : "Free with a Google account. New here? The same button creates your account."}
          </p>
          {resetToken && (
            <form onSubmit={saveNewPassword}>
              <label htmlFor="new-password" className="mb-1 block text-sm font-medium text-foreground">New password</label>
              <Input id="new-password" type="password" autoComplete="new-password" value={readerPassword} onChange={(e) => setReaderPassword(e.target.value)} className="mb-3" minLength={8} required />
              <label htmlFor="new-password-again" className="mb-1 block text-sm font-medium text-foreground">Type it again</label>
              <Input id="new-password-again" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="mb-4" minLength={8} required />
              <Button type="submit" className="w-full" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save new password"}</Button>
            </form>
          )}
          {sent && !resetToken && (
            <Button type="button" className="w-full" onClick={() => { setSent(false); setMode("signin"); setReaderPassword(""); setConfirmPassword(""); }}>Go to sign in</Button>
          )}

          {!sent && !resetToken && <>
          <Button type="button" onClick={google} disabled={busy} className="mb-4 h-auto min-h-12 w-full min-w-0 whitespace-normal px-3 py-3 text-center text-sm font-bold leading-snug sm:text-base">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : (
              <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-white">
                <svg viewBox="0 0 48 48" className="h-5 w-5"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M47 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.400 38 47 31.900 47 24.600z" /><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600l8-6.200z" /><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.400-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z" /></svg>
              </span>
            )}
            <span className="min-w-0">Continue with Google</span>
          </Button>

          {!showEmailAuth ? (
            <Button type="button" variant="outline" className="w-full" onClick={() => setShowEmailAuth(true)}>Use email instead</Button>
          ) : <>
          <div className="mb-4 flex items-center gap-3 text-sm text-muted-foreground">
            <span className="h-px flex-1 bg-border" /> with your email <span className="h-px flex-1 bg-border" />
          </div>

          <form onSubmit={emailAuth}>
            <label htmlFor="login-email" className="mb-1 block text-sm font-medium text-foreground">Email</label>
            <Input id="login-email" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="mb-3" required />
            {mode === "signup" && (
              <>
                <label htmlFor="login-admission" className="mb-1 block text-sm font-medium text-foreground">MKU admission number</label>
                <Input id="login-admission" type="text" autoComplete="off" placeholder="Your admission number" value={admission} onChange={(e) => setAdmission(e.target.value)} className="mb-3" required />
              </>
            )}
            <label htmlFor="login-password" className="mb-1 block text-sm font-medium text-foreground">Password</label>
            <Input id="login-password" type="password" placeholder="Password" value={readerPassword} onChange={(e) => setReaderPassword(e.target.value)} className="mb-3" minLength={mode === "signup" ? 8 : undefined} required />
            {mode === "signup" && (
              <>
                <label htmlFor="login-confirm" className="mb-1 block text-sm font-medium text-foreground">Confirm password</label>
                <Input id="login-confirm" type="password" placeholder="Type the password again" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="mb-4" minLength={8} required />
              </>
            )}
            {mode === "signin" && <div className="mb-1" />}
            <Button type="submit" className="w-full gap-2" disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
              {mode === "signup" ? "Create account" : "Sign in"}
            </Button>
            {mode === "signin" && (
              <Button type="button" variant="link" onClick={resetPassword} disabled={busy} className="mt-2 w-full text-xs">
                Forgot password?
              </Button>
            )}
          </form>

          <button
            type="button"
            onClick={() => setMode((m) => (m === "signup" ? "signin" : "signup"))}
            className="mt-4 w-full text-center text-sm font-semibold text-primary underline underline-offset-4"
          >
            {mode === "signup" ? "I already have an account" : "New here? Create an account"}
          </button>
          {mode === "signup" && <p className="mt-3 text-center text-[13px] text-muted-foreground">Signing up with Google instead? You will be asked for your admission number once.</p>}
          <Button type="button" variant="ghost" className="mt-2 w-full text-xs" onClick={() => setShowEmailAuth(false)}>Back to Google sign-in</Button>
          </>}</>}
          <p className="mt-6 text-[15px]"><Link to="/blog" className="font-semibold text-primary hover:underline">Read the notes without an account</Link></p>
          {!isStoriesSite && <p className="mt-6 border-t border-border pt-4 text-[13px] leading-relaxed text-muted-foreground">We count visits in total only. Your searches and reading history are not stored in visitor statistics. <Link to="/privacy" className="underline">Privacy</Link></p>}
        </div>
      </div>
      </div>
    </div>
  );
}
