/** Public site address, e.g. https://shipwatch.app. Set NEXT_PUBLIC_SITE_URL when deploying. */
export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");

export const publicPaths = ["/", "/how-it-works", "/checks", "/report/example", "/privacy"];
