// One sign-in for every OmpathStudy address. People sign in on the main site; a signed note in a cookie of the whole domain then tells the health, courses and
// pulse sites who is reading. The note is signed with a key made from a secret that only the server has, opens nothing else, and ends after two weeks.
const DAYS = 14, NOTE = "ompath_pass", NAME = "ompath_member";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const text = new TextEncoder();
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const keys = new Map();
async function keyOf(env) {
  const secret = env?.DATABASE_URL || globalThis.process?.env?.DATABASE_URL || globalThis.process?.env?.NEON_DATABASE_URL;
  if (!secret) throw new Error("No secret to sign with.");
  if (!keys.has(secret)) keys.set(secret, crypto.subtle.digest("SHA-256", text.encode(`ompath-pass-v1|${secret}`)).then((raw) => crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"])));
  return keys.get(secret);
}
const cookieOf = (request, name) => (request.headers.get("cookie") || "").split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) ?? "";
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

export async function makePass(env, id, now = Date.now()) {
  if (!UUID.test(id)) throw new Error("Not an account.");
  const body = `${id}.${Math.floor(now / 1000) + DAYS * 86400}`;
  return `${body}.${b64(await crypto.subtle.sign("HMAC", await keyOf(env), text.encode(body)))}`;
}
/** The account of the reader, or "" when nobody is signed in. */
export async function whoIs(request, env, now = Date.now()) {
  const [id, until, mark] = cookieOf(request, NOTE).split(".");
  if (!mark || !UUID.test(id) || !(Number(until) * 1000 > now)) return "";
  try { return same(b64(await crypto.subtle.sign("HMAC", await keyOf(env), text.encode(`${id}.${until}`))), mark) ? id : ""; } catch { return ""; }
}
const onOurs = (request) => /(^|\.)ompathstudy\.com$/i.test(new URL(request.url).hostname) || Boolean(request.headers.get("x-ompath-site"));
/** The two cookies: the signed note, which scripts cannot read, and the first name, so that a page can say who is signed in. An empty note clears both. */
export function passCookies(request, pass, name = "") {
  const where = `Path=/; SameSite=Lax; Max-Age=${pass ? DAYS * 86400 : 0}${onOurs(request) ? "; Domain=ompathstudy.com; Secure" : ""}`;
  return [`${NOTE}=${pass}; HttpOnly; ${where}`, `${NAME}=${pass ? encodeURIComponent(name.slice(0, 40) || "You") : ""}; ${where}`];
}
/** A change may only be asked for by our own pages. */
export function fromUs(request) {
  const from = request.headers.get("origin");
  if (!from) return false;
  try { const h = new URL(from).hostname; return /(^|\.)ompathstudy\.com$/i.test(h) || /(^|\.)ompathstudy-main\.pages\.dev$/i.test(h) || h === "localhost"; } catch { return false; }
}
