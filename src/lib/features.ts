// Which features are free for everyone and which are Pro. While subscriptions are off (Admin > Payments) every feature is free.
// When they are on, the admin can flip any feature in Admin > Site manager > Features.
import { subscriptionsOn, useSubscriptionMode } from "@/lib/subscriptionMode";
import { useSiteConfig, type SiteConfig } from "@/lib/siteConfig";

export type Tier = "free" | "pro";
export interface Feature { key: string; label: string; blurb: string; defaultTier: Tier }

export const FEATURES: Feature[] = [
  { key: "deepNotes", label: "Deep exam notes", blurb: "The advanced exam layer on each topic: bedside examination, test interpretation, management ladders, viva answers, MCQs and clinical cases.", defaultTier: "pro" },
  { key: "unlimitedAi", label: "Unlimited AI questions", blurb: "Ask Ompath AI questions and get explanations without a subscription limit.", defaultTier: "pro" },
  { key: "unlimitedPictures", label: "Unlimited picture questions", blurb: "Practise anatomy, histology and embryology spot questions with pictures.", defaultTier: "pro" },
  { key: "longQuiz", label: "Practice quizzes of more than 10 questions", blurb: "\"Give me 30 MCQs on physiology\": built from the site's own questions, answers hidden until you submit.", defaultTier: "pro" },
  { key: "aiFlashcards", label: "Flashcards from any note", blurb: "Generate and save revision flashcards from a topic or study article.", defaultTier: "pro" },
  { key: "aiMcqs", label: "MCQ sets from any note", blurb: "Generate exam-style multiple-choice questions from a topic or study article.", defaultTier: "pro" },
  { key: "aiEssayPractice", label: "Essay practice from any note", blurb: "Generate structured essay questions, marking points and model answers from a study page.", defaultTier: "pro" },
  { key: "essays", label: "Essay and short-answer practice", blurb: "Essay and SAQ questions with the model answer hidden until you tap.", defaultTier: "free" },
  { key: "fullPaper", label: "Full past papers in the AI", blurb: "Ask for a paper and read it in a pop-up, with the first part visible and the rest on tap.", defaultTier: "free" },
  { key: "studyPlanSave", label: "Save study plans and add them to a calendar", blurb: "Create, save and export study plans to your phone calendar.", defaultTier: "pro" },
  { key: "reminders", label: "Reminders", blurb: "\"Remind me to revise cardiology tomorrow at 6 pm\": an alert on the site and a calendar entry on the phone.", defaultTier: "pro" },
  { key: "review", label: "Review: weak topics, bookmarks and progress", blurb: "Review weak topics, bookmarks, progress and suggested next steps.", defaultTier: "pro" },
];

export const tierOf = (key: string, cfg: Pick<SiteConfig, "proFeatures">): Tier =>
  !subscriptionsOn() ? "free" : cfg.proFeatures?.[key] ?? FEATURES.find((f) => f.key === key)?.defaultTier ?? "free";

/** True when this person may use the feature: it is free for everyone, or they are Pro (a subscriber or an admin). */
export const featureAllowed = (key: string, cfg: Pick<SiteConfig, "proFeatures">, isPro: boolean): boolean => tierOf(key, cfg) === "free" || isPro;

export function useFeatures(isPro: boolean) {
  const cfg = useSiteConfig();
  useSubscriptionMode();
  return {
    can: (key: string) => featureAllowed(key, cfg, isPro),
    /** Pro-only right now (so the UI can show a small "Pro" tag). */
    isProOnly: (key: string) => tierOf(key, cfg) === "pro",
  };
}
