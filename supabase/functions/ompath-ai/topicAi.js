// Single source of truth for the Supabase AI gateway and shared application AI routes.
// Keep provider rotation and cross-provider fallback identical across every AI task.
export {
  kindOf,
  cleanChoices,
  buildPrompt,
  sanitizePage,
  askGrokModel,
  remoteProviderCall,
  askModel,
  askGroqModel,
  askGeminiModel,
  generateGroqTopicPage,
  generateReviewedTopicPage,
  generateTopicPage,
  generateWithFallback,
  buildDeepPrompt,
  sanitizeDeep,
  generateDeepNotes,
  generateDeepWithFallback,
  extractJson,
  topicAiCore,
} from "../_shared/topicAi.js";
