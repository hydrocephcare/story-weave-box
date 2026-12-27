import { neon } from "@neondatabase/serverless";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { randomBytes } from "node:crypto";

const jwks = createRemoteJWKSet(new URL(process.env.NEON_AUTH_JWKS_URL || "https://ep-dry-haze-benks3ew.neonauth.c-9.us-east-2.aws.neon.tech/neondb/auth/.well-known/jwks.json"));
const out = (res, status, body) => res.status(status).json(body);
const db = () => {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing");
  return neon(process.env.DATABASE_URL);
};
const canon = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const newCode = () => "OM-" + randomBytes(8).toString("hex").toUpperCase().slice(0, 8);

function normalizePhone(value) {
  const raw = String(value || "").trim();
  const digits = raw.replace(/\D/g, "");
  if (/^(?:07|01)\d{8}$/.test(digits)) return "+254" + digits.slice(1);
  if (/^[17]\d{8}$/.test(digits)) return "+254" + digits;
  if (/^254[17]\d{8}$/.test(digits)) return "+" + digits;
  if (raw.startsWith("+") && digits.length >= 8 && digits.length <= 15) return "+" + digits;
  return "";
}
function countryFromPhone(phone) {
  if (!phone || !/^\+\d{8,15}$/.test(phone)) return null;
  return phone.startsWith("+254") && phone.length === 13 ? "KE" : "OTHER";
}
function addPlanDuration(value) {
  const plan = value && typeof value === "object" ? value : {};
  const n = Number(plan.durationValue ?? plan.days ?? 30);
  const amount = Number.isFinite(n) && n > 0 ? n : 30;
  const unit = String(plan.durationUnit || "days").toLowerCase();
  const date = new Date();
  if (unit === "minutes") date.setTime(date.getTime() + amount * 60_000);
  else if (unit === "hours") date.setTime(date.getTime() + amount * 3_600_000);
  else if (unit === "weeks") date.setDate(date.getDate() + amount * 7);
  else if (unit === "months") date.setMonth(date.getMonth() + amount);
  else if (unit === "years") date.setFullYear(date.getFullYear() + amount);
  else date.setTime(date.getTime() + amount * 86_400_000);
  return date.toISOString();
}
async function userFromRequest(req) {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  try {
    const result = await jwtVerify(token, jwks);
    const payload = result.payload;
    const id = String(payload.sub || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const sql = db();
    const account = await sql.query('SELECT email,name,"emailVerified" FROM neon_auth."user" WHERE id=$1 LIMIT 1', [id]);
    const email = String(payload.email || payload.user?.email || account[0]?.email || "").trim().toLowerCase();
    if (!email || !account[0] || account[0].emailVerified !== true) return null;
    await sql.query("SELECT public.ensure_neon_user($1,$2)", [id, email]);
    return { id, email, name: String(payload.name || payload.user?.name || account[0]?.name || "").slice(0, 120) };
  } catch { return null; }
}
async function isAdmin(sql, userId) {
  const rows = await sql.query("SELECT 1 FROM public.user_roles WHERE user_id=$1 AND role::text='admin' LIMIT 1", [userId]);
  return !!rows[0];
}
async function verifyWithPaystack(reference, secret) {
  const response = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), {
    headers: { Authorization: "Bearer " + secret, Accept: "application/json" }
  });
  const body = await response.json().catch(() => ({}));
  return response.ok && body.status === true ? body.data : null;
}
const markFailed = (sql, reference, reason) => sql.query("UPDATE public.payments SET payment_status='failed',failure_reason=$2,updated_at=now() WHERE transaction_id=$1 AND payment_status='pending'", [reference, String(reason || "").slice(0, 240)]);
async function askPaystack(path, secret, payload) {
  const response = await fetch("https://api.paystack.co/" + path, {
    method: payload ? "POST" : "GET",
    headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json", Accept: "application/json" },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const result = await response.json().catch(() => ({}));
  return { ok: response.ok && result.status === true, data: result.data, message: String(result.message || `Paystack answered ${response.status}`).slice(0, 240) };
}
async function initiate(req, res) {
  const user = await userFromRequest(req);
  if (!user) return out(res, 401, { success: false, error: "Sign in again before paying." });
  const secret = process.env.PAYSTACK_SECRET_KEY || "";
  if (!secret) return out(res, 503, { success: false, error: "Paystack server key is not configured." });
  const b = req.body || {};
  const method = String(b.method || "card").toLowerCase();
  const phone = normalizePhone(b.phone);
  const detectedCountry = countryFromPhone(phone);
  const planId = String(b.package_type || "annual").slice(0, 80);
  if (!["card", "mpesa", "airtel", "paystack"].includes(method)) return out(res, 400, { success: false, error: "Choose a supported payment method." });
  if (!phone || !detectedCountry) return out(res, 400, { success: false, error: "Enter a valid mobile number with its international country code. Kenyan numbers may also use 07… or 01… format." });
  if (detectedCountry !== "KE" && method !== "card" && method !== "paystack") return out(res, 400, { success: false, error: "M-Pesa and Airtel Money are available here only for Kenyan numbers. Please use card checkout." });

  const sql = db();
  const setting = await sql.query("SELECT value FROM public.app_settings WHERE key = 'access_plans' LIMIT 1");
  let plans = [];
  try { plans = JSON.parse(String(setting[0]?.value || "[]")); } catch {}
  const plan = plans.find((p) => p && p.id === planId);
  if (!plan) return out(res, 400, { success: false, error: "That subscription plan is no longer available. Refresh and try again." });

  // Pricing follows the customer's mobile country code, not the payment channel.
  // Every Kenyan buyer pays the KES price even with Visa/Mastercard.
  const currency = detectedCountry === "KE" ? "KES" : "USD";
  const amount = detectedCountry === "KE" ? Number(plan.price) : Number(plan.internationalPrice ?? 21);
  const minimum = currency === "KES" ? 3 : 2;
  const validAmount = Number.isFinite(amount) && amount >= minimum && amount <= 1_000_000 &&
    (currency === "KES" ? Number.isInteger(amount) : Math.round(amount * 100) / 100 === amount);
  if (!validAmount) return out(res, 400, { success: false, error: currency === "KES" ? "The Kenyan price must be at least KES 3 and a whole shilling amount." : "The international USD price must be at least $2.00. Paystack does not support a $0.10 transaction minimum." });

  const enabled = await sql.query("SELECT value FROM public.app_settings WHERE key = 'paystack_enabled' LIMIT 1");
  if (String(enabled[0]?.value || "").toLowerCase() !== "true") return out(res, 503, { success: false, error: "Online payments are temporarily unavailable." });
  let reference = "OMP-" + randomBytes(16).toString("hex").toUpperCase();
  let callback = "https://www.ompathstudy.com/";
  try {
    const u = new URL(String(b.return_url || ""));
    if (u.protocol === "https:" && ["www.ompathstudy.com", "ompathstudy.com"].includes(u.hostname)) callback = u.toString();
  } catch {}
  const callbackUrl = new URL(callback);
  callbackUrl.searchParams.set("paystack_ref", reference);
  callbackUrl.searchParams.set("paystack_plan", planId);
  const cancelUrl = new URL(callbackUrl.toString());
  cancelUrl.searchParams.set("paystack_cancel", "1");
  await sql.query(
    "INSERT INTO public.payments (phone_number,amount,currency,pricing_country,payment_status,transaction_id,provider_txn_id,package_type,buyer_email,buyer_name,user_id) VALUES ($1,$2,$3,$4,'pending',$5,$6,$7,$8,$9,$10)",
    [phone, amount, currency, detectedCountry, reference, "paystack:" + reference, planId, user.email, user.name || null, user.id]
  );
  const payload = {
    email: user.email,
    amount: String(Math.round(amount * 100)),
    currency,
    reference,
    metadata: { user_id: user.id, package_type: planId, source: "ompathstudy", pricing_country: detectedCountry, cancel_action: cancelUrl.toString() },
    ...(method === "card" || method === "paystack"
      ? { ...(method === "card" ? { channels: ["card"] } : {}), callback_url: callbackUrl.toString() }
      : { mobile_money: { phone, provider: method === "mpesa" ? "mpesa" : "atl" } })
  };
  const hosted = method === "card" || method === "paystack";
  let result = await askPaystack(hosted ? "transaction/initialize" : "charge", secret, payload);
  let onPage = hosted;
  if (!result.ok && !hosted) {
    // The direct phone prompt was refused. The same payment can still be made on Paystack's own page, so open that instead of giving up.
    // The refused reference may be used up, so the row moves to a fresh one.
    console.error("Paystack phone prompt refused:", result.message);
    const next = "OMP-" + randomBytes(16).toString("hex").toUpperCase();
    await sql.query("UPDATE public.payments SET transaction_id=$2,provider_txn_id=$3,failure_reason=$4,updated_at=now() WHERE transaction_id=$1", [reference, next, "paystack:" + next, ("Phone prompt refused: " + result.message).slice(0, 240)]);
    reference = next;
    callbackUrl.searchParams.set("paystack_ref", next);
    const { mobile_money: _phonePrompt, ...rest } = payload;
    result = await askPaystack("transaction/initialize", secret, { ...rest, reference: next, callback_url: callbackUrl.toString(), metadata: { ...payload.metadata, cancel_action: callbackUrl.toString() + "&paystack_cancel=1" } });
    onPage = true;
  }
  if (!result.ok) {
    console.error("Paystack refused to start a payment:", result.message);
    await markFailed(sql, reference, result.message);
    return out(res, 502, { success: false, error: result.message });
  }
  if (onPage) {
    const url = String(result.data?.authorization_url || "");
    if (!/^https:\/\/checkout\.paystack\.com\//i.test(url)) {
      await markFailed(sql, reference, "No checkout address returned");
      return out(res, 502, { success: false, error: "Paystack did not return a valid secure checkout URL." });
    }
    return out(res, 200, { success: true, method, currency, amount, pricing_country: detectedCountry, transaction_id: reference, checkout_url: url });
  }
  return out(res, 200, { success: true, method, currency, amount, pricing_country: detectedCountry, transaction_id: reference, provider_status: String(result.data?.status || "pending").toLowerCase(), provider_message: String(result.data?.display_text || result.message || "Approve the payment prompt on your phone.").slice(0, 240) });
}
async function checkPayment(req, res) {
  const user = await userFromRequest(req);
  if (!user) return out(res, 401, { success: false, error: "Sign in to check this payment." });
  const reference = String(req.body?.transaction_id || req.query?.transaction_id || "").trim();
  if (!reference) return out(res, 400, { success: false, error: "Transaction ID required." });
  const sql = db();
  const rows = await sql.query("SELECT id,amount,currency,payment_status,transaction_id,provider_txn_id,mpesa_code FROM public.payments WHERE transaction_id=$1 AND user_id=$2 LIMIT 1", [reference, user.id]);
  const payment = rows[0];
  if (!payment || !String(payment.provider_txn_id || "").startsWith("paystack:")) return out(res, 404, { success: false, error: "Payment not found.", status: "not_found" });
  if (payment.payment_status === "completed") return out(res, 200, { success: true, status: "completed", mpesa_code: payment.mpesa_code || null });
  const secret = process.env.PAYSTACK_SECRET_KEY || "";
  if (!secret) return out(res, 503, { success: false, error: "Paystack verification is not configured." });
  const txn = await verifyWithPaystack(reference, secret);
  if (!txn || String(txn.reference || "") !== reference) return out(res, 200, { success: true, status: payment.payment_status });
  if (Number(txn.amount) !== Math.round(Number(payment.amount) * 100) || String(txn.currency || "").toUpperCase() !== String(payment.currency || "KES").toUpperCase()) {
    return out(res, 409, { success: false, error: "The verified payment amount or currency does not match the recorded checkout." });
  }
  const status = String(txn.status || "").toLowerCase();
  if (status === "success" || status === "failed") {
    const updated = await sql.query(
      "UPDATE public.payments SET payment_status=$1,mpesa_code=COALESCE($2,mpesa_code),failure_reason=$4,updated_at=now() WHERE id=$3 AND payment_status<>'completed' RETURNING payment_status,mpesa_code",
      [status === "success" ? "completed" : "failed", status === "success" ? txn.receipt_number || null : null, payment.id, status === "success" ? null : String(txn.gateway_response || "Payment failed").slice(0, 240)]
    );
    return out(res, 200, { success: true, status: updated[0]?.payment_status || (status === "success" ? "completed" : "failed"), mpesa_code: updated[0]?.mpesa_code || null });
  }
  return out(res, 200, { success: true, status: "pending" });
}
async function findGrant(sql, code) {
  const key = canon(code);
  if (!key) return null;
  const rows = await sql.query("SELECT * FROM public.access_grants WHERE regexp_replace(upper(code),'[^A-Z0-9]','','g')=$1 LIMIT 1", [key]);
  return rows[0] || null;
}
async function issueGrant(sql, payment, user) {
  const find = async () => (await sql.query("SELECT * FROM public.access_grants WHERE payment_id=$1 LIMIT 1", [payment.id]))[0] || null;
  const existing = await find();
  if (existing) return existing;
  const setting = await sql.query("SELECT value FROM public.app_settings WHERE key='access_plans' LIMIT 1");
  let plans = [];
  try { plans = JSON.parse(String(setting[0]?.value || "[]")); } catch {}
  // Only the plan that was paid for counts, never one named by the browser.
  const plan = plans.find((p) => p && p.id === String(payment.package_type || "annual"));
  if (!plan) return null;
  const inserted = await sql.query(
    "INSERT INTO public.access_grants(code,plan,scope,expires_at,payment_id,phone_number,amount,allow_download,redeem_count,email,user_id,currency) VALUES($1,$2,'all',$3,$4,$5,$6,$7,0,$8,$9,$10) ON CONFLICT (payment_id) WHERE payment_id IS NOT NULL DO NOTHING RETURNING *",
    [newCode(), plan.id, addPlanDuration(plan), payment.id, payment.phone_number, Number(payment.amount || 0), plan.download !== false, user.email, user.id, String(payment.currency || "KES").toUpperCase()]
  );
  return inserted[0] || await find();
}
/** Someone paid but closed the page before it was confirmed: ask Paystack again when they come back, and give them their pass. */
async function recoverPaid(sql, user) {
  const secret = process.env.PAYSTACK_SECRET_KEY || "";
  if (!secret) return null;
  const rows = await sql.query("SELECT * FROM public.payments WHERE user_id=$1 AND provider_txn_id LIKE 'paystack:%' AND created_at>now()-interval '3 days' AND (payment_status='pending' OR (payment_status='completed' AND NOT EXISTS (SELECT 1 FROM public.access_grants g WHERE g.payment_id=payments.id))) ORDER BY created_at DESC LIMIT 3", [user.id]);
  for (const payment of rows) {
    try {
      if (payment.payment_status !== "completed") {
        const txn = await verifyWithPaystack(payment.transaction_id, secret);
        if (!txn || String(txn.reference || "") !== payment.transaction_id || String(txn.status || "").toLowerCase() !== "success") continue;
        if (Number(txn.amount) !== Math.round(Number(payment.amount) * 100) || String(txn.currency || "").toUpperCase() !== String(payment.currency || "KES").toUpperCase()) continue;
        await sql.query("UPDATE public.payments SET payment_status='completed',failure_reason=NULL,updated_at=now() WHERE id=$1", [payment.id]);
      }
      const grant = await issueGrant(sql, payment, user);
      if (grant) return grant;
    } catch (error) { console.error("Payment recovery failed:", error); }
  }
  return null;
}
/** Asks Paystack for a checkout page the way a student would. Nobody is charged: the page is never opened. */
async function health(req, res) {
  const want = process.env.OLI_CRON_SECRET || "";
  const got = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!want || got !== want) return out(res, 401, { error: "Unauthorized." });
  const secret = process.env.PAYSTACK_SECRET_KEY || "";
  const sql = db();
  const rows = await sql.query("SELECT key,value FROM public.app_settings WHERE key IN ('paystack_enabled','subscriptions_enabled','access_plans')");
  const setting = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  let plan = null;
  try { plan = JSON.parse(String(setting.access_plans || "[]"))[0]; } catch {}
  const ask = async (channels, currency, amount) => {
    const r = await askPaystack("transaction/initialize", secret, { email: "payment-check@ompathstudy.com", amount: String(Math.round(amount * 100)), currency, metadata: { source: "ompathstudy-check" }, ...(channels ? { channels } : {}) });
    return { ok: r.ok && /^https:\/\/checkout\.paystack\.com\//i.test(String(r.data?.authorization_url || "")), message: r.message };
  };
  const price = Number(plan?.price) || 0, usd = Number(plan?.internationalPrice) || 21;
  const checks = secret ? {
    any: await ask(null, "KES", price),
    phone: await ask(["mobile_money"], "KES", price),
    card: await ask(["card"], "KES", price),
    international: await ask(["card"], "USD", usd),
  } : {};
  const switchedOn = String(setting.paystack_enabled || "") === "true", subscriptions = String(setting.subscriptions_enabled || "") === "true";
  const ready = !!checks.any?.ok;
  return out(res, 200, { ready, switched_on: switchedOn, subscriptions, live_key: secret.startsWith("sk_live_"), ok: ready && (!subscriptions || switchedOn), checks });
}
async function accessCode(req, res) {
  const sql = db();
  const user = await userFromRequest(req);
  const body = req.body || {};
  const action = String(body.action || "verify");
  if (action === "list") {
    if (!user || !(await isAdmin(sql, user.id))) return out(res, 403, { error: "Admin access required." });
    const rows = await sql.query("SELECT code,plan,amount,currency,expires_at,redeem_count,created_at FROM public.access_grants ORDER BY created_at DESC LIMIT 25");
    return out(res, 200, { passes: rows.map((g) => ({ code: String(g.code).slice(0,3) + "•••" + String(g.code).slice(-3), plan: g.plan, amount: g.amount, currency: g.currency || "KES", expires_at: g.expires_at, redeem_count: g.redeem_count })) });
  }
  if (action === "verify") {
    const code = String(body.code || "").trim();
    if (!code) return out(res, 400, { valid: false, error: "Code required." });
    const grant = await findGrant(sql, code);
    if (!grant) return out(res, 200, { valid: false, error: "That code was not found." });
    if (new Date(grant.expires_at).getTime() <= Date.now()) return out(res, 200, { valid: false, expired: true, error: "That pass has expired." });
    if ((grant.user_id && grant.user_id !== user?.id) || (grant.email && grant.email.toLowerCase() !== user?.email)) return out(res, 200, { valid: false, error: "That pass belongs to another email account." });
    await sql.query("UPDATE public.access_grants SET redeem_count=redeem_count+1,last_redeemed_at=now(),email=COALESCE(email,$2),user_id=COALESCE(user_id,$3) WHERE id=$1", [grant.id, user?.email || null, user?.id || null]);
    return out(res, 200, { valid: true, code: grant.code, plan: grant.plan, expires_at: grant.expires_at, allow_download: grant.allow_download !== false });
  }
  if (action === "account") {
    let grant = null;
    if (user) {
      const rows = await sql.query("SELECT * FROM public.access_grants WHERE user_id=$1 ORDER BY expires_at DESC LIMIT 1", [user.id]);
      grant = rows[0] || null;
    }
    if (!grant && user?.email) {
      const rows = await sql.query("SELECT * FROM public.access_grants WHERE lower(email)=lower($1) ORDER BY expires_at DESC LIMIT 1", [user.email]);
      grant = rows[0] || null;
    }
    if (user && (!grant || new Date(grant.expires_at).getTime() <= Date.now())) grant = (await recoverPaid(sql, user)) || grant;
    if (!grant && body.code) {
      const candidate = await findGrant(sql, body.code);
      if (candidate && (!candidate.user_id || candidate.user_id === user?.id) && (!candidate.email || candidate.email.toLowerCase() === user?.email)) grant = candidate;
    }
    if (!grant) return out(res, 200, { found: false });
    return out(res, 200, { found: true, code: grant.code, plan: grant.plan, amount: grant.amount, currency: grant.currency || "KES", expires_at: grant.expires_at, expired: new Date(grant.expires_at).getTime() <= Date.now(), allow_download: grant.allow_download !== false });
  }
  if (action === "rename") {
    if (!user) return out(res, 401, { success: false, error: "Sign in to manage your pass." });
    const grant = await findGrant(sql, body.code);
    const next = String(body.new_code || "").trim().toUpperCase().replace(/\s+/g,"-").replace(/[^A-Z0-9-]/g,"");
    if (!grant) return out(res, 200, { success: false, error: "That pass was not found." });
    if (new Date(grant.expires_at).getTime() <= Date.now()) return out(res, 200, { success: false, error: "That pass has expired." });
    if (grant.user_id && grant.user_id !== user.id) return out(res, 403, { success: false, error: "That pass belongs to another account." });
    if (next.length < 6 || next.length > 24) return out(res, 200, { success: false, error: "Choose a code between 6 and 24 characters." });
    const clash = await findGrant(sql, next);
    if (clash && clash.id !== grant.id) return out(res, 200, { success: false, error: "That code is already taken." });
    const updated = await sql.query("UPDATE public.access_grants SET code=$1 WHERE id=$2 RETURNING code,plan,expires_at,allow_download", [next, grant.id]);
    return out(res, 200, { success: true, code: updated[0].code, plan: updated[0].plan, expires_at: updated[0].expires_at, allow_download: updated[0].allow_download !== false });
  }
  if (action === "issue") {
    if (!user) return out(res, 401, { success: false, error: "Sign in before activating a subscription." });
    const transactionId = String(body.transaction_id || "").trim();
    if (!transactionId) return out(res, 400, { success: false, error: "transaction_id required." });
    const payments = await sql.query("SELECT * FROM public.payments WHERE transaction_id=$1 AND user_id=$2 LIMIT 1", [transactionId, user.id]);
    const payment = payments[0];
    if (!payment) return out(res, 404, { success: false, error: "Payment not found." });
    if (payment.payment_status !== "completed") return out(res, 200, { success: false, error: "Payment not completed.", status: payment.payment_status });
    const g = await issueGrant(sql, payment, user);
    if (!g) return out(res, 500, { success: false, error: "Could not issue a subscription pass. Contact support." });
    return out(res, 200, { success: true, code: g.code, plan: g.plan, expires_at: g.expires_at, allow_download: g.allow_download !== false });
  }
  return out(res, 400, { error: "Unknown access-code action." });
}

export default async function handler(req, res, name = "") {
  const action = String(name || req.query?.name || "").trim();
  if (req.method === "OPTIONS") return out(res, 204, {});
  if (req.method !== "POST") return out(res, 405, { error: "Method not allowed." });
  try {
    if (action === "initiate-paystack") return await initiate(req, res);
    if (action === "payment-health") return await health(req, res);
    if (action === "check-payment") return await checkPayment(req, res);
    if (action === "access-code") return await accessCode(req, res);
    return out(res, 404, { error: "Unknown payment action." });
  } catch (error) {
    console.error("OmpathStudy payment API error:", error);
    return out(res, 500, { success: false, error: "A payment service error occurred. Please try again." });
  }
}
