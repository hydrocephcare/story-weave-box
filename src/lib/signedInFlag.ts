/** A note left in this browser while someone is signed in. Guests can then be given public lists without waiting for the sign-in check. It grants nothing. */
const KEY = "ompath:signed-in";

export function rememberSignedIn(signedIn: boolean): void {
  try {
    if (signedIn) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch { /* storage may be blocked */ }
}

export function isGuest(): boolean {
  try { return !localStorage.getItem(KEY); } catch { return false; }
}
