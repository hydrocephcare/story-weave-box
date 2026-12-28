// Students see the product, never the machinery. Any message on its way to the screen passes here: one that talks about
// services, codes or keys is swapped for a plain sentence. The real text still goes to the console and to the admin pages.
const MACHINERY = /\b(supabase|neon|cloudflare|groq|gemini|nvidia|openrouter|cerebras|postgres\w*|postgrest|pgrst\w*|sql|json|jwt|api|cors|gateway|edge function|endpoint|worker|cool(?:ing)?[- ]?down|quota|rate.?limit\w*|rls|row-level|schema|column|relation|null value|undefined|typeerror|syntaxerror|referenceerror|stack|provider|payload|runtime|timed? ?out|aborted|constraint|violates|is not (?:a function|configured|defined))\b|\b(?:http|status|error|code)\W{0,3}[45]\d\d\b|\([45]\d\d\)|unexpected token|non-2xx|cannot read prop/i;
const OFFLINE = /failed to fetch|failed to load|importscripts|networkerror|network ?error|load failed|fetch failed|network request failed|err_(?:network|internet)/i;

export const BUSY = "That did not work just now. Please try again in a moment.";
export const NO_CONNECTION = "We could not reach the site. Check your connection and try again.";

export function plainMessage(message: unknown, fallback = BUSY): string {
  const text = String((message as { message?: string })?.message ?? message ?? "").trim();
  if (!text) return fallback;
  if (OFFLINE.test(text)) return NO_CONNECTION;
  return MACHINERY.test(text) ? fallback : text;
}

/** Admin pages keep the exact text: that is where faults are looked into. */
export const onAdminPage = () => typeof location !== "undefined" && location.pathname.startsWith("/admin");
