/**
 * The Android app (github.com/2023mkumbchb-source/ompathstudy-mobile) shows this website inside its own frame: Android draws the tabs, the start
 * screen and the offline page, and this file is the line between the two. The app is recognised by "OmpathApp/2.0.0" in the browser's name.
 */
type Port = { postMessage: (text: string) => void; onmessage?: ((event: { data: string }) => void) | null };
type Win = Window & { OmpathNative?: Port; ompathGo?: (path: string) => void };

/** The newest app on the download page. Raise it with each release: older apps then offer the update. */
export const LATEST_APP = "2.0.0";

const agent = typeof navigator === "undefined" ? "" : navigator.userAgent;
export const appVersion = /OmpathApp\/([\d.]+)/.exec(agent)?.[1] ?? "";
export const inApp = appVersion !== "";

const part = (v: string) => v.split(".").map(Number);
export function isOlder(mine: string, newest: string): boolean {
  const a = part(mine), b = part(newest);
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0);
  return false;
}
export const appOutdated = () => inApp && isOlder(appVersion, LATEST_APP);

export function tellApp(type: string, detail: Record<string, unknown> = {}): boolean {
  const port = (window as Win).OmpathNative;
  if (!port) return false;
  try { port.postMessage(JSON.stringify({ type, ...detail })); return true; } catch { return false; }
}

const listeners = new Map<string, Set<(detail: Record<string, unknown>) => void>>();
export function onApp(type: string, fn: (detail: Record<string, unknown>) => void): () => void {
  const set = listeners.get(type) ?? new Set();
  set.add(fn); listeners.set(type, set);
  return () => { set.delete(fn); };
}

const toBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});
export async function saveFile(name: string, href: string): Promise<void> {
  const blob = await (await fetch(href)).blob();
  tellApp("save", { name: name || "ompathstudy-file", mime: blob.type || "application/octet-stream", data: await toBase64(blob) });
}

/** A web page inside an app cannot save files, print or open the share sheet by itself: hand those three to Android. */
export function connectApp(): void {
  if (!inApp || typeof window === "undefined") return;
  const port = (window as Win).OmpathNative;
  if (port) port.onmessage = (event) => {
    try {
      const message = JSON.parse(event.data) as { type: string } & Record<string, unknown>;
      listeners.get(message.type)?.forEach((fn) => fn(message));
    } catch { /* not ours */ }
  };
  window.print = () => { tellApp("print", { title: document.title }); };
  // A handout is written into a new empty window and printed there. An app has one window: collect the page and let Android print it.
  const open = window.open.bind(window);
  window.open = ((url?: string | URL, target?: string, features?: string) => {
    if (url) return open(url, target, features);
    let html = "";
    return { document: { open() { html = ""; }, write(text: string) { html += text; }, close() { tellApp("print-html", { title: document.title, html }); } }, focus() {}, print() {}, close() {} } as unknown as Window;
  }) as typeof window.open;
  try {
    Object.defineProperty(navigator, "share", { configurable: true, value: async (data: ShareData) => { tellApp("share", { title: data.title ?? "", text: data.text ?? "", url: data.url ?? "" }); } });
  } catch { /* the page keeps its copy-link fallback */ }

  const local = (a: HTMLAnchorElement) => a.hasAttribute("download") && /^(blob|data):/.test(a.href);
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) { if (local(this)) void saveFile(this.download, this.href); else click.call(this); };
  const dispatch = EventTarget.prototype.dispatchEvent;
  HTMLAnchorElement.prototype.dispatchEvent = function (this: HTMLAnchorElement, event: Event) {
    if (event.type === "click" && !this.isConnected && local(this)) { void saveFile(this.download, this.href); return true; }
    return dispatch.call(this, event);
  };
  document.addEventListener("click", (event) => {
    const a = (event.target as Element | null)?.closest?.("a[download]") as HTMLAnchorElement | null;
    if (a && local(a)) { event.preventDefault(); void saveFile(a.download, a.href); }
  }, true);
}

/** Which of the app's five tabs a page belongs to. */
export function tabOf(path: string): "home" | "notes" | "practice" | "papers" | "me" | "" {
  if (path === "/") return "home";
  if (/^\/(blog|notes|topics?|library|books|pharmacology|course-outlines|year|new-notes|must-knows)(\/|$)/.test(path)) return "notes";
  if (/^\/(practice|mcqs|flashcards|exams|essays|clinical|daily|friend-zone|zone|games|contests|smart-practice|challenge)(\/|$)/.test(path)) return "practice";
  if (/^\/(papers|full-papers|contributed|contribute|my-uploads|exam-revision)(\/|$)/.test(path)) return "papers";
  if (/^\/(me|account|dashboard|performance|mistakes|saved|revise|revision-planner|my-week|login|learning)(\/|$)/.test(path)) return "me";
  return "";
}
/** An exam fills the screen: no tabs to tap by accident. */
export const fullScreen = (path: string) => /^\/exams\/[^/]+\/start/.test(path) || /^\/contests\/[^/]+\/round\//.test(path);
/** Pulling down reloads lists only. On a page of questions it could throw answers away. */
export const canPull = (path: string) => /^\/(|blog|mcqs|papers|news|practice|flashcards|my-uploads|stories)$/.test(path);
