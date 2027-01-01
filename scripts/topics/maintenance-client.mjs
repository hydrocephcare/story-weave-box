const endpoint = process.env.TOPIC_MAINTENANCE_URL || "https://www.ompathstudy.com/api/neon-functions?name=topic-maintenance";
const audience = "ompathstudy-topic-maintenance";

async function getWorkflowToken() {
  const requestUrl = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const requestToken = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!requestUrl || !requestToken) throw new Error("GitHub Actions OIDC token access is not enabled for this job.");
  const url = new URL(requestUrl);
  url.searchParams.set("audience", audience);
  const response = await fetch(url, { headers: { Authorization: `Bearer ${requestToken}` } });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.value) throw new Error("Could not obtain a GitHub Actions OIDC token.");
  return result.value;
}

export async function maintenanceRequest(task, fields = {}) {
  // Topic generation performs a Groq draft plus an independent review; allow it
  // to finish inside the API's 120-second execution window instead of cutting it
  // off at 58 seconds. The caller still retries transient failures.
  const timeout = task === "generate-publish" ? 110000
    : task === "deep-topic" || task === "deep-static" ? 260000
    : task === "year-unit-note" || task === "check-note" || task === "zone-write" ? 105000
    : task === "news-draft" || task === "news-grow" || task === "news-reword" || task === "news-check" || task.startsWith("news-sw-") ? 90000
    : task === "note-mcqs" || task === "note-flashcards" ? 108000
    : task === "fair-write" || task === "paper-answers" ? 95000
    : 58000;
  const retryable = new Set([408, 425, 500, 502, 503, 504]);
  let lastError;
  const maxAttempts = task === "generate-publish" ? 1 : (task === "note-mcqs" || task === "note-flashcards" ? 5 : 3);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      // Refresh the short-lived OIDC identity on each retry.
      const token = await getWorkflowToken();
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ task, ...fields }),
        signal: AbortSignal.timeout(timeout),
      });
      const raw = await response.text().catch(() => "");
      let result = {};
      try { result = JSON.parse(raw); } catch { /* not JSON: the platform answered, not our handler */ }
      if (response.ok) return result;
      const detail = result.detail ? `: ${String(result.detail).slice(0, 180)}` : (raw ? ` [${raw.replace(/\s+/g, " ").slice(0, 160)}]` : "");
      lastError = new Error((result.code === "AI_BUSY" ? "AI_BUSY " : "") + (result.error ? `${result.error} (HTTP ${response.status})` : result.reason ? `${result.reason} (HTTP ${response.status})` : `Topic maintenance API returned HTTP ${response.status}`) + detail);
      if (!retryable.has(response.status) || attempt === maxAttempts - 1) throw lastError;
      console.warn(`[topic-maintenance] ${task} returned HTTP ${response.status}; retry ${attempt + 1}/${maxAttempts - 1}${detail}`);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt === maxAttempts - 1 || /HTTP 400|HTTP 401|HTTP 403|HTTP 404|HTTP 409|HTTP 422|\b429\b|provider_unavailable|No working Groq or Gemini provider|Both AI providers are unavailable|Gemini review failed \(429\)|Groq generation failed \(429\)/i.test(lastError.message)) throw lastError;
      console.warn(`[topic-maintenance] ${task} transient failure; retry ${attempt + 1}/${maxAttempts - 1}: ${lastError.message.slice(0, 160)}`);
    }
    const backoff = Math.min(30000, 4000 * (2 ** attempt));
    await new Promise((resolve) => setTimeout(resolve, backoff));
  }
  throw lastError || new Error("Topic maintenance API failed after retries.");
}
