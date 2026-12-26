import { describe, expect, it } from "vitest";
// @ts-ignore plain JS modules
import { createOliHandler } from "../../api/_lib/oli.js";
// @ts-ignore
import { buildDigest, groundedPrompt, buildProfile, validateBatch, weeklyWindow, sha256Hex, pairingCode, normaliseCode } from "../../api/_lib/oliCore.js";

const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";

function fakeDb() {
  const s = { consents: new Map<string, any>(), codes: new Map<string, any>(), devices: [] as any[], batches: new Map<string, any>(), events: new Map<string, any>(), audit: [] as any[] };
  let n = 0;
  const query = async (text: string, p: any[]) => {
    if (text.startsWith("DELETE FROM public.oli_review_events")) { for (const [k, e] of s.events) if ((e as any).user === p[0]) s.events.delete(k); return []; }
    if (text.startsWith("DELETE")) return [];
    if (text.startsWith("INSERT INTO public.notification_campaigns")) { ((s as any).camps ??= []).push(p); return [{ id: "camp-" + (s as any).camps.length }]; }
    if (text.startsWith("INSERT INTO public.user_notifications")) { ((s as any).notes ??= []).push(p); return []; }
    if (text.includes("count(*)::int AS n FROM public.oli_link_requests")) return [{ n: 0 }];
    if (text.startsWith("INSERT INTO public.oli_link_requests")) { ((s as any).lr ??= new Map()).set(p[0], { secret: p[1], expires: p[2] }); return []; }
    if (text.includes("FROM public.oli_link_requests WHERE id")) { const r = (s as any).lr?.get(p[0]); return r && r.secret === p[1] ? [{ id: p[0], user_id: r.user, approved_at: r.approved, used_at: r.used, expires_at: r.expires }] : []; }
    if (text.startsWith("UPDATE public.oli_link_requests SET used_at")) { const r = (s as any).lr.get(p[0]); if (r.used) return []; r.used = p[1]; return [{ user_id: r.user }]; }
    if (text.startsWith("UPDATE public.oli_link_requests SET user_id")) { const r = (s as any).lr?.get(p[0]); if (!r || r.approved || r.used || r.expires <= p[2]) return []; r.user = p[1]; r.approved = p[2]; return [{ id: p[0] }]; }
    if (text.startsWith("INSERT INTO public.oli_audit")) { s.audit.push({ user: p[0], action: p[1] }); return []; }
    if (text.includes("FROM public.oli_devices WHERE token_hash")) return s.devices.filter((d) => d.token_hash === p[0] && !d.revoked_at).map((d) => ({ id: d.id, user_id: d.user_id }));
    if (text.includes("SELECT 1 FROM public.oli_consents")) { const c = s.consents.get(p[0]); return c && !c.revoked ? [{}] : []; }
    if (text.startsWith("INSERT INTO public.oli_ingest_batches")) { const k = p[0] + p[1]; if (s.batches.has(k)) return []; s.batches.set(k, {}); return [{ batch_id: p[1] }]; }
    if (text.startsWith("INSERT INTO public.oli_review_events")) {
      const out: any[] = [];
      p[2].forEach((k: string) => { const key = p[0] + k; if (!s.events.has(key)) { s.events.set(key, { user: p[0] }); out.push({ event_key: k }); } });
      return out;
    }
    if (text.startsWith("UPDATE public.oli_ingest_batches") || text.includes("SET last_seen_at")) return [];
    if (text.startsWith("UPDATE public.oli_pairing_codes")) { const c = s.codes.get(p[0]); if (!c || c.used || c.expires <= p[1]) return []; c.used = true; return [{ user_id: c.user }]; }
    if (text.startsWith("INSERT INTO public.oli_devices")) { const d: any = { id: `dev-${++n}`, user_id: p[0], label: p[1], token_hash: p[2] }; s.devices.push(d); return [{ id: d.id }]; }
    if (text.startsWith("INSERT INTO public.oli_pairing_codes")) { s.codes.set(p[0], { user: p[1], expires: p[2] }); return []; }
    if (text.startsWith("INSERT INTO public.oli_consents")) { s.consents.set(p[0], { revoked: false }); return []; }
    if (text.startsWith("UPDATE public.oli_consents")) { const c = s.consents.get(p[0]); if (c) c.revoked = true; return []; }
    if (text.startsWith("UPDATE public.oli_devices SET revoked_at=now() WHERE user_id=$1 AND label")) { s.devices.forEach((d: any) => d.user_id === p[0] && d.label === p[1] && !d.revoked_at && (d.revoked_at = 1)); return []; }
    if (text.startsWith("UPDATE public.oli_devices SET revoked_at=now() WHERE user_id")) { s.devices.forEach((d) => d.user_id === p[0] && (d.revoked_at = 1)); return []; }
    if (text.startsWith("UPDATE public.oli_devices SET revoked_at=now() WHERE id")) { const d = s.devices.find((x) => x.id === p[0] && x.user_id === p[1] && !x.revoked_at); if (!d) return []; d.revoked_at = 1; return [{ id: d.id }]; }
    if (text.includes("FROM public.oli_ingest_batches WHERE device_id")) return [{ n: (s as any).hourBatches ?? 0 }];
    if (text.includes("FROM public.oli_consents c")) return [...s.consents.entries()].filter(([k, v]: any) => !v.revoked && !((s as any).dg && [...(s as any).dg.keys()].some((x: string) => x.startsWith(k)))).map(([k]) => ({ user_id: k }));
    if (text.includes("FROM public.oli_review_events WHERE user_id")) return [...s.events.values()].filter((e: any) => e.user === p[0]).length ? [{ deck_name: "Year 4::Surgery", reviews: 20, again: 8, recent_reviews: 5, recent_again: 2, avg_ms: 4200, last_at: "2026-12-24T00:00:00Z" }] : [];
    if (text.startsWith("INSERT INTO public.oli_weekly_digests")) { const k = p[0] + p[1]; if (!(s as any).dg) (s as any).dg = new Map(); if (!(s as any).dg.has(k)) { (s as any).dg.set(k, JSON.parse(p[2])); return [{ user_id: p[0] }]; } return []; }
    if (text.includes("FROM public.oli_weekly_digests")) return [{ digest: (s as any).dg.get(p[0] + p[1]) }];
    if (text.includes("SELECT deck_name,card_id")) return [...s.events.values()].filter((e: any) => e.user === p[0]);
    if (text.includes("FROM public.oli_devices WHERE user_id")) return s.devices.filter((d) => d.user_id === p[0]).map((d) => ({ id: d.id }));
    throw new Error("unexpected sql: " + text.slice(0, 60));
  };
  return { s, sql: { query } };
}

