// Stores one page picture and says where it is. The name is always chosen here, so nobody can write over another picture.
// Which paper a picture belongs to is decided by functions/api/contribute.js, not by this worker.
const MAX_BYTES = 200 * 1024;
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/** WebP or JPEG by the first bytes of the file, never by what the sender says. */
export function pictureType(bytes) {
  const text = (from, to) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes.length > 12 && text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return { type: "image/webp", ext: "webp" };
  if (bytes.length > 12 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { type: "image/jpeg", ext: "jpg" };
  return null;
}

/** The account behind a sign-in. Neon checks the signature when the call is made, so the decoded part is not trusted alone. */
async function account(authorization, env, fetchImpl) {
  try {
    const claims = JSON.parse(atob(authorization.replace(/^Bearer /, "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    const id = String(claims.sub || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const r = await fetchImpl(`${env.NEON_DATA_API_URL}/rpc/has_role`, { method: "POST", headers: { Authorization: authorization, "Content-Type": "application/json" }, body: JSON.stringify({ _user_id: id, _role: "admin" }) });
    return r.ok ? id : null;
  } catch { return null; }
}

export async function handle(request, env, fetchImpl = fetch) {
  if (request.method !== "POST") return reply({ error: "POST only" }, 405);
  if (Number(request.headers.get("content-length")) > MAX_BYTES) return reply({ error: "Picture too large." }, 413);
  const id = await account(request.headers.get("Authorization") || "", env, fetchImpl);
  if (!id) return reply({ error: "Sign in to add papers." }, 401);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_BYTES) return reply({ error: "Picture too large." }, 413);
  const kind = pictureType(bytes);
  if (!kind) return reply({ error: "Not a picture." }, 400);
  const key = `paper-pages/${id.slice(0, 8)}/${crypto.randomUUID()}.${kind.ext}`;
  await env.BUCKET.put(key, bytes, { httpMetadata: { contentType: kind.type, cacheControl: "public, max-age=31536000, immutable" } });
  return reply({ url: `${env.PUBLIC_BASE}/${key}` }, 201);
}

export default { fetch: (request, env) => handle(request, env) };
