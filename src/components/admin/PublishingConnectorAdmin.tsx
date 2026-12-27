import { useEffect, useState } from "react";
import { Check, Copy, KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getSetting, saveSetting } from "@/lib/appSettings";
import { useToast } from "@/hooks/use-toast";

const SETTING = "mcp_publishing_token_hash";
const ENDPOINT = "https://www.ompathstudy.com/api/mcp";

async function hashToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function createToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const raw = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  return `ops_live_${raw}`;
}

export default function PublishingConnectorAdmin() {
  const { toast } = useToast();
  const [active, setActive] = useState(false);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    getSetting(SETTING).then((value) => setActive(Boolean(value))).catch(() => setActive(false)).finally(() => setBusy(false));
  }, []);

  const rotate = async () => {
    setBusy(true);
    try {
      const next = createToken();
      await saveSetting(SETTING, await hashToken(next));
      setToken(next);
      setActive(true);
      setCopied(false);
      toast({ title: "Connector token generated", description: "Copy it now. For security, OmpathStudy stores only its hash and will not show it again." });
    } catch (error: any) {
      toast({ title: "Could not generate connector token", description: error?.message || "Try again.", variant: "destructive" });
    } finally { setBusy(false); }
  };

  const revoke = async () => {
    setBusy(true);
    try {
      await saveSetting(SETTING, "");
      setActive(false);
      setToken("");
      toast({ title: "Connector access revoked" });
    } catch (error: any) {
      toast({ title: "Could not revoke connector", description: error?.message || "Try again.", variant: "destructive" });
    } finally { setBusy(false); }
  };

  const copy = async (value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    toast({ title: "Copied to clipboard" });
  };

  return <section className="rounded-2xl border border-border bg-card p-4 sm:p-6">
    <div className="flex items-start gap-3">
      <span className="rounded-xl bg-primary/10 p-2 text-primary"><KeyRound className="h-5 w-5"/></span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2"><h3 className="font-serif text-xl font-bold">AI publishing connector</h3><span className={active ? "rounded-full bg-emerald-500/10 px-2 py-1 text-[11px] font-bold text-emerald-700" : "rounded-full bg-muted px-2 py-1 text-[11px] font-bold text-muted-foreground"}>{active ? "Token active" : "Not connected"}</span></div>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">Connect compatible AI agents to OmpathStudy using the Model Context Protocol (MCP). The connector can create drafts, publish approved MCQ banks and complete full examination papers, list drafts and check publishing status. Publishing is an explicit tool action and requires the agent to confirm the user's instruction.</p>
      </div>
    </div>
    <div className="mt-4 rounded-xl border border-border bg-muted/30 p-3 sm:p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">MCP server URL</p>
      <div className="mt-2 flex flex-wrap items-center gap-2"><code className="min-w-0 flex-1 break-all text-sm">{ENDPOINT}</code><Button size="sm" variant="outline" onClick={() => void copy(ENDPOINT)}><Copy className="mr-1.5 h-3.5 w-3.5"/>Copy URL</Button></div>
      <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0"/>AI agents can publish content directly when explicitly instructed. The connector validates structure and category before publishing; it does not independently verify medical accuracy or answer keys. Review the agent's work and only provide the token to trusted agents.</p>
    </div>
    {token && <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/5 p-3 sm:p-4">
      <p className="text-sm font-bold">Copy this token now — it is shown only once</p>
      <code className="mt-2 block break-all rounded-lg bg-background p-3 text-xs">{token}</code>
      <Button className="mt-3" size="sm" onClick={() => void copy(token)}><Copy className="mr-2 h-4 w-4"/>{copied ? "Copied" : "Copy token"}</Button>
    </div>}
    <div className="mt-4 flex flex-wrap gap-2">
      <Button onClick={() => void rotate()} disabled={busy}><RefreshCw className="mr-2 h-4 w-4"/>{active ? "Rotate connector token" : "Generate connector token"}</Button>
      {active && <Button variant="outline" onClick={() => void revoke()} disabled={busy}>Revoke access</Button>}
    </div>
    <details className="mt-4 rounded-xl border border-border p-3">
      <summary className="cursor-pointer text-sm font-semibold">How to connect AI tools</summary>
      <div className="mt-3 space-y-3 text-sm leading-6">
        <div><p className="font-semibold">Claude Code</p><p className="text-xs text-muted-foreground">Run this in your terminal after generating a token. Replace YOUR_TOKEN with the one-time token.</p><pre className="mt-2 overflow-x-auto rounded-lg bg-muted p-3 text-xs">claude mcp add --transport http --header "Authorization: Bearer YOUR_TOKEN" ompathstudy {ENDPOINT}</pre></div>
        <div><p className="font-semibold">ChatGPT</p><p className="text-xs text-muted-foreground">ChatGPT custom MCP access is plan- and workspace-gated. Current OpenAI documentation limits full write-capable MCP access to Business / Enterprise / Edu; Pro connections are read/fetch only, and Free accounts may not expose custom MCP connections. This connector needs write access to create drafts, so use Claude Code or another MCP client if your ChatGPT account cannot run write tools.</p></div>
        <div><p className="font-semibold">Other MCP-compatible clients</p><p className="text-xs text-muted-foreground">Add a remote Streamable HTTP MCP server at the URL above and supply the token as an HTTP Bearer authorization header.</p></div>
      </div>
    </details>
  </section>;
}
