import { beforeEach, describe, expect, it, vi } from "vitest";

const USER = "11111111-1111-4111-8111-111111111111";
type Row = Record<string, any>;
let payments: Row[] = [], grants: Row[] = [], calls: { url: string; body: any }[] = [];
let answers: Record<string, any> = {};
const plans = JSON.stringify([{ id: "annual", price: 150, internationalPrice: 21, days: 365 }]);

vi.mock("jose", () => ({ createRemoteJWKSet: () => ({}), jwtVerify: async () => ({ payload: { sub: USER, email: "a@b.co" } }) }));
vi.mock("@neondatabase/serverless", () => ({
  neon: () => ({
    query: async (sql: string, p: any[] = []) => {
      if (/neon_auth/.test(sql)) return [{ email: "a@b.co", name: "A", emailVerified: true }];
      if (/key IN/.test(sql)) return [{ key: "paystack_enabled", value: "false" }, { key: "subscriptions_enabled", value: "true" }, { key: "access_plans", value: plans }];
      if (/access_plans/.test(sql)) return [{ value: plans }];
      if (/paystack_enabled/.test(sql)) return [{ value: "true" }];
      if (/^INSERT INTO public.payments/.test(sql)) { payments.push({ id: "p1", phone_number: p[0], amount: p[1], currency: p[2], payment_status: "pending", transaction_id: p[4], provider_txn_id: p[5], package_type: p[6], user_id: p[9] }); return []; }
      if (/SET transaction_id=\$2/.test(sql)) { Object.assign(payments[0], { transaction_id: p[1], provider_txn_id: p[2], failure_reason: p[3] }); return []; }
      if (/SET payment_status='failed'/.test(sql)) { Object.assign(payments[0], { payment_status: "failed", failure_reason: p[1] }); return []; }
      if (/SET payment_status='completed'/.test(sql)) { payments[0].payment_status = "completed"; return []; }
      if (/SET payment_status=\$1/.test(sql)) { payments[0].payment_status = p[0]; payments[0].failure_reason = p[3]; return [payments[0]]; }
      if (/FROM public.payments/.test(sql)) return payments;
      if (/^INSERT INTO public.access_grants/.test(sql)) { const g = { code: p[0], plan: p[1], expires_at: p[2], payment_id: p[3], user_id: p[8] }; grants.push(g); return [g]; }
      if (/FROM public.access_grants/.test(sql)) return grants;
      return [];
    },
  }),
}));
vi.stubGlobal("fetch", async (url: string, init: any = {}) => {
  calls.push({ url, body: init.body ? JSON.parse(init.body) : null });
  const a = Object.entries(answers).find(([k]) => url.includes(k))?.[1] ?? { status: false, message: "no answer" };
  return new Response(JSON.stringify(a), { status: a.status ? 200 : 400 });
});
process.env.DATABASE_URL = "x"; process.env.PAYSTACK_SECRET_KEY = "sk_test_x"; process.env.OLI_CRON_SECRET = "cron";

const call = async (name: string, body: any, token = "t") => {
  // @ts-expect-error plain JavaScript
  const { default: handler } = await import("../../api/paystack.js");
  let status = 0, json: any;
  const res = { status(s: number) { status = s; return this; }, json(b: any) { json = b; return this; } };
  await handler({ method: "POST", headers: { authorization: `Bearer ${token}` }, body, query: {} } as any, res as any, name);
  return { status, json };
};
const checkout = { status: true, data: { authorization_url: "https://checkout.paystack.com/abc" } };
beforeEach(() => { payments = []; grants = []; calls = []; answers = {}; vi.spyOn(console, "error").mockImplementation(() => {}); });

describe("payments", () => {
  it("opens Paystack's page when the phone prompt is refused, under a fresh reference", async () => {
    answers = { "/charge": { status: false, message: "Channel not active" }, "/initialize": checkout };
    const r = await call("initiate-paystack", { method: "mpesa", phone: "0712345678", package_type: "annual" });
    expect(r.json).toMatchObject({ success: true, checkout_url: checkout.data.authorization_url });
    expect(payments[0]).toMatchObject({ payment_status: "pending", transaction_id: r.json.transaction_id, failure_reason: "Phone prompt refused: Channel not active" });
    expect(calls[1].body.reference).not.toBe(calls[0].body.reference);
    expect(calls[1].body.callback_url).toContain(r.json.transaction_id);
    expect(calls[1].body.mobile_money).toBeUndefined();
  });
  it("keeps the reason when nothing works", async () => {
    answers = { "/charge": { status: false, message: "Invalid key" }, "/initialize": { status: false, message: "Invalid key" } };
    expect((await call("initiate-paystack", { method: "mpesa", phone: "0712345678" })).json.error).toBe("Invalid key");
    expect(payments[0]).toMatchObject({ payment_status: "failed", failure_reason: "Invalid key" });
  });
  it("gives the pass to someone who paid and closed the page", async () => {
    payments = [{ id: "p1", transaction_id: "OMP-1", provider_txn_id: "paystack:OMP-1", payment_status: "pending", amount: 150, currency: "KES", package_type: "annual", user_id: USER }];
    answers = { "/verify/": { status: true, data: { reference: "OMP-1", amount: 15000, currency: "KES", status: "success" } } };
    expect((await call("access-code", { action: "account" })).json).toMatchObject({ found: true, plan: "annual", expired: false });
    expect(payments[0].payment_status).toBe("completed");
  });
  it("gives nothing when the amount paid does not match", async () => {
    payments = [{ id: "p1", transaction_id: "OMP-1", provider_txn_id: "paystack:OMP-1", payment_status: "pending", amount: 150, currency: "KES", package_type: "annual", user_id: USER }];
    answers = { "/verify/": { status: true, data: { reference: "OMP-1", amount: 100, currency: "KES", status: "success" } } };
    expect((await call("access-code", { action: "account" })).json).toEqual({ found: false });
    expect(grants).toHaveLength(0);
  });
  it("the check is closed to strangers and says when payments are switched off", async () => {
    expect((await call("payment-health", {}, "nope")).status).toBe(401);
    answers = { "/initialize": checkout };
    expect((await call("payment-health", {}, "cron")).json).toMatchObject({ ready: true, switched_on: false, ok: false });
    expect(payments).toHaveLength(0);
  });
});
