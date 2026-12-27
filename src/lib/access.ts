import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getSetting } from "@/lib/appSettings";
import { useAuth } from "@/hooks/useAuth";
import { loadSubscriptionMode, subscriptionsOn, useSubscriptionMode } from "@/lib/subscriptionMode";

export interface AccessPlan {
  id: string;
  label: string;
  price: number;
  /** USD price charged to visitors outside Kenya. */
  internationalPrice?: number;
  /** Configurable duration; days remains for compatibility with older plans. */
  durationValue?: number;
  durationUnit?: "minutes" | "hours" | "days" | "weeks" | "months" | "years";
  days: number;
  download?: boolean;
}

export interface PaymentSettings {
  /** 0 = everything free */
  price: number;
  /** Reveal price in KES. Defaults to 0 (free); only an explicit admin-set value >0 requires an active subscription. */
  revealPrice: number;
  /** fraction of a locked page that stays visible (0.25 = 75% hidden) */
  freeRatio: number;
  downloadEnabled: boolean;
  plans: AccessPlan[];
}

export const DEFAULT_PLANS: AccessPlan[] = [
  { id: "annual", label: "Annual subscription (12 months)", price: 150, internationalPrice: 21, durationValue: 1, durationUnit: "years", days: 365, download: true },
];

export const DEFAULT_SETTINGS: PaymentSettings = {
  price: 0,
  revealPrice: 0,
  freeRatio: 1,
  downloadEnabled: true,
  plans: DEFAULT_PLANS,
};

const PASS_KEY = "ompath_access_pass";
const PASS_EVENT = "ompath:access-pass-changed";
let settingsCache: { at: number; value: PaymentSettings } | null = null;
let linkedAccountCache: { key: string; at: number; value: AccountInfo } | null = null;
let linkedAccountPromise: { key: string; promise: Promise<AccountInfo> } | null = null;

export function normalizePassCode(value: string): string {
  return (value || "").trim().toUpperCase().replace(/\s+/g, "-").replace(/[^A-Z0-9-]/g, "");
}

async function accountFields(): Promise<{ email?: string; user_id?: string }> {
  try {
    const { data } = await supabase.auth.getUser();
    const user = data?.user;
    if (!user) return {};
    return { user_id: user.id, email: user.email ?? undefined };
  } catch {
    return {};
  }
}

export function resetPaymentSettings() { settingsCache = null; }

export async function loadPaymentSettings(force = false): Promise<PaymentSettings> {
  await loadSubscriptionMode(force);
  if (!force && settingsCache && Date.now() - settingsCache.at < 5 * 60_000) return settingsCache.value;
  if (!subscriptionsOn()) {
    // Subscriptions are switched off in Admin: everything is free and old database prices are ignored.
    const value: PaymentSettings = { price: 0, revealPrice: 0, freeRatio: 1, downloadEnabled: true, plans: DEFAULT_PLANS.map((plan) => ({ ...plan, price: 0 })) };
    settingsCache = { at: Date.now(), value };
    return value;
  }
  try {
    const [priceRaw, revealPriceRaw, ratioRaw, downloadRaw, plansRaw] = await Promise.all([
      getSetting("access_price_kes"),
      getSetting("reveal_price_kes"),
      getSetting("paywall_free_ratio"),
      getSetting("pdf_download_enabled"),
      getSetting("access_plans"),
    ]);
    let plans = DEFAULT_PLANS;
    try {
      const parsed = JSON.parse(plansRaw || "[]");
      if (Array.isArray(parsed) && parsed.length) plans = parsed as AccessPlan[];
    } catch { /* keep defaults */ }
    const ratio = Number(ratioRaw);
    const value: PaymentSettings = {
      price: priceRaw === "" ? 0 : Math.max(0, Number(priceRaw) || 0),
      revealPrice: revealPriceRaw === "" ? 0 : Math.max(0, Number(revealPriceRaw) || 0),
      freeRatio: Number.isFinite(ratio) && ratio > 0 && ratio < 1 ? ratio : 0.25,
      downloadEnabled: (downloadRaw || "true") !== "false",
      plans,
    };
    settingsCache = { at: Date.now(), value };
    return value;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export interface AccessPass {
  code: string;
  plan: string;
  expires_at: string;
  allow_download: boolean;
}

export function readStoredPass(): AccessPass | null {
  try {
    const raw = localStorage.getItem(PASS_KEY);
    if (!raw) return null;
    const pass = JSON.parse(raw) as AccessPass;
    if (!pass?.code || !pass?.expires_at) return null;
    if (new Date(pass.expires_at).getTime() <= Date.now()) {
      localStorage.removeItem(PASS_KEY);
      return null;
    }
    return pass;
  } catch {
    return null;
  }
}

export function storePass(pass: AccessPass) {
  try { localStorage.setItem(PASS_KEY, JSON.stringify(pass)); } catch { /* ignore */ }
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(PASS_EVENT, { detail: pass }));
}

export function clearPass() {
  try { localStorage.removeItem(PASS_KEY); } catch { /* ignore */ }
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(PASS_EVENT));
}

