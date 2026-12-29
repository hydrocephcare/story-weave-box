import fs from "node:fs";

const read = (path) => fs.readFileSync(path, "utf8");
const seo = read("src/lib/seo.ts");
const seoCompat = read("src/lib/seo.js");
const pageMeta = read("src/lib/pageMeta.js");
const crawlerMeta = read("api/og-meta.ts");

const checks = [
  ["directory SEO uses the configured production origin", /SITE_URL\\s*=\\s*"https:\\/\\/listings\\.kenyaadverts\\.co\\.ke"/.test(seo)],
  ["canonical origin is normalised without a trailing slash", /SITE_URL\\s*=\\s*"https:\\/\\/listings\\.kenyaadverts\\.co\\.ke"\\s*;/.test(seo) && !/SITE_URL\\s*=\\s*"[^"]+\\/"/.test(seo)],
  ["directory brand and title limits are defined", /SITE_NAME\\s*=\\s*"Escorts Hot"/.test(seo) && /MAX_TITLE\\s*=\\s*60/.test(seo)],
  ["town, suburb, service and listing title pools are present", ["town", "suburb", "service", "listing"].every((kind) => new RegExp(`\\\\b${kind}:\\\\s*\\\\[`).test(seo))],
  ["matching description pools are present", ["town", "suburb", "service", "listing"].every((kind) => new RegExp(`\\\\b${kind}:\\\\s*\\\\[`).test(seo.slice(seo.indexOf("export const DESC_POOLS"))))],
  ["dynamic titles are truncated to the configured maximum", /return truncate\\(title, MAX_TITLE\\)/.test(seo)],
  ["canonical URLs remove query strings and trailing path slashes", /path\\.split\\("\\?"\\)\\[0\\]\\.replace\\(\\/\\\\\\/\\+\\$\\//.test(seo) && /return \`\\$\\{SITE_URL\\}\\$\\{clean\\}\`/.test(seo)],
  ["directory listing and service description helpers are retained", /export function buildListingDescription/.test(seo) && /export function buildServiceDescription/.test(seo)],
  ["public slugs are normalised and UUID fragments are removed", /export function cleanPublicSlug/.test(seo) && /replace\\(\\/\\^\\[0-9a-f\\]/i.test(seo)],
  ["legacy JavaScript SEO imports resolve through a compatibility entry", /export \\* from "\\.\\/seo\\.ts";/.test(seoCompat)],
  ["fixed-page metadata remains in the directory page map", ["/", "/browse", "/locations", "/escorts", "/services", "/blog"].every((path) => pageMeta.includes(`"${path}"`))],
  ["crawler metadata consumes the directory SEO helpers", ["buildTitle", "buildDescription", "buildListingDescription", "buildServiceDescription", "canonical", "keywords"].every((name) => crawlerMeta.includes(name))],
];

function importedNames(source) {
  const names = [];
  const pattern = /import\\s*\\{([^}]+)\\}\\s*from\\s*["'][^"']*seo\\.js["']/g;
  for (const match of source.matchAll(pattern)) {
    for (const item of match[1].split(",")) {
      const name = item.trim().replace(/^type\\s+/, "").split(/\\s+as\\s+/)[0].trim();
      if (name) names.push(name);
    }
  }
  return names;
}

const exportedNames = new Set(
  [...seo.matchAll(/export\\s+(?:async\\s+)?(?:function|const|let|class|type|interface)\\s+(\\w+)/g)].map((match) => match[1]),
);
const imports = [...importedNames(pageMeta), ...importedNames(crawlerMeta)];
const missing = [...new Set(imports.filter((name) => !exportedNames.has(name)))];
checks.push(["all named imports used by page metadata and crawler metadata are exported", missing.length === 0]);

let failed = false;
for (const [label, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failed = true;
}
if (missing.length) console.error("Missing SEO exports:", missing.join(", "));
if (failed) process.exit(1);
