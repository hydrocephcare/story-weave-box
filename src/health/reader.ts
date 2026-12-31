import { useSyncExternalStore } from "react";

/** Who is reading: anybody, or a health student. Kept on this device, the same for every health page. */
export type Reader = "plain" | "student";
const KEY = "ompath_reader", EVENT = "ompath:reader";
let chosen: Reader | null = null;
const read = (): Reader => { if (!chosen) { try { chosen = localStorage.getItem(KEY) === "student" ? "student" : "plain"; } catch { chosen = "plain"; } } return chosen; };
export function setReader(r: Reader) { chosen = r; try { localStorage.setItem(KEY, r); } catch { /* kept for this visit */ } window.dispatchEvent(new Event(EVENT)); }
const subscribe = (done: () => void) => { window.addEventListener(EVENT, done); return () => window.removeEventListener(EVENT, done); };
export const useReader = (): Reader => useSyncExternalStore(subscribe, read, () => "plain");
