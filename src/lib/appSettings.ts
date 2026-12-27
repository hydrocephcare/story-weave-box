// Site settings, apart from the large content store so that every page can read them cheaply.
import { supabase } from "@/integrations/supabase/client";

const SETTINGS_CACHE_TTL_MS = 5 * 60_000;
const settingsCache = new Map<string, { value: string; expiresAt: number }>();
/** The last answer for each setting, for when the internet does not answer: prices and locks must not change because a phone is offline. */
const KEPT = "ompath_settings_kept";
const kept = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(KEPT) || "{}") ?? {}; } catch { return {}; } };
const keepSetting = (key: string, value: string) => { try { const all = kept(); if (all[key] !== value && value.length < 5000) localStorage.setItem(KEPT, JSON.stringify({ ...all, [key]: value })); } catch { /* storage blocked */ } };
const settingsInflight = new Map<string, Promise<string>>();

export async function getSetting(key: string): Promise<string> {
  const cached = settingsCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const pending = settingsInflight.get(key);
  if (pending) return pending;

  const request = (async () => {
    const read = () => supabase.from("app_settings").select("value").eq("key", key).maybeSingle();
    let result = await read();
    const status = Number((result.error as any)?.status || (result.error as any)?.code);
    if (result.error && [502, 503, 504].includes(status)) {
      await new Promise((resolve) => setTimeout(resolve, 450));
      result = await read();
    }
    if (result.error) {
      const stale = settingsCache.get(key);
      console.warn(`Setting "${key}" could not be refreshed (HTTP ${status || "network"}); ${stale ? "using the last known value" : "will retry on the next read"}.`);
      return stale?.value || kept()[key] || "";
    }
    const value = result.data?.value || "";
    settingsCache.set(key, { value, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS });
    keepSetting(key, value);
    return value;
  })();
  settingsInflight.set(key, request);
  try { return await request; }
  catch (error) { const last = kept()[key]; if (last !== undefined) return last; throw error; }
  finally { if (settingsInflight.get(key) === request) settingsInflight.delete(key); }
}

export async function saveSetting(key: string, value: string): Promise<void> {
  const normalized = value.trim();
  settingsCache.delete(key);
  settingsInflight.delete(key);
  const { data: existing, error: existingError } = await supabase
    .from("app_settings")
    .select("id")
    .eq("key", key)
    .maybeSingle();
  if (existingError) throw existingError;
  if (existing) {
    const { error } = await supabase.from("app_settings").update({ value: normalized }).eq("key", key);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("app_settings").insert({ key, value: normalized });
    if (error) throw error;
  }
}