function call(handler: any, body: any, auth = "") {
  return new Promise<{ status: number; json: any }>((resolve) => {
    const res: any = { status(c: number) { this.code = c; return this; }, json(j: any) { resolve({ status: this.code ?? 200, json: j }); }, end() { resolve({ status: this.code ?? 200, json: null }); }, setHeader() {} };
    handler({ method: "POST", body, headers: { authorization: auth } }, res);
  });
}

const reviewId = Date.now() - 60000;
const ev = (i: number) => ({ deck: "Year 4", cardId: 1000 + i, reviewId: reviewId + i, ease: 3, interval: 4, timeMs: 5000 });

function setup(enabled = true) {
  const { s, sql } = fakeDb();
  const h = createOliHandler({ getSql: () => sql, enabled: () => enabled, verifyUser: async (a: string) => (a === "Bearer A" ? { id: A } : a === "Bearer B" ? { id: B } : null) });
  return { s, h };
}
async function pair(h: any, auth: string) {
  await call(h, { action: "consent" }, auth);
  const { json } = await call(h, { action: "pair-start" }, auth);
  return (await call(h, { action: "pair-complete", code: json.code })).json;
}

describe("Learning Intelligence foundation", () => {
  it("is inert unless the feature flag is on", async () => {
    const { h } = setup(false);
    expect((await call(h, { action: "consent" }, "Bearer A")).status).toBe(404);
  });
  it("requires a verified session and consent before pairing", async () => {
    const { h } = setup();
    expect((await call(h, { action: "pair-start" })).status).toBe(401);
    expect((await call(h, { action: "pair-start" }, "Bearer A")).status).toBe(403);
  });
  it("pairing codes work once, expire, and tokens are stored hashed", async () => {
    const { h, s } = setup();
    await call(h, { action: "consent" }, "Bearer A");
    const { json } = await call(h, { action: "pair-start" }, "Bearer A");
    const done = await call(h, { action: "pair-complete", code: json.code.toLowerCase() });
    expect(done.status).toBe(200);
    expect(s.devices[0].token_hash).toBe(await sha256Hex(done.json.deviceToken));
    expect(JSON.stringify(s.devices)).not.toContain(done.json.deviceToken);
    expect((await call(h, { action: "pair-complete", code: json.code })).status).toBe(400);
    const stale = createOliHandler({ getSql: () => ({ query: async () => [] }), enabled: () => true });
    expect((await call(stale, { action: "pair-complete", code: "ABCD-2345" })).status).toBe(400);
  });
  it("ingests, dedupes events and replays batches idempotently", async () => {
    const { h, s } = setup();
    const d = await pair(h, "Bearer A");
    const auth = `Bearer ${d.deviceToken}`;
    const r1 = await call(h, { action: "ingest", batchId: "batch-0001", events: [ev(1), ev(2)] }, auth);
    expect(r1.json).toMatchObject({ accepted: 2, duplicates: 0 });
    expect((await call(h, { action: "ingest", batchId: "batch-0001", events: [ev(1), ev(2)] }, auth)).json.replay).toBe(true);
    const r3 = await call(h, { action: "ingest", batchId: "batch-0002", events: [ev(2), ev(3)] }, auth);
    expect(r3.json).toMatchObject({ accepted: 1, duplicates: 1 });
    expect(s.events.size).toBe(3);
  });
  it("rejects bad tokens, malformed batches and revoked consent", async () => {
    const { h } = setup();
    const d = await pair(h, "Bearer A");
    const auth = `Bearer ${d.deviceToken}`;
    expect((await call(h, { action: "ingest", batchId: "batch-0001", events: [ev(1)] }, "Bearer nope")).status).toBe(401);
    expect((await call(h, { action: "ingest", batchId: "x", events: [ev(1)] }, auth)).status).toBe(400);
    expect((await call(h, { action: "ingest", batchId: "batch-0003", events: [{ ...ev(1), ease: 9 }] }, auth)).status).toBe(400);
    await call(h, { action: "consent", grant: false }, "Bearer A");
    expect((await call(h, { action: "ingest", batchId: "batch-0004", events: [ev(1)] }, auth)).status).toBe(401);
  });
  it("isolates users: B cannot revoke or see A's device; revoked tokens stop working", async () => {
    const { h, s } = setup();
    const d = await pair(h, "Bearer A");
    expect((await call(h, { action: "revoke", deviceId: d.deviceId }, "Bearer B")).status).toBe(404);
    expect((await call(h, { action: "devices" }, "Bearer B")).json.devices).toHaveLength(0);
    expect((await call(h, { action: "revoke", deviceId: d.deviceId }, "Bearer A")).status).toBe(200);
    expect((await call(h, { action: "ingest", batchId: "batch-0009", events: [ev(1)] }, `Bearer ${d.deviceToken}`)).status).toBe(401);
    expect(s.audit.map((a) => a.action)).toContain("device_revoked");
  });
  it("validates batches and ignores any client-supplied user id", () => {
    const v = validateBatch({ batchId: "batch-0001", userId: B, events: [ev(1)] });
    expect(v.ok).toBe(true);
    expect(JSON.stringify(v)).not.toContain(B);
    expect(validateBatch({ batchId: "batch-0001", events: [] }).ok).toBe(false);
    expect(validateBatch({ batchId: "batch-0001", events: Array(501).fill(ev(1)) }).ok).toBe(false);
    expect(validateBatch({ batchId: "batch-0001", events: [{ ...ev(1), reviewId: 5 }] }).ok).toBe(false);
  });
  it("pairing codes are readable and normalise", () => {
    expect(pairingCode()).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(normaliseCode("k7qm-3xpd")).toBe("K7QM3XPD");
  });
  it("weekly window starts Thursday 00:00 Africa/Nairobi", () => {
    // Thu 2026-12-24 00:00 Nairobi == Wed 2026-12-23 21:00 UTC
    const w = weeklyWindow(new Date("2026-12-25T10:00:00Z"));
    expect(w.start.toISOString()).toBe("2026-12-23T21:00:00.000Z");
    expect(w.end.toISOString()).toBe("2026-12-30T21:00:00.000Z");
    expect(weeklyWindow(new Date("2026-12-23T20:59:59Z")).start.toISOString()).toBe("2026-12-16T21:00:00.000Z");
    expect(weeklyWindow(new Date("2026-12-23T21:00:00Z")).start.toISOString()).toBe("2026-12-23T21:00:00.000Z");
  });

  it("builds an explainable profile and only from the caller's own events", async () => {
    const { h } = setup();
    const d = await pair(h, "Bearer A");
    await call(h, { action: "ingest", batchId: "batch-0001", events: [ev(1)] }, `Bearer ${d.deviceToken}`);
    const mine = (await call(h, { action: "profile" }, "Bearer A")).json.profile;
    expect(mine.topics[0]).toMatchObject({ topic: "Surgery", status: "weak" });
    expect(mine.topics[0].why).toContain("8 of 20");
    expect((await call(h, { action: "profile" }, "Bearer B")).json.profile.topics).toHaveLength(0);
    expect((await call(h, { action: "status" }, "Bearer A")).json.consent).toBe(true);
  });
  it("profile marks sparse topics as not enough data", () => {
    const p = buildProfile([{ deck_name: "X::Y", reviews: 3, again: 3 }, { deck_name: "X::Z", reviews: 40, again: 2 }]);
    expect(p.topics.map((t: any) => t.status)).toEqual(["steady", "not_enough_data"]);
  });

  it("digest is a live view: an early empty visit never freezes this week's digest", async () => {
    const { h } = setup();
    const d = await pair(h, "Bearer A");
    expect((await call(h, { action: "digest" }, "Bearer A")).json.digest.message).toBe("No reviews synced yet.");
    await call(h, { action: "ingest", batchId: "batch-0001", events: [ev(1)] }, `Bearer ${d.deviceToken}`);
    const a = (await call(h, { action: "digest" }, "Bearer A")).json.digest;
    expect(a.focus[0].topic).toBe("Surgery");
    const p = groundedPrompt(a);
    expect(p.system).toMatch(/Do NOT state any medical facts/);
    expect(p.provenance.window).toBe(a.window);
  });
  it("archived decks are left out of the profile", () => {
    const p = buildProfile([{ deck_name: "Year 4::Archive::Old::X", reviews: 40, again: 20 }, { deck_name: "Year 4::Surgery", reviews: 12, again: 1 }]);
    expect(p.topics.map((t: any) => t.topic)).toEqual(["Surgery"]);
  });
  it("export returns only own data and delete-data needs confirmation and erases events", async () => {
    const { h, s } = setup();
    const d = await pair(h, "Bearer A");
    await call(h, { action: "ingest", batchId: "batch-0001", events: [ev(1)] }, `Bearer ${d.deviceToken}`);
    expect((await call(h, { action: "export" }, "Bearer B")).json.export.events).toHaveLength(0);
    expect((await call(h, { action: "export" }, "Bearer A")).json.export.events).toHaveLength(1);
    expect((await call(h, { action: "delete-data" }, "Bearer A")).status).toBe(400);
    expect((await call(h, { action: "delete-data", confirm: "DELETE" }, "Bearer A")).status).toBe(200);
    expect(s.events.size).toBe(0);
    expect((await call(h, { action: "ingest", batchId: "batch-0002", events: [ev(2)] }, `Bearer ${d.deviceToken}`)).status).toBe(401);
  });

  it("rate limits uploads per device", async () => {
    const { h, s } = setup();
    const d = await pair(h, "Bearer A");
    (s as any).hourBatches = 120;
    expect((await call(h, { action: "ingest", batchId: "batch-0001", events: [ev(1)] }, `Bearer ${d.deviceToken}`)).status).toBe(429);
  });
  it("weekly-run needs the secret, is idempotent, and only covers consenting users", async () => {
    const { h } = setup();
    process.env.OLI_CRON_SECRET = "cron-secret-test";
    await pair(h, "Bearer A");
    expect((await call(h, { action: "weekly-run" }, "Bearer wrong")).status).toBe(401);
    const first = await call(h, { action: "weekly-run" }, "Bearer cron-secret-test");
    expect(first.json.created).toBe(1);
    expect((await call(h, { action: "weekly-run" }, "Bearer cron-secret-test")).json.created).toBe(0);
    delete process.env.OLI_CRON_SECRET;
    expect((await call(h, { action: "weekly-run" }, "Bearer ")).status).toBe(401);
  });

  it("one-click link: start, approve in browser, collect device token exactly once", async () => {
    const { h, s } = setup();
    const st = (await call(h, { action: "link-start" })).json;
    expect((await call(h, { action: "link-poll", requestId: st.requestId, pollSecret: st.pollSecret })).json.status).toBe("pending");
    expect((await call(h, { action: "link-poll", requestId: st.requestId, pollSecret: "wrong" })).status).toBe(410);
    expect((await call(h, { action: "link-approve", requestId: st.requestId })).status).toBe(401);
    expect((await call(h, { action: "link-approve", requestId: "nope" }, "Bearer A")).status).toBe(404);
    expect((await call(h, { action: "link-approve", requestId: st.requestId }, "Bearer A")).status).toBe(200);
    expect((await call(h, { action: "link-approve", requestId: st.requestId }, "Bearer B")).status).toBe(404);
    const got = (await call(h, { action: "link-poll", requestId: st.requestId, pollSecret: st.pollSecret })).json;
    expect(got.status).toBe("approved");
    expect(s.devices[0].user_id).toBe(A);
    expect(s.devices[0].token_hash).toBe(await sha256Hex(got.deviceToken));
    expect((await call(h, { action: "link-poll", requestId: st.requestId, pollSecret: st.pollSecret })).status).toBe(410);
    expect((await call(h, { action: "ingest", batchId: "batch-0001", events: [ev(1)] }, `Bearer ${got.deviceToken}`)).status).toBe(200);
  });

  it("weekly-run sends one in-app notification per new digest, never twice, and none when there is nothing to revisit", async () => {
    const { h, s } = setup();
    process.env.OLI_CRON_SECRET = "cron-secret-test";
    const d = await pair(h, "Bearer A");
    await call(h, { action: "ingest", batchId: "batch-0001", events: [ev(1)] }, `Bearer ${d.deviceToken}`);
    await call(h, { action: "weekly-run" }, "Bearer cron-secret-test");
    await call(h, { action: "weekly-run" }, "Bearer cron-secret-test");
    expect((s as any).notes).toHaveLength(1);
    expect((s as any).notes[0][1]).toBe(A);
    expect((s as any).notes[0][3]).toContain("Surgery");
    expect((s as any).camps[0][3]).toBe(A);
    delete process.env.OLI_CRON_SECRET;
  });

  it("linking the same computer again replaces its old device instead of piling up duplicates", async () => {
    const { h, s } = setup();
    await call(h, { action: "consent" }, "Bearer A");
    const link = async () => {
      const st = (await call(h, { action: "link-start" })).json;
      await call(h, { action: "link-approve", requestId: st.requestId }, "Bearer A");
      return (await call(h, { action: "link-poll", requestId: st.requestId, pollSecret: st.pollSecret, label: "MY-PC" })).json;
    };
    const first = await link();
    const second = await link();
    expect(s.devices.filter((d: any) => !d.revoked_at)).toHaveLength(1);
    expect((await call(h, { action: "ingest", batchId: "batch-0001", events: [ev(1)] }, `Bearer ${first.deviceToken}`)).status).toBe(401);
    expect((await call(h, { action: "ingest", batchId: "batch-0002", events: [ev(2)] }, `Bearer ${second.deviceToken}`)).status).toBe(200);
  });
});
