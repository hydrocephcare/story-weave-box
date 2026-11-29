import { maintenanceRequest } from "./maintenance-client.mjs";

const result = await maintenanceRequest("provider-health");
const groq = result.providers?.groq;
const gemini = result.providers?.gemini;
if (!result.ok || !groq?.ok || !gemini?.ok) {
  console.error("Groq:", groq?.ok ? "ready" : groq?.error || "unavailable");
  console.error("Gemini:", gemini?.ok ? "ready" : gemini?.error || "unavailable");
  throw new Error("AI automation paused: Groq drafting and independent Gemini review must both be available.");
}
console.log("AI provider preflight passed. Groq model:", groq.model, "| Gemini model:", gemini.model);
