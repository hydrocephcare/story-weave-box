import { neon } from "@neondatabase/serverless";
import { verifyNeonToken } from "./neonAdmin.js";
import { PAIRING_TTL_MS, bearer, buildDigest, buildProfile, weeklyWindow, normaliseCode, pairingCode, randomToken, sha256Hex, validateBatch } from "./oliCore.js";

export const MAX_BATCHES_PER_HOUR = 120;
const defaultSql = () => {
  const url = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured.");
  return neon(url);
};

// Feature flag: the endpoint is inert unless OLI_ENABLED=1 (keeps production untouched until reviewed).
// In-app notification only (email_status "skipped"): one campaign per user per window, created only when the digest is new.
async function notifyDigest(q, userId, digest) {
  const title = "Your weekly study focus";
  const camp = await q("INSERT INTO public.notification_campaigns (title,message,action_url,audience,status,recipient_count,delivered_count,created_by,sent_at) VALUES ($1,$2,$3,'all_users','sent',1,1,$4,now()) RETURNING id",
    [title, digest.message, "https://www.ompathstudy.com/learning", userId]);
  await q("INSERT INTO public.user_notifications (campaign_id,user_id,title,message,action_url,email_status) VALUES ($1,$2,$3,$4,$5,'skipped')",
    [camp[0].id, userId, title, digest.message, "https://www.ompathstudy.com/learning"]);
}

async function profileForUser(q, uid, now) {
  const rows = await q(
    `SELECT deck_name, count(*)::int AS reviews, count(*) FILTER (WHERE ease=1)::int AS again,
            count(*) FILTER (WHERE reviewed_at > $2::timestamptz - interval '7 days')::int AS recent_reviews,
            count(*) FILTER (WHERE ease=1 AND reviewed_at > $2::timestamptz - interval '7 days')::int AS recent_again,
            avg(duration_ms) AS avg_ms, max(reviewed_at) AS last_at
     FROM public.oli_review_events WHERE user_id=$1 GROUP BY deck_name`, [uid, now().toISOString()]);
  return buildProfile(rows, now());
}

