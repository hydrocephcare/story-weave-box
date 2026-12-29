import { withSuffix } from "./seo.js";

const HUBS = ["/", "/browse", "/locations", "/services", "/blog"];

const page = (title, description, links = HUBS, text = [], suffix = false) => ({
  title: suffix ? withSuffix(title) : title,
  description,
  links,
  text,
});

export const PAGE_META = {
  "/": page(
    "Kenya Escorts & Call Girls – Verified Listings",
    "Browse verified Kenya escorts and call girls in Nairobi, Mombasa, Nakuru, Kisumu and 40+ towns. Photos, services, rates and direct contact, updated daily.",
    ["/browse", "/locations", "/services", "/blog", "/escorts/nairobi", "/escorts/mombasa", "/escorts/nakuru"],
    [
      "Escorts Hot is a Kenya-wide adult companionship directory. Every county and town has its own page, and every page is browsable by area and by service.",
      "Start with a town, filter by the service you want, then contact the companion directly. There is no booking fee and no middleman.",
    ],
    true,
  ),
  "/browse": page(
    "Browse All Kenya Escorts & Call Girls",
    "Every live escort and call girl profile in Kenya on one page, newest first. Filter by town, service and rate.",
    ["/", "/locations", "/services", "/blog"],
    ["The full live index. Newest profiles first, across every town we cover."],
    true,
  ),
  "/locations": page(
    "Kenya Escort Locations – All Counties & Towns",
    "Every county and town on Escorts Hot, in one list. Browse escorts and call girls by location across Kenya.",
    ["/", "/browse", "/services", "/escorts/nairobi", "/escorts/mombasa"],
    ["Pick a county, then a town. Suburbs and estates sit under their city."],
  ),
  "/escorts": page(
    "Escorts in Kenya by Town – County Directory",
    "Browse Kenya escorts and call girls town by town. Every county on Escorts Hot, with live listings and local profiles.",
    ["/locations", "/browse", "/services"],
    ["A county-first index of every town we cover."],
  ),
  "/services": page(
    "Escort Services in Kenya – Massage, GFE, Overnight",
    "Browse escorts by service in Kenya: erotic massage, girlfriend experience, overnight, outcall and more, town by town.",
    ["/", "/browse", "/locations"],
    ["Services are listed per town, so you see who actually offers what where."],
  ),
  "/blog": page(
    "Kenya Escort Guides – City Guides & Advice",
    "Guides to Kenya's escort scene: area guides for Nairobi and Mombasa, pricing expectations, and how to book safely.",
    ["/", "/browse", "/locations"],
    ["Longer reads: which areas to look in, what rates are normal, and what to check before you call."],
  ),
  "/about": page(
    "About Escorts Hot",
    "Escorts Hot is an independent Kenya escort directory. Who we are, how listings work, and how to get listed.",
    ["/", "/browse", "/register"],
  ),
  "/contact": page(
    "Contact Escorts Hot",
    "Contact the Escorts Hot team about a listing, a correction or an advertising enquiry.",
    ["/", "/about", "/register"],
  ),
  "/register": page(
    "List Yourself – Add an Escort Profile",
    "Create a free profile on Escorts Hot and get listed in your town. Photos, services, rates and direct contact.",
    ["/", "/login", "/about"],
  ),
  "/login": page("Log In", "Log in to manage your Escorts Hot profile and listings.", ["/", "/register"]),
  "/my-account": page("My Account", "Manage your Escorts Hot profile.", ["/", "/browse"]),
  "/terms": page("Terms and Conditions", "The terms covering use of Escorts Hot and its listings.", ["/", "/privacy"]),
  "/privacy": page("Privacy Policy", "How Escorts Hot handles data for visitors and listed companions.", ["/", "/terms"]),
};

export const PRIVATE_PATHS = [
  "/login",
  "/register",
  "/my-account",
  "/admin",
  "/search",
  "/logout",
  "/password-reset",
];

export function isPrivatePath(path) {
  const clean = (path || "/").split("?")[0].replace(/\/+$/, "") || "/";
  if (PRIVATE_PATHS.includes(clean)) return true;
  return PRIVATE_PATHS.some((p) => p !== "/" && clean.startsWith(`${p}/`));
}

const RESERVED = new Set([
  "", "browse", "locations", "escorts", "services", "blog", "about", "contact",
  "register", "login", "logout", "my-account", "terms", "privacy", "admin", "search", "escort",
]);

export function isKnownPath(path) {
  const clean = (path || "/").split("?")[0].replace(/\/+$/, "") || "/";
  if (PAGE_META[clean]) return true;
  if (isPrivatePath(clean)) return true;
  const parts = clean.split("/").filter(Boolean);
  if (!parts.length) return false;
  if (parts[0] === "escorts" && parts.length === 2) return true;
  if (parts[0] === "escorts" && parts.length === 3) return true;
  if (parts[0] === "services" && parts.length === 2) return true;
  if (parts[0] === "escort" && parts.length === 2) return true;
  if (parts[0] === "blog" && parts.length === 2) return true;
  return false;
}

export function isReservedSlug(slug) {
  return RESERVED.has(String(slug || "").toLowerCase());
}
