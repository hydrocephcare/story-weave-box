import { inApp } from "@/lib/phoneApp";
import { supabase } from "@/integrations/supabase/client";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "@/lib/supabase-config";

/** Canonical public origin used for OAuth redirects (production must be the .com domain). */
export function canonicalOrigin(): string {
  if (typeof window === "undefined") return "https://www.ompathstudy.com";
  const host = window.location.hostname;
  if (host.endsWith("ompathstudy.com")) return "https://www.ompathstudy.com";
  return window.location.origin;
}

/** Accept only an internal path after OAuth; never preserve an external URL. */
export function safePostLoginPath(value: unknown): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/account";
}

/**
 * Google sign-in for students, so subscriptions can be tied to an account.
 * Uses a plain full-page redirect (works on Vercel and inside the preview).
 */
export async function signInWithGoogle(): Promise<{ redirected?: boolean; error?: string }> {
  try {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        // from the Android app, Google opens in the phone's browser and this mark brings the student back into the app
        redirectTo: `${canonicalOrigin()}/auth/callback${inApp ? "?app_return=1" : ""}`,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) return { error: error.message };
    return { redirected: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Google sign-in failed" };
  }
}

/** Saves a new password using the one-time token from the reset email. */
export async function setPasswordFromLink(newPassword: string, token: string): Promise<void> {
  type Resetter = { resetPassword(input: { newPassword: string; token: string }): Promise<{ error?: { message?: string } | null }> };
  const auth = supabase.auth as unknown as { getBetterAuthInstance(): Resetter };
  const { error } = await auth.getBetterAuthInstance().resetPassword({ newPassword, token });
  if (!error) return;
  throw new Error(/token/i.test(error.message || "") ? "This link has expired or was already used. Ask for a new one." : error.message || "Please try again.");
}
