export type SiteId = "study" | "health" | "courses" | "pulse";
export const MAIN: string;
export const SITES: Record<"health" | "courses" | "pulse", { host: string; name: string; home: string; paths: string[] }>;
export function siteOf(path: string): SiteId;
export function siteOfHost(host: string): SiteId | null;
export function addressOf(path: string): string;
export function elsewhere(here: SiteId | null, path: string, search?: string): string | null;
export function rehome(text: string, here?: SiteId): string;
export function onlyHere(xml: string, here: SiteId): string;
