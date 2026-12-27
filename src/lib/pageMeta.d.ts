export const PAGE_META: Record<string, { title: string; description: string; links: string[]; text: string[] }>;
export const PRIVATE_PATHS: string[];
export function isPrivatePath(path: string): boolean;
export function isKnownPath(path: string): boolean;
export function plainTitle(raw: unknown): string;
export function searchTitle(raw: unknown, category?: unknown, kind?: "note" | "mcqs" | "flashcards" | "essays"): string;
