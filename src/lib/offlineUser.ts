import type { User } from "@supabase/supabase-js";

/** Who was signed in on this phone, so their pages still open without internet. It holds no key: everything on the server still needs the real sign-in. */
const KEY = "ompath:offline-user";
export function rememberUser(user: User | null): void {
  try {
    if (!user) { localStorage.removeItem(KEY); return; }
    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    localStorage.setItem(KEY, JSON.stringify({ id: user.id, email: user.email, user_metadata: { full_name: meta.full_name, name: meta.name } }));
  } catch { /* storage blocked */ }
}
export function offlineUser(): User | null {
  try {
    const u = JSON.parse(localStorage.getItem(KEY) || "null");
    return u?.id ? { app_metadata: {}, aud: "", created_at: "", ...u } as User : null;
  } catch { return null; }
}
