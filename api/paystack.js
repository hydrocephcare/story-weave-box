import { neon } from "@neondatabase/serverless";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { randomBytes } from "node:crypto";

const jwks = createRemoteJWKSet(new URL(process.env.NEON_AUTH_JWKS_URL || "https://ep-dry-haze-benks3ew.neonauth.c-9.us-east-2.aws.neon.tech/neondb/auth/.well-known/jwks.json"));
const out = (res, status, body) => res.status(status).json(body);
const db = () => {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing");
  return neon(process.env.DATABASE_URL);
};
const codeKey = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const newCode = () => "OM-" + randomBytes(8).toString("hex").toUpperCase().slice(0, 8);
const phoneNumber = (v) => {
  const d = String(v || "").replace(/\D/g, "");
  return d.length >= 9 && d.length <= 15 ? "+" + d : "";
};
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
    await sql.query("SELECT public.ensure_neon_user($1,$2)", [id,email]);
    return { id, neonId: id, email, name: String(payload.name || payload.user?.name || account[0]?.name || "").slice(0, 120) };
  } catch { return null; }
}
async function verifyWithPaystack(reference, secret) {
  const response = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), {
    headers: { Authorization: "Bearer " + secret, Accept: "application/json" }
  });
  const body = await response.json().catch(() => ({}));
  return response.ok && body.status === true ? body.data : null;
}
async function initiate(req, res) {
  const user = await userFromRequest(req);
  if (!user) return out(res, 401, { success: false, error: "Sign in again before paying." });
  const secret = process.env.PAYSTACK_SECRET_KEY || "";
  if (!secret) return out(res, 503, { success: false, error: "Paystack server key is not configured." });
  const b = req.body || {};
  const method = String(b.method || "card").toLowerCase();
  const country = String(b.pricing_country || b.country_code || "KE").toUpperCase();
  const countryCode = String(b.country_code || "KE").toUpperCase();
  const phone = phoneNumber(b.phone);
  const card = method === "card";
  const planId = String(b.package_type || "annual").slice(0, 80);
  if (!["card", "mpesa", "airtel"].includes(method)) return out(res, 400, { success: false, error: "Choose Card, M-Pesa or Airtel Money." });
  if (!card && !phone) return out(res, 400, { success: false, error: "Enter a valid mobile number with country code." });
  if ((country !== "KE" || countryCode !== "KE") && !card) return out(res, 400, { success: false, error: "International visitors must use card checkout." });
  const sql = db();
  const setting = await sql.query("SELECT value FROM public.app_settings WHERE key = 'access_plans' LIMIT 1");
  let plans = [];
  try { plans = JSON.parse(String(setting[0]?.value || "[]")); } catch {}
  const plan = plans.find((p) => p && p.id === planId);
  if (!plan) return out(res, 400, { success: false, error: "That subscription plan is no longer available. Refresh and try again." });
  // Card is always charged in USD, including when the buyer is in Kenya.
  // M-Pesa and Airtel Money are Kenyan mobile-money methods and use the KES plan price.
  const currency = card ? "USD" : "KES";
  const amount = card ? Number(plan.internationalPrice ?? 21) : Number(plan.price);
  const validAmount = Number.isFinite(amount) && amount >= (card ? 2 : 3) && amount <= 1000000 &&
    (card ? Math.round(amount * 100) / 100 === amount : Number.isInteger(amount));
  if (!validAmount) return out(res, 400, { success: false, error: "The configured subscription price is invalid." });
  const enabled = await sql.query("SELECT value FROM public.app_settings WHERE key = 'paystack_enabled' LIMIT 1");
  if (String(enabled[0]?.value || "").toLowerCase() !== "true") return out(res, 503, { success: false, error: "Online payments are temporarily unavailable." });
  const reference = "OMP-" + randomBytes(16).toString("hex").toUpperCase();
  let callback = "https://www.ompathstudy.com/";
  try {
    const u = new URL(String(b.return_url || ""));
    if (u.protocol === "https:" && ["www.ompathstudy.com", "ompathstudy.com"].includes(u.hostname)) callback = u.toString();
  } catch {}
  const callbackUrl = new URL(callback);
  callbackUrl.searchParams.set("paystack_ref", reference);
  callbackUrl.searchParams.set("paystack_plan", planId);
  await sql.query("INSERT INTO public.payments (phone_number,amount,currency,pricing_country,payment_status,transaction_id,provider_txn_id,package_type,buyer_email,buyer_name,user_id) VALUES ($1,$2,$3,$4,'pending',$5,$6,$7,$8,$9,$10)",
    [phone || "CARD", amount, currency, country, reference, "paystack:" + reference, planId, user.email, user.name || null, user.id]);
  const payload = {
    email: user.email, amount: String(Math.round(amount * 100)), currency, reference,
    metadata: { user_id: user.id, package_type: planId, source: "ompathstudy" },
    ...(card ? { channels: ["card"], callback_url: callbackUrl.toString() } : { mobile_money: { phone, provider: method === "mpesa" ? "mpesa" : "atl" } })
  };
  const response = await fetch("https://api.paystack.co/" + (card ? "transaction/initialize" : "charge"), {
    method: "POST", headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(payload)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.status !== true) {
    await sql.query("UPDATE public.payments SET payment_status='failed',updated_at=now() WHERE transaction_id=$1 AND payment_status='pending'", [reference]);
    return out(res, 502, { success: false, error: String(result.message || "Paystack could not start the payment.").slice(0, 240) });
  }
  if (card) {
    const url = String(result.data?.authorization_url || "");
    if (!/^https:\/\/checkout\.paystack\.com\//i.test(url)) {
      await sql.query("UPDATE public.payments SET payment_status='failed',updated_at=now() WHERE transaction_id=$1 AND payment_status='pending'", [reference]);
      return out(res, 502, { success: false, error: "Paystack did not return a valid secure checkout URL." });
    }
    return out(res, 200, { success: true, method, transaction_id: reference, checkout_url: url });
  }
  return out(res, 200, { success: true, method, transaction_id: reference, provider_status: String(result.data?.status || "pending").toLowerCase(), provider_message: String(result.data?.display_text || result.message || "Approve the payment prompt on your phone.").slice(0, 240) });
}
async function checkPayment(req, res) {
  const user = await userFromRequest(req);
  if (!user) return out(res, 401, { success: false, error: "Sign in to check this payment." });
  const reference = String(req.body?.transaction_id || req.query?.transaction_id || "").trim();
  if (!reference) return out(res, 400, { success: false, error: "Transaction ID required." });
  const sql = db();
  const rows = await sql.query("SELECT id,amount,currency,payment_status,transaction_id,provider_txn_id,mpesa_code FROM public.payments WHERE transaction_id=$1 AND user_id=$2 LIMIT 1", [reference, user.id]);
  let payment = rows[0];
  if (!payment || !String(payment.provider_txn_id || "").startsWith("paystack:")) return out(res, 404, { success: false, error: "Payment not found.", status: "not_found" });
  if (payment.payment_status === "pending") {
    const secret = process.env.PAYSTACK_SECRET_KEY || "";
    if (!secret) return out(res, 503, { success: false, error: "Paystack verification is not configured." });
    const txn = await verifyWithPaystack(reference, secret);
    if (txn && String(txn.reference || "") === reference && Number(txn.amount) === Math.round(Number(payment.amount) * 100) && String(txn.currency || "").toUpperCase() === String(payment.currency || "KES").toUpperCase()) {
      const status = String(txn.status || "").toLowerCase();
      if (status === "success" || status === "failed") {
        const updated = await sql.query("UPDATE public.payments SET payment_status=$1,updated_at=now() WHERE id=$2 AND payment_status='pending' RETURNING payment_status,mpesa_code", [status === "success" ? "completed" : "failed", payment.id]);