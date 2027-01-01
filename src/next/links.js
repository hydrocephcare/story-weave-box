// What a pasted link is: which service it belongs to, and whether its words are about health. No network here.
const SERVICES = [
  ["whatsapp", "WhatsApp", /^(?:chat\.whatsapp\.com|(?:www\.)?whatsapp\.com|wa\.me)$/, "Join on WhatsApp"],
  ["telegram", "Telegram", /^(?:t\.me|telegram\.me)$/, "Join on Telegram"],
  ["linkedin", "LinkedIn", /(?:^|\.)linkedin\.com$|^lnkd\.in$/, "Follow on LinkedIn"],
  ["facebook", "Facebook", /(?:^|\.)facebook\.com$|^fb\.(?:me|com|watch)$/, "Open on Facebook"],
  ["instagram", "Instagram", /(?:^|\.)instagram\.com$/, "Follow on Instagram"],
  ["x", "X", /^(?:www\.|mobile\.)?(?:x|twitter)\.com$/, "Follow on X"],
  ["youtube", "YouTube", /(?:^|\.)youtube\.com$|^youtu\.be$/, "Watch on YouTube"],
  ["tiktok", "TikTok", /(?:^|\.)tiktok\.com$/, "Follow on TikTok"],
  ["discord", "Discord", /^(?:discord\.gg|(?:www\.)?discord\.com)$/, "Join on Discord"],
  ["linktree", "Linktree", /^linktr\.ee$/, "See all their links"],
  ["meet", "Google Meet", /^meet\.google\.com$/, "Join the meeting"],
  ["zoom", "Zoom", /(?:^|\.)zoom\.us$/, "Join on Zoom"],
  ["form", "Google Form", /^(?:docs\.google\.com|forms\.gle)$/, "Open the form"],
];
/** The address without the marks that say where it was copied from. */
export function cleanLink(raw) {
  let t = String(raw ?? "").trim(); if (!t) return "";
  if (!/^[a-z]+:/i.test(t) && /^[\w-]+(?:\.[\w-]+)+(?:\/|$)/.test(t)) t = `https://${t}`;
  let u; try { u = new URL(t); } catch { return ""; }
  if (!/^https?:$/.test(u.protocol) || !/\.[a-z]{2,}$/i.test(u.hostname) || u.username) return "";
  for (const k of [...u.searchParams.keys()]) if (/^(?:utm_|fbclid|gclid|igsh|igshid|mibextid|si$|ref$|trk|mode$)/i.test(k)) u.searchParams.delete(k);
  u.protocol = "https:"; u.hash = "";
  return u.href;
}
/** { id, name, verb } of the service a link belongs to. Anything else is a website with its own name. */
export function serviceOf(url) {
  let host; try { host = new URL(url).hostname.toLowerCase(); } catch { return null; }
  const s = SERVICES.find(([, , re]) => re.test(host));
  return s ? { id: s[0], name: s[1], verb: s[3] } : { id: "site", name: host.replace(/^www\./, ""), verb: "Visit their website" };
}
/** A link that people join or follow, as against one to an event or a form. */
export const isGroupLink = (url) => { const s = serviceOf(url); if (!s) return false; const p = new URL(url).pathname; return ["telegram", "discord", "linktree"].includes(s.id) || (s.id === "whatsapp" && !/^\/?$/.test(p)) || (s.id === "linkedin" && /^\/(?:company|groups|school)\//.test(p)) || (s.id === "facebook" && /^\/groups\//.test(p)); };
const HEALTH = /\b(medic(?:s|al|ine)|health|nurs(?:e|es|ing)|pharma\w*|clinic\w*|dent(?:al|ist\w*)|doctors?|surg\w+|hospital|physio\w*|radio(?:graph|log)\w*|laborator\w*|nutrition\w*|dietetic\w*|midwi\w+|anatomy|physiology|patholog\w*|paediatric\w*|pediatric\w*|epidemiolog\w*|biomedical|mbchb|mbbs|kmtc|msake|ifmsa|famsa|amsun|mkumsa|kmpdu|nclex|usmle|plab|first aid|blood donor\w*|mental|cancer|hiv|malaria|public health)\b/i;
export const soundsMedical = (...words) => HEALTH.test(words.join(" "));
