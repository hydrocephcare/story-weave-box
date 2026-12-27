const KEEP = ["neon_auth_session_verifier", "error", "error_description"];

/** The page Google's sign-in ends on when it was started in the Android app: it opens the app again, with the one-time key. */
export function backToApp(url: URL): Response {
  const kept = new URLSearchParams();
  for (const name of KEEP) { const value = url.searchParams.get(name); if (value) kept.set(name, value); }
  const link = "ompathstudy://auth/callback" + (kept.size ? "?" + kept.toString() : "");
  const safe = link.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Back to the app | OmpathStudy</title><meta name="robots" content="noindex"><style>body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;box-sizing:border-box;text-align:center;font:17px/1.5 system-ui,sans-serif;background:#0f1f26;color:#fff}h1{margin:0;font-size:24px}p{margin:0;color:#c9d5d8;max-width:22em}a{display:flex;align-items:center;justify-content:center;min-height:52px;width:min(320px,90vw);border-radius:12px;background:#ff9a1f;color:#111;font-weight:700;text-decoration:none}</style></head><body><h1>${kept.has("error") ? "Sign-in did not finish" : "You are signed in"}</h1><p>Going back to the OmpathStudy app. If nothing happens, tap the button.</p><a href="${safe}">Open the app</a><script>location.replace(${JSON.stringify(link).replace(/</g, "\\u003c")})</script></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer", "x-robots-tag": "noindex" } });
}