export async function verifyCode(code: string): Promise<{ ok: boolean; pass?: AccessPass; error?: string }> {
  const { data, error } = await supabase.functions.invoke("access-code", {
    body: { action: "verify", code: normalizePassCode(code), ...(await accountFields()) },
  });
  if (error) return { ok: false, error: "Could not check that code. Try again." };
  if (!data?.valid) return { ok: false, error: data?.error || "Invalid code." };
  const pass: AccessPass = {
    code: data.code,
    plan: data.plan,
    expires_at: data.expires_at,
    allow_download: data.allow_download !== false,
  };
  storePass(pass);
  return { ok: true, pass };
}

export async function issuePassForPayment(transactionId: string, plan?: string): Promise<AccessPass | null> {
  const { data, error } = await supabase.functions.invoke("access-code", {
    body: { action: "issue", transaction_id: transactionId, plan, ...(await accountFields()) },
  });
  if (error || !data?.success) return null;
  const pass: AccessPass = {
    code: data.code,
    plan: data.plan,
    expires_at: data.expires_at,
    allow_download: data.allow_download !== false,
  };
  storePass(pass);
  return pass;
}

export async function renamePassCode(currentCode: string, newCode: string): Promise<{ ok: boolean; pass?: AccessPass; error?: string }> {
  const { data, error } = await supabase.functions.invoke("access-code", {
    body: { action: "rename", code: currentCode, new_code: normalizePassCode(newCode), ...(await accountFields()) },
  });
  if (error) return { ok: false, error: "Could not change the code. Try again." };
  if (!data?.success) return { ok: false, error: data?.error || "Could not change the code." };
  const pass: AccessPass = {
    code: data.code,
    plan: data.plan,
    expires_at: data.expires_at,
    allow_download: data.allow_download !== false,
  };
  storePass(pass);
  return { ok: true, pass };
}

export interface AccountInfo {
  found: boolean;
  code?: string;
  plan?: string;
  amount?: number;
  expires_at?: string;
  expired?: boolean;
  allow_download?: boolean;
}

export async function fetchAccount(code?: string): Promise<AccountInfo> {
  const account = await accountFields();
  const { data, error } = await supabase.functions.invoke("access-code", {
    body: { action: "account", code: account.user_id ? undefined : (code ? normalizePassCode(code) : undefined), ...account },
  });
  if (error || !data) return { found: false };
  return data as AccountInfo;
}

function loadLinkedAccount(key: string, force = false): Promise<AccountInfo> {
  if (!force && linkedAccountCache?.key === key && Date.now() - linkedAccountCache.at < 60_000) {
    return Promise.resolve(linkedAccountCache.value);
  }
  if (!force && linkedAccountPromise?.key === key) return linkedAccountPromise.promise;
  const promise = fetchAccount()
    .then((value) => {
      linkedAccountCache = { key, at: Date.now(), value };
      return value;
    })
    .finally(() => {
      if (linkedAccountPromise?.key === key) linkedAccountPromise = null;
    });
  linkedAccountPromise = { key, promise };
  return promise;
}

