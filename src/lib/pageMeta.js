// What search engines are told about every fixed page, which addresses exist at all,
// and how listing and guide titles are written. Used by the crawler renderer (api/og-meta.ts).
import { withSuffix, truncate, truncateDescription, SITE_NAME } from "./seo.js";

const HUBS = ["/", "/browse", "/locations", "/escorts", "/services", "/blog"];
const LOCATION_LINKS = ["/escorts/nairobi", "/escorts/mombasa", "/escorts/nakuru", "/escorts/kisumu", "/escorts/eldoret"];

/** `text`: the main points a reader sees on that page, for search engines, which get this instead of the app. Keep it true to the page. */
const page = (title, description, links = HUBS, text = [], suffix = false) => ({
  title: suffix ? withSuffix(title) : truncate(title, 60),
  description: truncateDescription(description),
  links,
  text,
});

export const PAGE_META = {
  "/": page(
    "Kenya Escorts & Call Girls – Verified Listings",
    "Browse verified Kenya escorts and call girls in Nairobi, Mombasa, Nakuru, Kisumu and 40+ towns. Photos, services, rates and direct contact, updated daily.",
    ["/browse", "/locations", "/services", "/blog", ...LOCATION_LINKS],
    [
      "Escorts Hot is a Kenya-wide adult companionship directory. Every county and town we cover has its own page, and every page can be browsed by area or by service.",
      "Start with a town, filter by the service you want, then contact the companion directly. No booking fee, no middleman.",
      "Nairobi and Mombasa carry the most live profiles, with Westlands, Kilimani, Kileleshwa, Karen, Nyali and Bamburi broken out as their own pages.",
    ],
    true,
  ),
  "/browse": page(
    "Browse All Kenya Escorts & Call Girls",
    "Every live escort and call girl profile in Kenya on one page, newest first. Filter by town, service and rate.",
    ["/", "/locations", "/services", "/escorts"],
    [
      "The complete live index, newest profiles first, across every town we cover.",
      "Filters narrow by town, by service and by rate band. Each profile carries photos, listed services and a direct contact number.",
    ],
    true,
  ),
  "/locations": page(
    "Kenya Escort Locations – All Counties & Towns",
    "Every county and town on Escorts Hot in one list. Browse escorts and call girls by location across Kenya, county by county.",
    ["/", "/browse", "/escorts", "/services", ...LOCATION_LINKS],
    [
      "Pick a county, then a town. Suburbs and estates sit under their city rather than in this list.",
      "Counties with live listings are listed first. A county page shows its towns and every profile in them.",
    ],
  ),
  "/escorts": page(
    "Escorts in Kenya by Town – County Directory",
    "Browse Kenya escorts and call girls town by town. Every county on Escorts Hot, with live listings and local profiles.",
    ["/locations", "/browse", "/services", ...LOCATION_LINKS],
    [
      "A county-first index of every town we cover. Each county page lists its towns and the live profiles in them.",
      "Nairobi County and Mombasa County carry the deepest coverage, with suburb-level pages for the main estates.",
    ],
  ),
  "/services": page(
    "Escort Services in Kenya – Massage, GFE, Overnight",
    "Browse escorts by service in Kenya: erotic massage, girlfriend experience, overnight, outcall and more, town by town.",
    ["/", "/browse", "/locations", "/escorts"],
    [
      "Services are indexed per town, so you see who actually offers what where.",
      "Each service page lists the towns with live providers, then the profiles themselves.",
    ],
  ),
  "/blog": page(
    "Kenya Escort Guides – City Guides & Advice",
    "Guides to Kenya's escort scene: area guides for Nairobi and Mombasa, pricing expectations, and how to book without getting burned.",
    ["/", "/browse", "/locations", "/services"],
    [
      "Longer reads. Which areas to look in, what rates are actually normal, what to check before you call, and how the county-level coverage works.",
      "Nairobi and Mombasa area guides are the most useful starting points for a first booking.",
    ],
  ),
  "/about": page(
    "About Escorts Hot – Kenya Escort Directory",
    "Escorts Hot is an independent Kenya escort directory. Who runs it, how listings are checked, and how to get listed.",
    ["/", "/browse", "/register", "/contact"],
    [
      "Escorts Hot is an independent directory covering all 47 counties. Listings are free to create and are reviewed before they go live.",
      "We take no commission on bookings and we do not broker contact. Rates and availability are between you and the companion.",
    ],
  ),
  "/contact": page(
    "Contact Escorts Hot",
    "Contact the Escorts Hot team about a listing, a correction, a dead number or an advertising enquiry.",
    ["/", "/about", "/register"],
    [
      "Use the form for listing corrections, dead numbers, removals and advertising.",
      "Include the profile URL when reporting a specific listing. Corrections are usually handled within a day.",
    ],
  ),
  "/register": page(
    "List Yourself – Add an Escort Profile",
    "Create a free profile on Escorts Hot and get listed in your town. Photos, services, rates and direct contact, live within a day.",
    ["/", "/login", "/about"],
    [
      "Registration is free. Add a name, your town, the services you offer and at least one photo.",
      "Profiles are reviewed before going live so the directory does not fill up with dead listings.",
    ],
  ),
  "/login": page("Log In – Manage Your Profile", "Log in to edit your Escorts Hot profile, photos, services and rates.", ["/", "/register"]),
  "/logout": page("Logged Out", "You have been logged out of Escorts Hot.", ["/", "/login"]),
  "/my-account": page("My Account", "Manage your Escorts Hot profile, photos and listings.", ["/", "/browse"]),
  "/password-reset": page("Reset Your Password", "Request a password reset link for your Escorts Hot account.", ["/", "/login"]),
  "/terms": page(
    "Terms and Conditions",
    "The terms covering use of Escorts Hot, listing rules, and what the directory does and does not guarantee.",
    ["/", "/privacy", "/about"],
    ["These terms cover use of the directory by visitors and by listed companions, including listing rules and removal."],
  ),
  "/privacy": page(
    "Privacy Policy",
    "How Escorts Hot handles data for visitors and listed companions, including cookies, contact details and photo storage.",
    ["/", "/terms", "/about"],
    ["What is collected, why, how long it is kept, and how to have a listing removed."],
  ),
};

