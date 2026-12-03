export interface TopicPageAssessment {
  ok: boolean;
  issues: string[];
  metrics: { teachingWords: number; sections: number; weakSections: number; examPrompts: number; faqs: number; mcqs: number; saqs: number; essays: number };
}
export function assessTopicPage(page: unknown): TopicPageAssessment;
export function isComprehensiveTopicPage(page: unknown): boolean;
