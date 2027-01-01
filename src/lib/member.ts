import { useSyncExternalStore } from "react";
import { MAIN, addressOf, siteOf } from "@/lib/hosts.js";
import { hereSite } from "@/lib/here";
import { supabase } from "@/integrations/supabase/client";

/** Who is signed in, as every OmpathStudy address knows it. The main site leaves a note for the others (functions/_lib/pass.js). */
const read = () => { try { const m = document.cookie.match(/(?:^|;\s*)ompath_member=([^;]*)/); return m ? decodeURIComponent(m[1]) : ""; } catch { return ""; } };
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());
const subscribe = (f: () => void) => { listeners.add(f); window.addEventListener("focus", f); return () => { listeners.delete(f); window.removeEventListener("focus", f); }; };
/** The first name of the reader, or "" for a guest. */
export const useMember = () => useSyncExternalStore(subscribe, read, () => "");

let asked: { token: string; done: Promise<boolean> } | null = null;
export function leavePass(token: string): Promise<boolean> {
  if (asked?.token === token) return asked.done;
  const done = fetch("/api/pass", { method: "POST", headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) }).then((r) => { tell(); return r.ok; }).catch(() => { asked = null; return false; });
  asked = { token, done };
  return done;
}
export async function dropPass(): Promise<void> { asked = null; await fetch("/api/pass", { method: "DELETE", signal: AbortSignal.timeout(6000) }).catch(() => undefined); tell(); }

/** Where to sign in so that the reader comes back to this page. */
export const signInAt = (path: string) => `${hereSite && hereSite !== "study" ? MAIN : ""}/login?redirect=${encodeURIComponent(path)}`;
const tokenNow = async (): Promise<string> => { const { data } = await (supabase.auth as unknown as { getSession: () => Promise<{ data: { session: { access_token?: string } | null } }> }).getSession(); return data.session?.access_token ?? ""; };
/** After signing in: back to the page that asked, on whichever of our addresses it lives. */
export async function comeBack(path: string, go: (to: string) => void): Promise<void> {
  const site = siteOf(path);
  if (site !== "study") { const token = await tokenNow().catch(() => ""); if (token) await leavePass(token); }
  if (!hereSite || site === hereSite) return go(path);
  window.location.replace(addressOf(path));
}
