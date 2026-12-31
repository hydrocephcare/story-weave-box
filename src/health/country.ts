import { useSyncExternalStore } from "react";
import { COUNTRIES, LISTENERS, countryAt, countryOf } from "@/health/countries.js";

/** The reader's country: guessed from the clock of the device, changed with one tap, and kept on this device only. */
const KEY = "ompath_country", EVENT = "ompath:country";
export type Country = { id: string; iso3: string; name: string; ambulance: string; police: string };
let chosen: string | null = null;
const guess = () => { try { return countryAt(Intl.DateTimeFormat().resolvedOptions().timeZone).id; } catch { return ""; } };
const read = () => { if (chosen !== null) return chosen; try { return localStorage.getItem(KEY) ?? guess(); } catch { return guess(); } };
export function setCountry(id: string) { chosen = id; try { localStorage.setItem(KEY, id); } catch { /* kept for this visit */ } window.dispatchEvent(new Event(EVENT)); }
const subscribe = (done: () => void) => { window.addEventListener(EVENT, done); return () => window.removeEventListener(EVENT, done); };
export function useCountry(): Country { return countryOf(useSyncExternalStore(subscribe, read, () => "")); }
export const listenerOf = (c: Country): readonly string[] | undefined => (LISTENERS as Record<string, string[]>)[c.id];
export { COUNTRIES };
