import { useEffect, useState } from "react";
import { Loader2, Save, ShieldCheck, Trash2, Plus, X } from "lucide-react";
import { getSetting, saveSetting } from "@/lib/store";
import { supabase } from "@/integrations/supabase/client";
import { AccessPlan, DEFAULT_PLANS, loadPaymentSettings } from "@/lib/access";
import { DEFAULT_SITE_SETTINGS, loadSiteSettings } from "@/lib/site-settings";
import { toast } from "@/hooks/use-toast";
import { setSubscriptionMode, useSubscriptionMode } from "@/lib/subscriptionMode";

/** Admin panel: site paywall, Reveal access, PDF downloads and subscription plans. */
export default function PaymentSettingsAdmin() {
  const [price, setPrice] = useState("0");
  const [revealPrice, setRevealPrice] = useState("5");
  const [ratio, setRatio] = useState("0.25");
  const [downloads, setDownloads] = useState(true);
  const [plans, setPlans] = useState<AccessPlan[]>(DEFAULT_PLANS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [passes, setPasses] = useState<{ code: string; plan: string; expires_at: string; amount: number; currency?: string }[]>([]);
  const [founderVisible, setFounderVisible] = useState(false);
  const [guestSlideView, setGuestSlideView] = useState<"all" | "half">("all");
  const [redacted, setRedacted] = useState(DEFAULT_SITE_SETTINGS.redactedNames.join(", "));
  const [showCounts, setShowCounts] = useState(false);
  const [paystackEnabled, setPaystackEnabled] = useState(false);
  const subsOn = useSubscriptionMode();
  const [switching, setSwitching] = useState(false);
  const [hostedCheckoutEnabled, setHostedCheckoutEnabled] = useState(false);
  const [savingHostedCheckout, setSavingHostedCheckout] = useState(false);
  const toggleHostedCheckout = async (enabled: boolean) => {
    setSavingHostedCheckout(true);
    try {
      await saveSetting("paystack_hosted_checkout_enabled", enabled ? "true" : "false");
      setHostedCheckoutEnabled(enabled);
      toast({ title: enabled ? "Paystack redirect button enabled" : "Paystack redirect button hidden", description: enabled ? "The separate Paystack checkout button is now visible." : "The separate Paystack checkout button is hidden. The normal on-page payment options remain available." });
    } catch (e) {
      toast({ title: "Could not update the redirect button", description: e instanceof Error ? e.message : "Please try again.", variant: "destructive" });
    } finally { setSavingHostedCheckout(false); }
  };
  const [aiDaily, setAiDaily] = useState("8");
  const [noteWeekly, setNoteWeekly] = useState("2");
  const [flashWeekly, setFlashWeekly] = useState("2");
  const [mcqWeekly, setMcqWeekly] = useState("2");
  const [essayWeekly, setEssayWeekly] = useState("2");
  const [pictureDaily, setPictureDaily] = useState("15");
  const [topicWeekly, setTopicWeekly] = useState("1");
  const flip = async (next: boolean) => {
    setSwitching(true);
    try {
      await setSubscriptionMode(next, next);
      toast({ title: next ? "Subscriptions are on" : "Subscriptions are off", description: next ? "Original prices, plans, Pro features and free limits restored. Reload this panel to see the values." : "Everything is free for everyone." });
    } catch (e) { toast({ title: "Could not switch", description: e instanceof Error ? e.message : "", variant: "destructive" }); }
    setSwitching(false);
  };

  useEffect(() => {
    Promise.all([
      getSetting("access_price_kes"),
      getSetting("reveal_price_kes"),
      getSetting("paywall_free_ratio"),
      getSetting("pdf_download_enabled"),
      getSetting("access_plans"),
      getSetting("founder_page_visible"),
      getSetting("guest_slide_view"),
      getSetting("redacted_names"),
      getSetting("show_content_counts"),
      getSetting("paystack_enabled"),
      getSetting("paystack_hosted_checkout_enabled"),
      getSetting("free_ompath_ai_daily"),
      getSetting("free_ai_note_generation_weekly"),
      getSetting("free_ai_flashcard_generation_weekly"),
      getSetting("free_ai_mcq_generation_weekly"),
      getSetting("free_ai_essay_generation_weekly"),
      getSetting("free_ai_picture_questions_daily"),
      getSetting("free_topic_page_generation_weekly"),
     ]).then(([p, rp, r, d, pl, fv, gsv, rn, sc, pe, hosted, ad, nw, fw, mw, ew, pd, tw]) => {
      setPrice(p || "0");
      setRevealPrice(rp === "" ? "5" : (rp || "5"));
      setRatio(r || "0.25");
      setDownloads((d || "true") !== "false");
      setFounderVisible(fv === "true");
      setGuestSlideView(gsv === "half" ? "half" : "all");
      setRedacted((rn ?? "").trim() || DEFAULT_SITE_SETTINGS.redactedNames.join(", "));
      setShowCounts(sc === "true");
      setPaystackEnabled(pe === "true");
      setHostedCheckoutEnabled(hosted === "true");
      setAiDaily(ad || "8"); setNoteWeekly(nw || "2"); setFlashWeekly(fw || "2");
      setMcqWeekly(mw || "2"); setEssayWeekly(ew || "2"); setPictureDaily(pd || "15"); setTopicWeekly(tw || "1");
      try {
        const parsed = JSON.parse(pl || "[]");
        if (Array.isArray(parsed) && parsed.length) setPlans(parsed);
      } catch { /* keep defaults */ }
      setLoading(false);
    });
  }, []);

  const loadPasses = async () => {
    const { data } = await supabase.functions.invoke("access-code", { body: { action: "list" } });
    setPasses(data?.passes || []);
  };

  const save = async () => {
    setSaving(true);
    try {
      await saveSetting("access_price_kes", String(Math.max(0, Number(price) || 0)));
      await saveSetting("reveal_price_kes", String(Math.max(0, Number(revealPrice) || 0)));
      await saveSetting("paywall_free_ratio", String(Math.min(0.9, Math.max(0.05, Number(ratio) || 0.25))));
      await saveSetting("pdf_download_enabled", downloads ? "true" : "false");
      await saveSetting("access_plans", JSON.stringify(plans));
      await saveSetting("founder_page_visible", founderVisible ? "true" : "false");
      await saveSetting("guest_slide_view", guestSlideView);
      await saveSetting("redacted_names", redacted);
      await saveSetting("show_content_counts", showCounts ? "true" : "false");
      await saveSetting("paystack_enabled", paystackEnabled ? "true" : "false");
      const quota = (v: string, max: number) => String(Math.max(0, Math.min(max, Math.floor(Number(v) || 0))));
      await Promise.all([
        saveSetting("free_ompath_ai_daily", quota(aiDaily, 1000)),
        saveSetting("free_ai_note_generation_weekly", quota(noteWeekly, 100)),
        saveSetting("free_ai_flashcard_generation_weekly", quota(flashWeekly, 100)),
        saveSetting("free_ai_mcq_generation_weekly", quota(mcqWeekly, 100)),
        saveSetting("free_ai_essay_generation_weekly", quota(essayWeekly, 100)),
        saveSetting("free_ai_picture_questions_daily", quota(pictureDaily, 1000)),
        saveSetting("free_topic_page_generation_weekly", quota(topicWeekly, 100)),
      ]);
      await loadPaymentSettings(true);
      await loadSiteSettings(true);
      toast({ title: "Payment settings saved" });
    } catch (e) {
      toast({ title: "Could not save", description: e instanceof Error ? e.message : "", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const updatePlan = (i: number, patch: Partial<AccessPlan>) =>
    setPlans((prev) => prev.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));

  const addPlan = () => setPlans((prev) => [
    ...prev,
    { id: `plan-${Date.now().toString(36)}`, label: "New pass", price: 700, internationalPrice: 21, days: 90, download: true },
  ]);

  const removePlan = (i: number) => setPlans((prev) => prev.filter((_, idx) => idx !== i));

  if (loading) {
    return <div className="flex min-h-[30vh] items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  }

  const isFree = (Number(price) || 0) <= 0;
  const revealIsFree = (Number(revealPrice) || 0) <= 0;
  const hiddenPct = Math.round((1 - (Number(ratio) || 0.25)) * 100);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="mb-1 font-serif text-xl font-bold text-foreground">Payments &amp; access</h2>
        <p className="text-sm text-muted-foreground">
          Questions stay free to read. Reveal answers and PDF handouts can be controlled separately below.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="min-w-0">
          <p className="text-sm font-bold text-foreground">Subscriptions are {subsOn ? "ON" : "OFF"}</p>
          <p className="text-xs text-muted-foreground">{subsOn ? "Reveal, Pro features, daily limits and the subscribe prompts follow the settings below." : "Everything is free for everyone. Switching on restores the original defaults: Reveal KSh 5, 25% of locked pages free, Aponerosis KSh 150 (90 days), Annual KSh 400, Pro features."}</p>
        </div>
        <button type="button" disabled={switching} onClick={() => flip(!subsOn)} className="rounded-full bg-primary px-4 py-2 text-xs font-bold text-primary-foreground disabled:opacity-60">{switching ? "Saving…" : subsOn ? "Switch off" : "Switch on with defaults"}</button>
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 text-sm font-bold text-foreground"><ShieldCheck className="h-4 w-4 text-primary" /> Paystack payments</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Master switch for Paystack checkout on OmpathStudy. When off, new card, M-Pesa and Airtel payments are blocked. Existing OneKitty and PalPlus integrations are unaffected.</p>
          </div>
          <label className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-foreground">
            <input type="checkbox" checked={paystackEnabled} onChange={(e) => setPaystackEnabled(e.target.checked)} className="h-4 w-4 accent-primary" />
            {paystackEnabled ? "Active" : "Inactive"}
          </label>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">Save settings below to apply the change. The server also checks this setting before accepting a payment request.</p>
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-foreground">Separate Paystack redirect button</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Controls only the “Pay with Paystack” button that sends readers to a separate Paystack page. Turning this off does not affect the normal on-page M-Pesa, Airtel or card payment options.</p>
          </div>
          <label className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-foreground">
            <input type="checkbox" checked={hostedCheckoutEnabled} disabled={savingHostedCheckout} onChange={(e) => void toggleHostedCheckout(e.target.checked)} className="h-4 w-4 accent-primary" />
            {savingHostedCheckout ? "Saving…" : hostedCheckoutEnabled ? "Visible" : "Hidden"}
          </label>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">This switch saves immediately. Default: hidden.</p>
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Site price (KES)</span>
            <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="numeric" className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary" />
            <span className="mt-1 block text-[11px] text-muted-foreground">
              {isFree ? "0 = everything free. Readers see a “this page is free to view” banner." : "Locked pages show the paywall after the free portion."}
            </span>
          </label>

          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Reveal price (KES)</span>
            <input value={revealPrice} onChange={(e) => setRevealPrice(e.target.value)} inputMode="numeric" min="0" className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary" />
            <span className="mt-1 block text-[11px] text-muted-foreground">
              {revealIsFree ? "0 = Reveal is FREE for everyone." : `KSh ${Math.max(0, Number(revealPrice) || 0)} = Reveal requires an active paid subscription. Admin access does not bypass Reveal.`}
            </span>
          </label>

          <label className="block sm:col-span-2">
            <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Free portion of a page</span>
            <input type="range" min="0.05" max="0.9" step="0.05" value={ratio} onChange={(e) => setRatio(e.target.value)} className="mt-3 w-full accent-primary" />
            <span className="mt-1 block text-[11px] text-muted-foreground">
              {Math.round((Number(ratio) || 0.25) * 100)}% visible · <strong>{hiddenPct}% hidden</strong> (e.g. 20 questions → {Math.max(1, Math.floor(20 * (Number(ratio) || 0.25)))} free)
            </span>
          </label>
        </div>

        <label className="mt-4 flex items-center gap-2 text-sm text-foreground">
          <input type="checkbox" checked={downloads} onChange={(e) => setDownloads(e.target.checked)} className="accent-primary" />
          Allow watermarked PDF handout downloads
        </label>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          Handouts are deliberately abridged: about half the plates, no teaching notes, no reader corrections, and a diagonal watermark carrying the buyer’s pass code so leaks are traceable.
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="mb-1">
          <h3 className="text-sm font-bold text-foreground">Free feature allowances</h3>
          <p className="mt-1 text-xs text-muted-foreground">These limits apply per student. Active subscribers and administrators receive unlimited use. Set a limit to 0 to require premium access immediately.</p>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-xs font-semibold text-foreground">Ompath AI questions / day<input type="number" min="0" max="1000" value={aiDaily} onChange={(e) => setAiDaily(e.target.value)} className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></label>
          <label className="text-xs font-semibold text-foreground">AI note generations / week<input type="number" min="0" max="100" value={noteWeekly} onChange={(e) => setNoteWeekly(e.target.value)} className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></label>
          <label className="text-xs font-semibold text-foreground">AI flashcard generations / week<input type="number" min="0" max="100" value={flashWeekly} onChange={(e) => setFlashWeekly(e.target.value)} className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></label>
          <label className="text-xs font-semibold text-foreground">AI MCQ generations / week<input type="number" min="0" max="100" value={mcqWeekly} onChange={(e) => setMcqWeekly(e.target.value)} className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></label>
          <label className="text-xs font-semibold text-foreground">AI essay practice generations / week<input type="number" min="0" max="100" value={essayWeekly} onChange={(e) => setEssayWeekly(e.target.value)} className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></label>
          <label className="text-xs font-semibold text-foreground">AI picture questions / day<input type="number" min="0" max="1000" value={pictureDaily} onChange={(e) => setPictureDaily(e.target.value)} className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></label>
          <label className="text-xs font-semibold text-foreground">AI topic pages / week<input type="number" min="0" max="100" value={topicWeekly} onChange={(e) => setTopicWeekly(e.target.value)} className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-2 text-sm" /></label>
        </div>
      </div>

        <p className="mb-3 text-xs font-bold uppercase tracking-wide text-muted-foreground">Site visibility</p>
        <label className="mb-3 block">
          <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Guests on image-answer papers</span>
          <select value={guestSlideView} onChange={(e) => setGuestSlideView(e.target.value as "all" | "half")} className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary">
            <option value="all">Can browse every plate (answers still locked)</option>
            <option value="half">Can browse half the paper only</option>
          </select>
        </label>
        <label className="mb-3 block">
          <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Names to hide from content</span>
          <input value={redacted} onChange={(e) => setRedacted(e.target.value)} placeholder="Beda, Otieno" className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary" />
          <span className="mt-1 block text-[11px] text-muted-foreground">Comma-separated. Lecturer names are scrubbed when pages render — the stored source is untouched.</span>
        </label>
        <label className="mb-2 flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={founderVisible} onChange={(e) => setFounderVisible(e.target.checked)} className="accent-primary" /> Show the “About the founder” page</label>
        <label className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={showCounts} onChange={(e) => setShowCounts(e.target.checked)} className="accent-primary" /> Show plate / question counts in banners</label>
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <div className="mb-3 flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Subscription passes</p><button type="button" onClick={addPlan} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs font-semibold text-foreground hover:border-primary/50 hover:text-primary"><Plus className="h-3 w-3" /> Add pass</button></div>
        <div className="space-y-3">
          {plans.map((p, i) => (
            <div key={p.id} className="grid gap-2 sm:grid-cols-[1.4fr_0.7fr_0.7fr_0.7fr_auto] sm:items-center">
              <input value={p.label} onChange={(e) => updatePlan(i, { label: e.target.value })} placeholder="Label" className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary" />
              <input value={String(p.price)} onChange={(e) => updatePlan(i, { price: Number(e.target.value) || 0 })} inputMode="numeric" placeholder="KES" aria-label={`${p.label} Kenyan price in KES`} className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary" />
              <input value={String(p.internationalPrice ?? 21)} onChange={(e) => updatePlan(i, { internationalPrice: Number(e.target.value) || 0 })} inputMode="decimal" placeholder="USD" aria-label={`${p.label} international price in USD`} className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary" />
              <input value={String(p.days)} onChange={(e) => updatePlan(i, { days: Number(e.target.value) || 1 })} inputMode="numeric" placeholder="Days" className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary" />
              <div className="flex items-center gap-3"><label className="flex items-center gap-1.5 text-xs font-semibold text-foreground"><input type="checkbox" checked={p.download !== false} onChange={(e) => updatePlan(i, { download: e.target.checked })} className="accent-primary" /> PDF</label><button type="button" onClick={() => removePlan(i)} aria-label={`Remove ${p.label}`} className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border text-muted-foreground hover:border-destructive/50 hover:text-destructive"><X className="h-3.5 w-3.5" /></button></div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">Access follows the subscriber's signed-in email on every device.</p>
      </div>

      <button type="button" onClick={save} disabled={saving} className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-60">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save settings</button>

      <div className="rounded-xl border border-border bg-card p-5">
        <div className="mb-3 flex items-center justify-between"><p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5 text-primary" /> Issued passes</p><button type="button" onClick={loadPasses} className="rounded-full border border-border px-3 py-1 text-xs font-semibold text-foreground">Load recent</button></div>
        {passes.length === 0 ? <p className="text-xs text-muted-foreground">No passes loaded.</p> : <ul className="divide-y divide-border text-sm">{passes.map((p) => <li key={p.code} className="flex items-center justify-between py-2"><span className="font-mono font-bold text-foreground">{p.code}</span><span className="text-xs text-muted-foreground">{p.plan} · {p.currency || "KES"} {p.amount} · until {new Date(p.expires_at).toLocaleDateString()}</span></li>)}</ul>}
        <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-muted-foreground"><Trash2 className="h-3 w-3" /> Passes expire automatically — no manual cleanup needed.</p>
      </div>
    </div>
  );
}
