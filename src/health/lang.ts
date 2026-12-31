import { useSyncExternalStore } from "react";

/** English or Kiswahili, chosen in the reading tools or on a health page, and kept on this device. */
export type Lang = "en" | "sw";
const KEY = "ompath_lang", EVENT = "ompath:lang";
let memory: Lang = "en";
const read = (): Lang => { try { return localStorage.getItem(KEY) === "sw" ? "sw" : "en"; } catch { return memory; } };
export function setLang(lang: Lang) {
  memory = lang;
  try { localStorage.setItem(KEY, lang); } catch { /* storage blocked: kept for this visit */ }
  window.dispatchEvent(new Event(EVENT));
}
const subscribe = (done: () => void) => { window.addEventListener(EVENT, done); window.addEventListener("storage", done); return () => { window.removeEventListener(EVENT, done); window.removeEventListener("storage", done); }; };
export const useLang = (): Lang => useSyncExternalStore(subscribe, read, () => "en" as Lang);
/** Picks the reader's language out of a [English, Kiswahili] pair. */
export function useSay() { const lang = useLang(); return (pair: readonly string[] | string[]) => pair[lang === "sw" ? 1 : 0]; }
/** The same page through Google Translate, for pages that have no Kiswahili text of their own. */
export const translated = (code: string, href = window.location.href) => `https://translate.google.com/translate?sl=auto&tl=${encodeURIComponent(code)}&u=${encodeURIComponent(href)}`;