export function createOliHandler({ getSql = defaultSql, verifyUser = (h) => verifyNeonToken(h), now = () => new Date(), enabled = () => process.env.OLI_ENABLED === "1" } = {}) {
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    if (req.method === "OPTIONS") return res.status(204).end();
    if (req.method !== "POST") return res.status(405).json({ error: "POST only." });
    if (!enabled()) return res.status(404).json({ error: "Not available." });
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const action = String(body.action || "");
    try {
      const sql = getSql();
      const q = (text, params) => sql.query(text, params);
      const audit = (userId, a, deviceId = null) => q("INSERT INTO public.oli_audit (user_id,action,device_id) VALUES ($1,$2,$3)", [userId, a, deviceId]);

      // Companion-authenticated actions (device token, never a user id from the client).
      if (action === "ingest") {
        const token = bearer(req.headers.authorization);
        if (!token) return res.status(401).json({ error: "Device token required." });
        const dev = (await q("SELECT id,user_id FROM public.oli_devices WHERE token_hash=$1 AND revoked_at IS NULL LIMIT 1", [await sha256Hex(token)]))[0];
        if (!dev) return res.status(401).json({ error: "Device token is invalid or revoked." });
        const consent = (await q("SELECT 1 FROM public.oli_consents WHERE user_id=$1 AND revoked_at IS NULL LIMIT 1", [dev.user_id]))[0];
        if (!consent) return res.status(403).json({ error: "Consent has not been granted." });
        const recent = (await q("SELECT count(*)::int AS n FROM public.oli_ingest_batches WHERE device_id=$1 AND received_at > $2::timestamptz - interval '1 hour'", [dev.id, now().toISOString()]))[0];
        if ((recent?.n ?? 0) >= MAX_BATCHES_PER_HOUR) return res.status(429).json({ error: "Too many uploads. Try again later." });
        const v = validateBatch(body);
        if (!v.ok) return res.status(400).json({ error: v.error });
        const fresh = await q("INSERT INTO public.oli_ingest_batches (device_id,batch_id,user_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING batch_id", [dev.id, v.batchId, dev.user_id]);
        if (!fresh.length) return res.status(200).json({ success: true, replay: true, accepted: 0, duplicates: v.events.length });
        const e = v.events;
        const inserted = await q(
          `INSERT INTO public.oli_review_events (user_id,event_key,device_id,deck_name,card_id,note_id,reviewed_at,ease,interval_days,duration_ms,review_kind)
           SELECT $1,k,$2,d,c,n,r::timestamptz,z,i,m,t FROM unnest($3::text[],$4::text[],$5::bigint[],$6::bigint[],$7::text[],$8::int[],$9::int[],$10::int[],$11::int[]) AS x(k,d,c,n,r,z,i,m,t)
           ON CONFLICT DO NOTHING RETURNING event_key`,
          [dev.user_id, dev.id, e.map((x) => x.key), e.map((x) => x.deck), e.map((x) => x.cardId), e.map((x) => x.noteId), e.map((x) => x.reviewedAt), e.map((x) => x.ease), e.map((x) => x.intervalDays), e.map((x) => x.durationMs), e.map((x) => x.kind)],
        );
        await q("UPDATE public.oli_ingest_batches SET accepted=$3,duplicates=$4 WHERE device_id=$1 AND batch_id=$2", [dev.id, v.batchId, inserted.length, e.length - inserted.length]);
        await q("UPDATE public.oli_devices SET last_seen_at=now() WHERE id=$1", [dev.id]);
        return res.status(200).json({ success: true, accepted: inserted.length, duplicates: e.length - inserted.length });
      }

      // The companion exchanges a short-lived pairing code for its device token (no user session on the PC).
      if (action === "pair-complete") {
        const code = normaliseCode(body.code);
        if (code.length !== 8) return res.status(400).json({ error: "Enter the 8-character pairing code." });
        const used = await q("UPDATE public.oli_pairing_codes SET used_at=$2 WHERE code_hash=$1 AND used_at IS NULL AND expires_at > $2 RETURNING user_id", [await sha256Hex(code), now().toISOString()]);
        if (!used.length) return res.status(400).json({ error: "That code is invalid, expired or already used." });
        const token = randomToken("oli");
        const label = String(body.label || "Windows companion").slice(0, 60);
        const row = (await q("INSERT INTO public.oli_devices (user_id,label,token_hash) VALUES ($1,$2,$3) RETURNING id", [used[0].user_id, label, await sha256Hex(token)]))[0];
        await audit(used[0].user_id, "device_paired", row.id);
        return res.status(200).json({ success: true, deviceId: row.id, deviceToken: token });
      }

      // Scheduled weekly run (GitHub Actions). Secret-gated; one digest per user per window, safe to repeat.
      if (action === "weekly-run") {
        const secret = process.env.OLI_CRON_SECRET || "";
        if (!secret || bearer(req.headers.authorization) !== secret) return res.status(401).json({ error: "Unauthorized." });
        const win = weeklyWindow(now());
        const users = await q("SELECT c.user_id FROM public.oli_consents c WHERE c.revoked_at IS NULL AND NOT EXISTS (SELECT 1 FROM public.oli_weekly_digests d WHERE d.user_id=c.user_id AND d.window_key=$1 AND COALESCE((d.digest->>'totalReviews')::int,0) > 0) LIMIT 500", [win.key]);
        let made = 0;
        for (const u of users) {
          const digest = buildDigest(await profileForUser(q, u.user_id, now), win);
          const ins = await q("INSERT INTO public.oli_weekly_digests (user_id,window_key,digest) VALUES ($1,$2,$3::jsonb) ON CONFLICT (user_id,window_key) DO UPDATE SET digest=EXCLUDED.digest, created_at=now() WHERE COALESCE((public.oli_weekly_digests.digest->>'totalReviews')::int,0)=0 RETURNING user_id", [u.user_id, win.key, JSON.stringify(digest)]);
          made += ins.length;
          if (ins.length && digest.focus.length) await notifyDigest(q, u.user_id, digest);
        }
        return res.status(200).json({ success: true, window: win.key, created: made });
      }

      // One-click linking. The companion starts a request and keeps polling with its secret; the student approves in the browser.
      if (action === "link-start") {
        const burst = (await q("SELECT count(*)::int AS n FROM public.oli_link_requests WHERE created_at > $1::timestamptz - interval '1 minute'", [now().toISOString()]))[0];
        if ((burst?.n ?? 0) >= 120) return res.status(429).json({ error: "Too many link attempts. Try again shortly." });
        const requestId = randomToken("lnk").slice(4, 36), pollSecret = randomToken("sec");
        await q("INSERT INTO public.oli_link_requests (id,secret_hash,expires_at) VALUES ($1,$2,$3)", [requestId, await sha256Hex(pollSecret), new Date(now().getTime() + PAIRING_TTL_MS).toISOString()]);
        return res.status(200).json({ success: true, requestId, pollSecret, expiresInSeconds: PAIRING_TTL_MS / 1000 });
      }
      if (action === "link-poll") {
        const row = (await q("SELECT id,user_id,approved_at,used_at,expires_at FROM public.oli_link_requests WHERE id=$1 AND secret_hash=$2 LIMIT 1", [String(body.requestId || ""), await sha256Hex(body.pollSecret || "")]))[0];
        if (!row || row.used_at || new Date(row.expires_at) <= now()) return res.status(410).json({ error: "This link request has expired. Start again." });
        if (!row.approved_at) return res.status(200).json({ success: true, status: "pending" });
        const used = await q("UPDATE public.oli_link_requests SET used_at=$2 WHERE id=$1 AND used_at IS NULL RETURNING user_id", [row.id, now().toISOString()]);
        if (!used.length) return res.status(410).json({ error: "This link request was already used." });
        const token = randomToken("oli");
        const label = String(body.label || "Windows companion").slice(0, 60);
        await q("UPDATE public.oli_devices SET revoked_at=now() WHERE user_id=$1 AND label=$2 AND revoked_at IS NULL", [used[0].user_id, label]);
        const dev = (await q("INSERT INTO public.oli_devices (user_id,label,token_hash) VALUES ($1,$2,$3) RETURNING id", [used[0].user_id, label, await sha256Hex(token)]))[0];
        await audit(used[0].user_id, "device_linked", dev.id);
        return res.status(200).json({ success: true, status: "approved", deviceId: dev.id, deviceToken: token });
      }

      // Student-session actions.
      const user = await verifyUser(req.headers.authorization || "");
      if (!user) return res.status(401).json({ error: "A verified session is required." });
      if (action === "consent") {
        if (body.grant === false) {
          await q("UPDATE public.oli_consents SET revoked_at=now() WHERE user_id=$1", [user.id]);
          await q("UPDATE public.oli_devices SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL", [user.id]);
          await audit(user.id, "consent_revoked");
        } else {
          await q("INSERT INTO public.oli_consents (user_id) VALUES ($1) ON CONFLICT (user_id) DO UPDATE SET revoked_at=NULL, granted_at=now()", [user.id]);
          await audit(user.id, "consent_granted");
        }
        return res.status(200).json({ success: true });
      }
      if (action === "pair-start") {
        const consent = (await q("SELECT 1 FROM public.oli_consents WHERE user_id=$1 AND revoked_at IS NULL LIMIT 1", [user.id]))[0];
        if (!consent) return res.status(403).json({ error: "Grant consent before linking a device." });
        const code = pairingCode();
        const expires = new Date(now().getTime() + PAIRING_TTL_MS);
        await q("INSERT INTO public.oli_pairing_codes (code_hash,user_id,expires_at) VALUES ($1,$2,$3)", [await sha256Hex(normaliseCode(code)), user.id, expires.toISOString()]);
        return res.status(200).json({ success: true, code, expiresAt: expires.toISOString() });
      }
      if (action === "devices") {
        const rows = await q("SELECT id,label,created_at,last_seen_at,revoked_at FROM public.oli_devices WHERE user_id=$1 ORDER BY created_at DESC", [user.id]);
        return res.status(200).json({ success: true, devices: rows });
      }
      if (action === "link-approve") {
        await q("INSERT INTO public.oli_consents (user_id) VALUES ($1) ON CONFLICT (user_id) DO UPDATE SET revoked_at=NULL, granted_at=CASE WHEN public.oli_consents.revoked_at IS NULL THEN public.oli_consents.granted_at ELSE now() END", [user.id]);
        const ok = await q("UPDATE public.oli_link_requests SET user_id=$2, approved_at=$3 WHERE id=$1 AND approved_at IS NULL AND used_at IS NULL AND expires_at > $3 RETURNING id", [String(body.requestId || ""), user.id, now().toISOString()]);
        if (!ok.length) return res.status(404).json({ error: "This link request is invalid or expired. Start again from Card Maker." });
        await audit(user.id, "link_approved");
        return res.status(200).json({ success: true });
      }
      if (action === "status") {
        const c = (await q("SELECT 1 FROM public.oli_consents WHERE user_id=$1 AND revoked_at IS NULL LIMIT 1", [user.id]))[0];
        return res.status(200).json({ success: true, consent: !!c });
      }
      const profileFor = (uid) => profileForUser(q, uid, now);
      if (action === "profile") return res.status(200).json({ success: true, profile: await profileFor(user.id) });
      if (action === "digest") {
        // Live view for the student: never persisted here (the weekly run stores the official digest), so an early visit cannot freeze an empty one.
        return res.status(200).json({ success: true, digest: buildDigest(await profileFor(user.id), weeklyWindow(now())) });
      }
      if (action === "export") {
        const events = await q("SELECT deck_name,card_id,reviewed_at,ease,interval_days,duration_ms FROM public.oli_review_events WHERE user_id=$1 ORDER BY reviewed_at", [user.id]);
        const devices = await q("SELECT id,label,created_at,last_seen_at,revoked_at FROM public.oli_devices WHERE user_id=$1", [user.id]);
        return res.status(200).json({ success: true, export: { events, devices } });
      }
      if (action === "delete-data") {
        if (body.confirm !== "DELETE") return res.status(400).json({ error: 'Send confirm:"DELETE" to erase your learning data.' });
        await q("DELETE FROM public.oli_review_events WHERE user_id=$1", [user.id]);
        await q("DELETE FROM public.oli_weekly_digests WHERE user_id=$1", [user.id]);
        await q("DELETE FROM public.oli_ingest_batches WHERE user_id=$1", [user.id]);
        await q("DELETE FROM public.oli_pairing_codes WHERE user_id=$1", [user.id]);
        await q("UPDATE public.oli_devices SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL", [user.id]);
        await audit(user.id, "data_deleted");
        return res.status(200).json({ success: true });
      }
      if (action === "revoke") {
        const r = await q("UPDATE public.oli_devices SET revoked_at=now() WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL RETURNING id", [String(body.deviceId || ""), user.id]);
        if (!r.length) return res.status(404).json({ error: "Device not found." });
        await audit(user.id, "device_revoked", r[0].id);
        return res.status(200).json({ success: true });
      }
      return res.status(400).json({ error: "Unknown action." });
    } catch (error) {
      console.error("[oli]", error instanceof Error ? error.message : String(error));
      return res.status(503).json({ error: "Learning Intelligence is temporarily unavailable. Please retry." });
    }
  };
}
export default createOliHandler();