export function useAccess() {
  const { isAdmin, user, loading: authLoading } = useAuth();
  const [settings, setSettings] = useState<PaymentSettings | null>(null);
  const [pass, setPass] = useState<AccessPass | null>(() => readStoredPass());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const syncPass = () => setPass(readStoredPass());
    window.addEventListener(PASS_EVENT, syncPass);
    window.addEventListener("storage", syncPass);
    return () => {
      window.removeEventListener(PASS_EVENT, syncPass);
      window.removeEventListener("storage", syncPass);
    };
  }, []);

  // Expire an access pass in the open tab at its actual server-issued expiry time.
  // This is important for short plans such as 1 hour; access must not linger until reload.
  useEffect(() => {
    let timer: number | undefined;
    let cancelled = false;
    const scheduleExpiryCheck = () => {
      if (cancelled) return;
      const stored = readStoredPass();
      if (!stored) {
        clearPass();
        setPass(null);
        linkedAccountCache = null;
        return;
      }
      const remaining = new Date(stored.expires_at).getTime() - Date.now();
      timer = window.setTimeout(() => {
        const current = readStoredPass();
        if (!current) {
          clearPass();
          setPass(null);
          linkedAccountCache = null;
        } else {
          scheduleExpiryCheck();
        }
      }, Math.max(1, Math.min(remaining + 5, 2_147_000_000)));
    };
    if (pass) scheduleExpiryCheck();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [pass?.expires_at]);

  useEffect(() => {
    let active = true;
    loadPaymentSettings().then((s) => {
      if (!active) return;
      setSettings(s);
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  // A signed-out browser must never retain a locally cached subscription for Reveal.
  useEffect(() => {
    if (!authLoading && !user) {
      clearPass();
      setPass(null);
    }
  }, [authLoading, user]);

  // Restore a subscription from the signed-in account on every browser and account change.
  useEffect(() => {
    if (authLoading || !user || navigator.onLine === false) return; // without internet the pass on this phone counts until it ends
    let active = true;
    const accountKey = `${user.id}:${user.email || ""}`;
    linkedAccountCache = null;
    loadLinkedAccount(accountKey, true).then((info) => {
      if (!active) return;
      if (!info.found || info.expired || !info.code || !info.expires_at) {
        clearPass();
        setPass(null);
        return;
      }
      const linked: AccessPass = {
        code: info.code,
        plan: info.plan || "subscription",
        expires_at: info.expires_at,
        allow_download: info.allow_download !== false,
      };
      storePass(linked);
      setPass(linked);
    });
    return () => { active = false; };
  }, [authLoading, user]);

  const refresh = useCallback(() => {
    setPass(readStoredPass());
    loadPaymentSettings(true).then(setSettings);
  }, []);

  const isFree = (settings?.price ?? 0) <= 0;
  const revealIsFree = (settings?.revealPrice ?? DEFAULT_SETTINGS.revealPrice) <= 0;
  const hasPass = !!pass;
  const ownerAccess = isAdmin;
  const subsOn = useSubscriptionMode();

  return {
    loading,
    authenticated: !!user,
    settings: settings ?? DEFAULT_SETTINGS,
    pass,
    isFree,
    hasPass,
    isAdmin: ownerAccess,
    /** General paywall can still use admin access. */
    unlocked: isFree || hasPass || ownerAccess,
    /** Master subscription switch; independent of whether a particular reveal has a separate price. */
    subscriptionsEnabled: subsOn,
    /** Reveal stays free by default. Subscription gating applies only after an explicit admin-set Reveal price > 0. */
    canReveal: revealIsFree || hasPass,
    canDownload: !subsOn || ownerAccess || ((settings?.downloadEnabled ?? true) && !!pass?.allow_download),
    applyPass: (p: AccessPass) => setPass(p),
    signOutPass: () => { clearPass(); setPass(null); },
    refresh,
  };
}

export function freeItemCount(total: number, freeRatio: number): number {
  if (total <= 2) return total;
  return Math.max(1, Math.floor(total * freeRatio));
}

export type PaidFeature = "ompath_ai_questions" | "ai_note_generation" | "ai_flashcard_generation" | "ai_mcq_generation" | "ai_picture_questions" | "topic_page_generation" | "ai_page_fix";
export interface FeatureAllowance { allowed: boolean; reason: string; remaining?: number; limit?: number; unlimited?: boolean; period?: "day" | "week"; }

/** Atomically consumes a server-side free allowance; browser storage is never authoritative. */
export async function consumeFeature(feature: PaidFeature, units = 1): Promise<FeatureAllowance> {
  const rpc = (supabase as unknown as { rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }> }).rpc;
  const { data, error } = await rpc("consume_feature", { p_feature: feature, p_units: units });
  const allowance = data as FeatureAllowance | null;
  if (error || !allowance || typeof allowance.allowed !== "boolean") return { allowed: false, reason: "verification_unavailable", remaining: 0 };
  return allowance;
}