export const PRIVATE_PATHS = [
  "/login",
  "/register",
  "/logout",
  "/my-account",
  "/password-reset",
  "/admin",
  "/search",
  "/preview",
  "/favourites",
];

export function isPrivatePath(path) {
  const clean = (path || "/").split("?")[0].replace(/\/+$/, "") || "/";
  if (PRIVATE_PATHS.includes(clean)) return true;
  return PRIVATE_PATHS.some((p) => clean.startsWith(`${p}/`));
}

const RESERVED_SLUGS = new Set([
  "browse", "locations", "escorts", "services", "blog", "about", "contact", "register",
  "login", "logout", "my-account", "password-reset", "terms", "privacy", "admin", "search", "escort",
]);

export function isReservedSlug(slug) {
  return RESERVED_SLUGS.has(String(slug || "").toLowerCase());
}

export function isKnownPath(path) {
  const clean = (path || "/").split("?")[0].replace(/\/+$/, "") || "/";
  if (PAGE_META[clean]) return true;
  if (isPrivatePath(clean)) return true;
  const parts = clean.split("/").filter(Boolean);
  if (!parts.length) return false;
  if (parts[0] === "escorts") return parts.length === 2 || parts.length === 3;
  if (parts[0] === "services") return parts.length === 2;
  if (parts[0] === "escort") return parts.length === 2;
  if (parts[0] === "blog") return parts.length === 2;
  return false;
}

/** A stored title, cleaned of brand tails and cut at a word. Used for listings and guides. */
export function searchTitle(raw, category, kind = "listing") {
  const clean = String(raw || "")
    .replace(/\s*[|–—]\s*Escorts?\s*Hot\s*$/i, "")
    .replace(/\s*[|–—]\s*Kenya\s*$/i, "")
    .replace(/[*_`>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const fallback = kind === "blog" ? "Kenya escort guide" : "Escort profile";
  const base = clean || fallback;
  const tail = category && kind === "listing" ? ` – ${String(category).trim()} in Kenya` : "";
  return truncate(`${base}${tail}`, 45) + ` | ${SITE_NAME}`;
}

export { HUBS, LOCATION_LINKS };
