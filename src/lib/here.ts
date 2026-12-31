import { SITES, siteOfHost, type SiteId } from "@/lib/hosts.js";
import { inApp } from "@/lib/phoneApp";

/** The site this tab is on, or null in the app, on a preview and on a local copy, where every page is in one place. */
export const hereSite: SiteId | null = inApp || typeof window === "undefined" ? null : siteOfHost(window.location.hostname);
/** The section sites are open to everyone and have no sign-in of their own. */
export const openSite = hereSite !== null && hereSite !== "study";
/** The first page of the site this tab is on. */
export const frontPage = hereSite && hereSite !== "study" ? SITES[hereSite].home : "/";
