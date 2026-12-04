/**
 * Compatibility export retained while application imports are migrated.
 * This is not a Supabase database client: `.from()` queries and authentication run through Neon.
 * `.functions.invoke()` is reserved for stateless Supabase Edge Function processing.
 * Never persist article bodies, drafts or article versions in Supabase DB or Storage.
 */
import { createClient, SupabaseAuthAdapter } from "@neondatabase/neon-js";
import type { Database } from "./types";
import { NEON_AUTH_URL, NEON_DATA_API_URL } from "@/lib/neon-config";

// Cloudflare Pages evaluates server bundles in a restricted global scope.
// Creating the Neon Auth adapter at module load time can trigger async crypto
// work before a request exists, which Cloudflare rejects. Defer client creation
// until the first real application access instead.
type NeonClient = ReturnType<typeof createClient<Database>>;
// Bound every Neon Data API request. GET requests are also protected by the
// service worker's stale-cache path; RPC POSTs need this client-side deadline
// because a stalled database request otherwise leaves topic pages waiting forever.
const boundedDataApiFetch: typeof fetch = async (input, init) => {
  const rawUrl = typeof Request !== "undefined" && input instanceof Request ? input.url : String(input);
  let isNeonDataApi = false;
  try {
    const url = new URL(rawUrl);
    isNeonDataApi = url.pathname.includes("/rest/v1/") &&
      (url.hostname.includes(".apirest.") || url.hostname.endsWith(".neon.tech"));
  } catch { /* non-URL requests use the native fetch path */ }
  if (!isNeonDataApi) return fetch(input, init);

  const parentSignal = init?.signal ?? (typeof Request !== "undefined" && input instanceof Request ? input.signal : undefined);
  const controller = new AbortController();
  const abortParent = () => controller.abort();
  if (parentSignal?.aborted) controller.abort();
  else parentSignal?.addEventListener("abort", abortParent, { once: true });
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    parentSignal?.removeEventListener("abort", abortParent);
  }
};

// Retry one transient GET once; never automatically retry writes or RPC POSTs
// because the server may have committed them before a gateway timeout returned.
const retryTransientRead: typeof fetch = async (input, init) => {
  const requestMethod = typeof Request !== "undefined" && input instanceof Request ? input.method : "GET";
  const method = String(init?.method || requestMethod).toUpperCase();
  const response = await boundedDataApiFetch(input, init);
  if (method !== "GET" || ![502, 503, 504].includes(response.status)) return response;
  await new Promise((resolve) => setTimeout(resolve, 350));
  return boundedDataApiFetch(input, init);
};
let neonClient: NeonClient | undefined;
const getNeonClient = (): NeonClient => {
  if (!neonClient) {
    neonClient = createClient<Database>({
      auth: { adapter: SupabaseAuthAdapter(), url: NEON_AUTH_URL, allowAnonymous: true },
      dataApi: { url: NEON_DATA_API_URL, options: { global: { fetch: retryTransientRead } } },
    });
  }
  return neonClient;
};

type SupabaseCompat = NeonClient & {
  functions: {
    invoke: <T = any>(name: string, options?: { body?: unknown; headers?: Record<string, string> }) => Promise<{ data: T | null; error: Error | null }>;
  };
};

export const supabase = new Proxy({} as SupabaseCompat, {
  get(target, property, receiver) {
    // Keep compatibility helpers attached to the proxy target.
    if (Reflect.has(target, property)) return Reflect.get(target, property, receiver);
    const client = getNeonClient();
    const value = Reflect.get(client, property, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

Object.assign(supabase, {
  functions: {
    invoke: async <T = any>(name: string, options?: { body?: unknown; headers?: Record<string, string> }) => {
      const client = getNeonClient();
      const { data: { session } } = await client.auth.getSession();
      const authAdapter = client.auth as typeof client.auth & { getJWTToken?: () => Promise<string | null> };
      const neonToken = await authAdapter.getJWTToken?.() || session?.access_token || null;
      const directRoutes: Record<string, string> = {
        "contest-control": "/api/contest-control",
        "google-drive-oauth": "/api/google-drive-oauth",
        "google-drive-import": "/api/google-drive-import",
      };
      const endpoint = directRoutes[name] || `/api/neon-functions?name=${encodeURIComponent(name)}`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(neonToken ? { Authorization: `Bearer ${neonToken}` } : {}),
          ...(options?.headers || {}),
        },
        body: JSON.stringify(options?.body ?? {}),
      });
      const data = await response.json().catch(() => null) as T | null;
      return {
        data: response.ok ? data : null,
        error: response.ok ? null : new Error((data as { error?: string } | null)?.error || `Function ${name} failed (${response.status})`),
      };
    },
  },
});
