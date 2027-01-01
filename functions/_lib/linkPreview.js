// The name that a page gives itself, so that a pasted link fills in its own title. Only the head of the page is read and nothing of it is stored.
import { serviceOf } from "../../src/next/links.js";
const plain = (s) => String(s ?? "").replace(/&amp;/g, "&").replace(/&#0?39;|&#x27;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => { try { return String.fromCodePoint(Number(n)); } catch { return ""; } }).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const meta = (html, name) => { const tag = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*>`, "i"))?.[0]; return plain(tag?.match(/content=(["'])([\s\S]*?)\1/i)?.[2]); };
/** Names that a service shows to everyone who is not signed in. They say nothing about the group. */
const EMPTY = /^(?:whatsapp(?: group invite)?|telegram(?: – a new era of messaging)?|linkedin.*|log ?in.*|sign ?(?:in|up).*|facebook|instagram|x|youtube|discord|just a moment.*|attention required.*|access denied|forbidden|(?:404|403).*)$/i;
export function readHead(html) {
  const title = meta(html, "og:title") || plain(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]), text = meta(html, "og:description") || meta(html, "description");
  return { title: EMPTY.test(title) ? "" : title.slice(0, 120), text: /^(?:whatsapp group invite|log ?in|sign up)/i.test(text) ? "" : text.slice(0, 300) };
}
export async function previewOf(url, get = fetch) {
  const service = serviceOf(url), own = { service: service.id, name: service.name, title: "", text: "" }, host = new URL(url).hostname;
  if (/^[\d.]+$|^localhost$|\.(?:local|internal|localhost)$/i.test(host)) return own;
  try {
    const r = await get(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; OmpathPulse/1.0; +https://pulse.ompathstudy.com)", accept: "text/html" }, signal: AbortSignal.timeout(6000) });
    if (!r.ok || !/html/.test(r.headers.get("content-type") || "")) return own;
    const reader = r.body.getReader(), decoder = new TextDecoder(); let html = "";
    while (html.length < 300_000) { const { done, value } = await reader.read(); if (done) break; html += decoder.decode(value, { stream: true }); if (/<\/head>/i.test(html)) break; }
    reader.cancel().catch(() => undefined);
    return { ...own, ...readHead(html) };
  } catch { return own; }
}
