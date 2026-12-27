// News pictures from Wikimedia Commons, kept on Cloudflare close to the reader. Only Commons thumbnails in three set widths are served.
const WIDTHS = new Set(["330", "500", "960"]);

export async function onRequestGet({ request, waitUntil }) {
  const url = new URL(request.url);
  const file = url.searchParams.get("f") || "";
  const width = url.searchParams.get("w") || "";
  // file is "a/ab/Name.jpg", as Commons files its pictures
  if (!WIDTHS.has(width) || !/^[0-9a-f]\/[0-9a-f]{2}\/[^/?#\\]{3,240}\.(?:jpe?g|png)$/i.test(file)) return new Response("Not found", { status: 404 });
  const name = file.split("/")[2];
  const key = new Request(`https://pic.ompathstudy.invalid/${width}/${encodeURIComponent(file)}`);
  const saved = await caches.default.match(key);
  if (saved) return saved;
  const path = file.split("/").map(encodeURIComponent).join("/");
  const got = await fetch(`https://upload.wikimedia.org/wikipedia/commons/thumb/${path}/${width}px-${encodeURIComponent(name)}`, { headers: { "User-Agent": "study-picture-proxy/1.0" }, signal: AbortSignal.timeout(12000) }).catch(() => null);
  if (!got?.ok || !/^image\//.test(got.headers.get("content-type") || "")) return new Response("Picture not available", { status: 502, headers: { "Cache-Control": "no-store" } });
  const out = new Response(got.body, { headers: { "Content-Type": got.headers.get("content-type"), "Cache-Control": "public, max-age=2592000", "X-Content-Type-Options": "nosniff" } });
  waitUntil(caches.default.put(key, out.clone()));
  return out;
}
