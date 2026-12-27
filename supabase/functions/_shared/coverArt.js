// Cover illustrations for topics that have no suitable real picture. They are decoration, never teaching material:
// objects and scenes only, because a drawn organ, scan or diagram can be wrong. A second AI looks at each one before it is used.
import { askModel, providerKeys } from "./topicAi.js";

const MODEL = "@cf/black-forest-labs/flux-1-schnell";
const BANNED = /\b(diagram|chart|label|text|word|letter|sign|logo|x-?ray|scan|mri|ct|histolog|cross.?section|organ|skeleton|bone|blood vessel|wound|lesion|rash|naked|nude|breast|genital|child|baby|infant|face|person|people|patient|doctor|nurse|hand)s?\b/i;

/** Turns a topic into one everyday scene of objects, or null when it has no sensible picture. */
export async function coverScene(name, { env, fetchImpl = fetch }) {
  const prompt = `A medical study page is called "${name}". Describe one calm still-life scene for its cover in 12 to 30 words, using only real objects a student would link with this exact topic (medicines, instruments, laboratory glassware, foods, plants, household or ward objects). `
    + "Do not mention people, body parts, organs, scans, diagrams, labels or writing. Reply with the scene only. If the title is not a medical topic, or no object fits it honestly, reply SKIP.";
  const { text } = await askModel(prompt, { env, fetchImpl, timeoutMs: 25000, maxTokens: 120, plain: true, temperature: 0.8, keyRole: "workflow" });
  const scene = String(text || "").replace(/["*\n]+/g, " ").trim();
  if (/\bskip\b/i.test(scene) || scene.length < 25 || scene.length > 320 || BANNED.test(scene)) return null;
  return scene;
}

async function draw(scene, { env, fetchImpl }) {
  const account = String(env.CLOUDFLARE_AI_ACCOUNT_ID || "").trim();
  const token = String(env.CLOUDFLARE_AI_TOKEN || "").trim();
  if (!/^[0-9a-f]{32}$/i.test(account) || !token) return { status: "resting", reason: "not set up" };
  const response = await fetchImpl(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${MODEL}`, {
    method: "POST",
    signal: AbortSignal.timeout(40000),
    headers: { "content-type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ prompt: `${scene} Editorial still-life photograph, soft natural light, muted teal and warm neutral colours, shallow depth of field, plain background, no people, no writing.`, steps: 4 }),
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 160);
    console.warn("Cover drawing failed", response.status, detail);
    return { status: response.status === 429 ? "resting" : "refused", reason: detail };
  }
  const image = String((await response.json())?.result?.image || "");
  return image.length > 5000 ? { status: "made", image } : { status: "refused", reason: "no picture came back" };
}

/** Whether the picture is clean and fits the topic. No answer counts as no: an unchecked picture is not used. */
async function looksRight(name, image, { env, fetchImpl }) {
  const ask = `This picture is meant as the cover of a medical study page called "${name}". Answer with JSON {"ok":true|false,"why":"..."}. Say false if it shows any writing or garbled letters, a person or body part, an organ or a medical scan, a deformed or impossible object, anything upsetting, or if it has nothing to do with the topic.`;
  const models = String(env.GEMINI_VISION_MODELS || "gemini-3.5-flash-lite,gemini-3.8-flash").split(",").map((m) => m.trim()).filter(Boolean);
  for (const key of providerKeys(env, "GEMINI")) for (const model of models) {
    try {
      const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        signal: AbortSignal.timeout(20000),
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ parts: [{ text: ask }, { inline_data: { mime_type: "image/jpeg", data: image } }] }], generationConfig: { temperature: 0, responseMimeType: "application/json" } }),
      });
      if (!response.ok) { console.warn("Cover check failed", model, response.status); continue; }
      const text = (await response.json())?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
      const verdict = JSON.parse(text);
      return { ok: verdict.ok === true, why: String(verdict.why || "").slice(0, 160) };
    } catch (error) { console.warn("Cover check failed", model, String(error).slice(0, 100)); }
  }
  return { ok: false, why: "the check could not be done" };
}

export async function makeCover(rawName, { env = {}, fetchImpl = fetch } = {}) {
  const name = String(rawName).replace(/[^\p{L}\p{N} ,()'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  if (name.length < 3) return { status: "refused", reason: "no name" };
  try {
    const scene = await coverScene(name, { env, fetchImpl });
    if (!scene) return { status: "refused", reason: "no honest scene" };
    const drawn = await draw(scene, { env, fetchImpl });
    if (drawn.status !== "made") return drawn;
    const check = await looksRight(name, drawn.image, { env, fetchImpl });
    return check.ok ? { status: "made", image: drawn.image, scene } : { status: "refused", reason: check.why };
  } catch (error) {
    console.warn("Cover failed", name, String(error).slice(0, 120));
    return { status: "refused", reason: "error" };
  }
}
