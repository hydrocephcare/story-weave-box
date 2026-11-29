import { useCallback, useEffect, useState } from "react";
import { Check, Copy, KeyRound, Loader2, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type Config = { configured: boolean; runtimeReady: boolean; aiReady: boolean; grokReady?: boolean; geminiReady?: boolean; grokSource?: string; geminiSource?: string; updatedAt: string | null; key?: string };
export default function PolishConnect() {
  const [config, setConfig] = useState<Config | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState(false);

  const request = useCallback(async (method: "GET" | "POST", body?: unknown) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error("Sign in with the administrator account first.");
    const response = await fetch("/api/ai?task=polishConfig", {
      method,
      headers: { "content-type": "application/json", Authorization: `Bearer ${session.access_token}` },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Polish configuration failed (${response.status}).`);
    return data as Config;
  }, []);

  const load = useCallback(async () => {
    setLoading(true); setMsg("");
    try { setConfig(await request("GET")); }
    catch (error) { setMsg(error instanceof Error ? error.message : "Could not check the polishing connection."); }
    finally { setLoading(false); }
  }, [request]);

  useEffect(() => { void load(); }, [load]);

  const rotate = async () => {
    setBusy(true); setMsg(""); setKey(null);
    try {
      const result = await request("POST", { action: "rotate" });
      setConfig(result); setKey(result.key || null);
      setMsg("New secret saved in Neon and activated immediately. Article-open reviews run silently in the background; no scheduled batch is needed.");
    } catch (error) {
      setMsg(error instanceof Error ? error.message : "Could not update the polishing secret.");
    } finally { setBusy(false); }
  };

  const copy = async () => {
    if (!key) return;
    try { await navigator.clipboard.writeText(key); setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
    catch { setMsg("Clipboard access was blocked. Select and copy the key manually."); }
  };

  return (
    <section className="mt-8 max-w-2xl rounded-2xl border border-border p-5" aria-label="Blog polishing connection">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary"><KeyRound className="h-4 w-4" aria-hidden /> Blog polishing connection</div>
      {loading ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Checking Neon and AI providers…</p>
      ) : (
        <div className="mt-3 space-y-2 text-sm">
          <p className="flex items-center gap-2">{config?.configured ? <Check className="h-4 w-4 text-emerald-500" /> : <span className="h-2 w-2 rounded-full bg-amber-500" />} Site-managed secret: {config?.configured ? "active in Neon" : "not configured"}</p>
          <p className="flex items-center gap-2">{config?.grokReady ? <Check className="h-4 w-4 text-emerald-500" /> : <span className="h-2 w-2 rounded-full bg-amber-500" />} Grok (xAI) writer key: {config?.grokReady ? "configured in " + (config.grokSource || "server runtime") : "missing from Supabase and Cloudflare"}</p>
          <p className="flex items-center gap-2">{config?.geminiReady ? <Check className="h-4 w-4 text-emerald-500" /> : <span className="h-2 w-2 rounded-full bg-amber-500" />} Gemini reviewer key: {config?.geminiReady ? "configured in " + (config.geminiSource || "server runtime") : "missing from Supabase and Cloudflare"}</p>
          {config?.updatedAt && <p className="text-xs text-muted-foreground">Last changed: {new Date(config.updatedAt).toLocaleString()}</p>}
        </div>
      )}
      {key && (
        <div className="mt-4 space-y-2">
          <p className="text-sm font-semibold">Optional: copy this key for local batch tools. It is shown only once.</p>
          <p className="break-all rounded-xl bg-muted/60 px-3 py-3 font-mono text-xs">{key}</p>
          <button type="button" onClick={copy} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold"><Copy className="h-4 w-4" />{copied ? "Copied" : "Copy key"}</button>
        </div>
      )}
      <div className="mt-4 rounded-xl bg-muted/50 p-3 text-sm leading-relaxed">
        <p className="font-semibold">How this works</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>The review secret is stored in Neon and takes effect immediately when created or rotated here.</li>
          <li>Article drafts, published content and prior versions are stored in Neon. Supabase is a technical AI gateway only; it does not store article bodies.</li>
          <li>The Supabase <strong>ompath-ai</strong> Edge Function is the preferred stateless AI gateway and should hold <strong>XAI_API_KEYS</strong> for Grok and <strong>GEMINI_API_KEYS</strong> for Gemini. Cloudflare Pages uses <strong>DATABASE_URL</strong> for Neon and may hold provider keys only as a fallback. Never paste provider secrets into this page or into chat.</li>
          <li>Article-open reviews are triggered by readers. They do not run on a timer or consume credits for articles nobody opens.</li>
          <li>The optional copied key is only for the local manual batch utility and protected provider-health checks.</li>
        </ul>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" disabled={busy || loading} onClick={() => void rotate()} className="inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold disabled:opacity-50">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} {config?.configured ? "Rotate secret" : "Create secret"}
        </button>
        <button type="button" disabled={busy || loading} onClick={() => void load()} className="inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold disabled:opacity-50">Check again</button>
      </div>
      {msg && <p className="mt-3 text-sm font-medium text-foreground" role="status">{msg}</p>}
    </section>
  );
}
