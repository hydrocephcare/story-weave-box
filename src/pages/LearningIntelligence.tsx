import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Loader2, ShieldCheck } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { updateMetaTags } from "@/lib/seo";

type Device = { id: string; label: string; created_at: string; last_seen_at: string | null; revoked_at: string | null };
type Topic = { topic: string; group: string; deck: string; reviews: number; againRate: number; status: string; why: string };

const TONE: Record<string, string> = { weak: "text-red-700 bg-red-50", shaky: "text-amber-700 bg-amber-50", steady: "text-teal-700 bg-teal-50", not_enough_data: "text-muted-foreground bg-muted" };
const LABEL: Record<string, string> = { weak: "Needs work", shaky: "Shaky", steady: "Steady", not_enough_data: "Not enough data" };

export default function LearningIntelligence() {
  const { user, session, loading } = useAuth();
  const [consent, setConsent] = useState<boolean | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [digest, setDigest] = useState<string>("");
  const [code, setCode] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const [linkId, setLinkId] = useState<string | null>(null);
  const [linked, setLinked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    const fromUrl = params.get("link");
    if (fromUrl && /^[A-Za-z0-9]{16,64}$/.test(fromUrl)) { sessionStorage.setItem("oli-link", `${fromUrl}|${Date.now()}`); setLinkId(fromUrl); return; }
    const [saved, at] = (sessionStorage.getItem("oli-link") || "").split("|");
    if (saved && Date.now() - Number(at) < 10 * 60 * 1000) setLinkId(saved); else { sessionStorage.removeItem("oli-link"); setLinkId(null); }
  }, [params]);
  useEffect(() => { updateMetaTags({ title: "Learning Intelligence", description: "Link Anki to see which topics need work." }); }, []);

  const call = useCallback(async (body: Record<string, unknown>) => {
    const r = await fetch("/api/oli", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Something went wrong.");
    return j;
  }, [session]);

  const refresh = useCallback(async () => {
    try {
      const s = await call({ action: "status" });
      setConsent(s.consent);
      if (s.consent) {
        setDevices((await call({ action: "devices" })).devices);
        setTopics((await call({ action: "profile" })).profile.topics);
        setDigest((await call({ action: "digest" })).digest?.message || "");
      }
    } catch (e) { setMsg(e instanceof Error ? e.message : "Unavailable."); setConsent(false); }
  }, [call]);
  useEffect(() => { if (session) void refresh(); }, [session, refresh]);

  const run = async (fn: () => Promise<void>) => { setBusy(true); setMsg(""); try { await fn(); } catch (e) { setMsg(e instanceof Error ? e.message : "Failed."); } finally { setBusy(false); } };

  const dropLink = () => { sessionStorage.removeItem("oli-link"); setLinkId(null); if (params.get("link")) { const next = new URLSearchParams(params); next.delete("link"); setParams(next, { replace: true }); } };
  const approve = async () => {
    setBusy(true); setMsg("");
    try { await call({ action: "link-approve", requestId: linkId }); dropLink(); setLinked(true); await refresh(); }
    catch (e) { dropLink(); setMsg((e instanceof Error ? e.message : "That link expired.") + " Nothing is wrong with your account."); }
    finally { setBusy(false); }
  };
  const linkCard = linkId && !linked ? (
    <section className="rounded-xl border-2 border-teal-600 bg-card p-5">
      <h2 className="font-semibold">Connect Anki Card Maker on your PC?</h2>
      <p className="mt-1 text-sm text-muted-foreground">It will send your Anki review ratings and timings (never card text) so this page can show which topics need work. You can unlink it or erase the data any time.</p>
      <div className="mt-3 flex items-center gap-4"><button disabled={busy || !user} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50" onClick={approve}>Allow and connect</button>
        <button className="text-sm underline" onClick={dropLink}>Not now</button></div>
    </section>
  ) : linked ? <p className="rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-800">Connected. You can go back to Card Maker: it finishes linking by itself.</p> : null;

  if (loading) return <div className="p-10 text-center"><Loader2 className="mx-auto animate-spin" /></div>;
  if (!user) return <main className="mx-auto max-w-xl p-8"><h1 className="text-2xl font-bold">Learning Intelligence</h1><p className="mt-2 text-muted-foreground">Sign in to link Anki.</p><Link className="mt-4 inline-block underline" to="/auth">Sign in</Link>{linkId && <p className="mt-3 text-sm">After signing in, come back to this page to finish connecting Card Maker.</p>}</main>;

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 sm:p-8">
      <header><h1 className="text-2xl font-bold">Learning Intelligence</h1>
        <p className="text-sm text-muted-foreground">See which topics need work, from your own Anki reviews. <Link className="underline" to="/learning-intelligence">How it works</Link></p></header>
      {linkCard}
      {msg && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{msg}</p>}

      {consent === false && (
        <section className="rounded-xl border bg-card p-5">
          <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4 text-teal-600" /> Your data, your choice</h2>
          <p className="mt-2 text-sm text-muted-foreground">If you allow it, a small program on your PC sends your Anki review history (deck, rating, interval, time taken). It never sends your card text. Only you can see it. You can switch it off any time, which also unlinks every PC.</p>
          <button disabled={busy} className="mt-4 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50" onClick={() => run(async () => { await call({ action: "consent" }); await refresh(); })}>I agree, turn it on</button>
        </section>
      )}

      {consent && (
        <>
          <section className="rounded-xl border bg-card p-5">
            <h2 className="font-semibold">Link a computer</h2>
            <p className="mt-1 text-sm text-muted-foreground">Open Anki Card Maker (1.0.5 or newer) on the PC with Anki open, go to Learning and press <b>Connect to OmpathStudy</b>. It links in one click and then syncs by itself. A pairing code is only needed for manual setups.</p>
            {code ? <p className="mt-3 font-mono text-2xl tracking-widest">{code}<span className="ml-3 text-xs text-muted-foreground">valid 10 minutes, one use</span></p>
              : <button disabled={busy} className="mt-3 rounded-lg border px-4 py-2 text-sm" onClick={() => run(async () => setCode((await call({ action: "pair-start" })).code))}>Get a pairing code (manual setups)</button>}
            <ul className="mt-4 divide-y text-sm">
              {devices.map((d) => (
                <li key={d.id} className="flex items-center justify-between py-2">
                  <span>{d.label} <span className="text-muted-foreground">· {d.revoked_at ? "unlinked" : d.last_seen_at ? `last sync ${new Date(d.last_seen_at).toLocaleDateString()}` : "waiting for first sync"}</span></span>
                  {!d.revoked_at && <button className="text-red-600 underline" onClick={() => run(async () => { await call({ action: "revoke", deviceId: d.id }); await refresh(); })}>Unlink</button>}
                </li>
              ))}
            </ul>
          </section>

          {(() => {
            const last = devices.filter((d) => !d.revoked_at && d.last_seen_at).map((d) => new Date(d.last_seen_at as string).getTime()).sort((a, b) => b - a)[0];
            const days = last ? Math.floor((Date.now() - last) / 864e5) : null;
            return days !== null && days >= 3 ? <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">Your last sync was {days} days ago. Open Anki and Anki Card Maker on your PC and your newest reviews are added. Nothing is lost while you are away: Anki keeps your full history.</p> : null;
          })()}
          {digest && <section className="rounded-xl border bg-card p-5"><h2 className="font-semibold">This week</h2><p className="mt-1 text-sm">{digest}</p></section>}
          <section className="rounded-xl border bg-card p-5">
            <h2 className="font-semibold">Your topics</h2>
            {topics.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nothing yet. Sync from your PC and your topics appear here.</p> : (
              <ul className="mt-3 divide-y">
                {topics.map((t) => (
                  <li key={t.deck} className="py-3">
                    <div className="flex items-center justify-between gap-3"><span className="font-medium">{t.topic}{t.group && <span className="ml-2 text-xs text-muted-foreground">{t.group}</span>}</span>
                      <span className={`rounded-full px-2 py-0.5 text-xs ${TONE[t.status]}`}>{LABEL[t.status]}</span></div>
                    <p className="mt-1 text-xs text-muted-foreground">{t.why}</p>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-muted-foreground">Topics update every time you sync. A short summary is made every Thursday at midnight and you get a notification when something needs revisiting. Syncing happens when Anki and Anki Card Maker are both open (on start, then every 30 minutes); if either is closed it simply catches up next time.</p>
            <p className="mt-2 text-xs text-muted-foreground">Based on your Anki ratings only. A guide, not a grade.</p>
          </section>
          <div className="flex flex-wrap gap-4 text-sm">
            <button className="underline" onClick={() => run(async () => { const j = await call({ action: "export" }); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(j.export, null, 2)], { type: "application/json" })); a.download = "my-learning-data.json"; a.click(); })}>Download my data</button>
            <button className="text-red-600 underline" onClick={() => { if (window.confirm("Erase all synced review data and unlink every computer? This cannot be undone.")) void run(async () => { await call({ action: "delete-data", confirm: "DELETE" }); setCode(null); await refresh(); }); }}>Erase my data</button>
          </div>
          <button className="text-sm text-red-600 underline" onClick={() => run(async () => { await call({ action: "consent", grant: false }); setCode(null); await refresh(); })}>Turn off and unlink all computers</button>
        </>
      )}
    </main>
  );
}
