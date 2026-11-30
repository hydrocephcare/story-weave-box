const DEFAULT_AUTH_URL = "https://ep-dry-haze-benks3ew.neonauth.c-9.us-east-2.aws.neon.tech/neondb/auth";
const DEFAULT_ORIGIN = "https://www.ompathstudy.com";
const TOKEN_REFRESH_SKEW_MS = 60_000;

/**
 * Neon Data API requires a signed JWT even for the anonymous database role.
 * Better Auth exposes a short-lived guest token at /token/anonymous.
 *
 * Keep this cache in the Pages Function isolate only. The token is anonymous,
 * short-lived, and is never written to persistent storage or logged.
 */
export function createNeonPublicDataApi(options = {}) {
  const authUrl = String(options.authUrl || process.env.NEON_AUTH_URL || process.env.VITE_NEON_AUTH_URL || DEFAULT_AUTH_URL).replace(/\\/+$/, "");
  const origin = String(options.origin || DEFAULT_ORIGIN);
  const fetchImpl = options.fetchImpl || fetch;
  const now = options.now || Date.now;
  const timeoutMs = Number(options.timeoutMs || 8000);

  let cachedToken = "";
  let cachedTokenExpiresAt = 0;
  let tokenRequest = null;

  async function getAnonymousToken() {
    if (cachedToken && cachedTokenExpiresAt > now() + TOKEN_REFRESH_SKEW_MS) return cachedToken;
    if (tokenRequest) return tokenRequest;

    tokenRequest = (async () => {
      const response = await fetchImpl(authUrl + "/token/anonymous", {
        method: "GET",
        headers: {
          Accept: "application/json",
          Origin: origin,
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        throw new Error(`Neon anonymous-token request failed (${response.status}).`);
      }

      const payload = await response.json();
      const token = typeof payload?.token === "string" ? payload.token.trim() : "";
      const expiresAt = Number(payload?.expires_at) * 1000;
      if (!token || !Number.isFinite(expiresAt) || expiresAt <= now() + TOKEN_REFRESH_SKEW_MS) {
        throw new Error("Neon returned an invalid or nearly expired anonymous token.");
      }

      cachedToken = token;
      cachedTokenExpiresAt = expiresAt;
      return token;
    })();

    try {
      return await tokenRequest;
    } finally {
      tokenRequest = null;
    }
  }

  async function fetchWithAnonymousAuth(input, init = {}) {
    const token = await getAnonymousToken();
    const headers = new Headers(init.headers || {});
    headers.set("Authorization", `Bearer ${token}`);
    if (!headers.has("Accept")) headers.set("Accept", "application/json");
    return fetchImpl(input, { ...init, headers });
  }

  return { fetch: fetchWithAnonymousAuth, getAnonymousToken };
}

const publicDataApi = createNeonPublicDataApi();

export const neonPublicFetch = publicDataApi.fetch;
