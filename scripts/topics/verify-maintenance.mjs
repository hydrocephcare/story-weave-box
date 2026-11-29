import { maintenanceRequest } from "./maintenance-client.mjs";

const result = await maintenanceRequest("health");
if (!result.ok) throw new Error("Ompath topic maintenance API health check failed.");

const providers = await maintenanceRequest("provider-health");
if (!providers.ok || !providers.providers?.groq?.ok || !providers.providers?.gemini?.ok) {
  throw new Error("Topic automation paused safely: both Groq drafting and Gemini clinical review must be available.");
}

console.log("Ompath topic maintenance API ready; published topics:", result.publishedTopics);
console.log("AI preflight passed: Groq drafting and independent Gemini review are responding.");
