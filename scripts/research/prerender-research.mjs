// Writes a real HTML page for every address of the research hub (they are listed in public/research-sitemap.xml), by rendering the very
// component readers see. Without this every one of them reached Google with the same site-wide title and one sentence.
// Called from scripts/library/prerender.mjs.
import os from "node:os";
import { createRequire } from "node:module";
import { build } from "esbuild";

export async function prerenderResearch({ fs, path, root, shell, write, render }) {
  const sitemap = fs.readFileSync(path.join(root, "public/research-sitemap.xml"), "utf8");
  const paths = [...new Set([...sitemap.matchAll(/<loc>https?:\/\/[^/<]+(\/[^<]*)<\/loc>/g)].map((m) => m[1].replace(/\/$/, "")))];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "research-"));
  try {
    const outfile = path.join(dir, "page.cjs");
    await build({
      stdin: {
        contents: `import { renderToStaticMarkup } from "react-dom/server"; import { StaticRouter } from "react-router-dom/server"; import { HelmetProvider } from "react-helmet-async"; import React from "react"; import Hub, { researchPage } from "@/pages/ResearchHub";
          export const page = (p) => ({ ...researchPage(p), html: renderToStaticMarkup(React.createElement(HelmetProvider, { context: {} }, React.createElement(StaticRouter, { location: p }, React.createElement(Hub)))) });`,
        resolveDir: root, loader: "tsx",
      },
      bundle: true, platform: "node", format: "cjs", outfile, logLevel: "error", jsx: "automatic", alias: { "@": path.join(root, "src") },
      loader: { ".png": "dataurl", ".jpg": "dataurl", ".webp": "dataurl", ".svg": "dataurl", ".css": "empty" }, define: { "import.meta.env": "{}", "process.env.NODE_ENV": '"production"' },
    });
    const { page } = createRequire(import.meta.url)(outfile);
    let n = 0;
    for (const p of paths) {
      const { pageTitle, description, html } = page(p);
      const plain = html.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/ (?:class|style|aria-hidden|data-[a-z-]+)="[^"]*"/g, "");
      write(p, render({
        title: `${pageTitle} | OmpathStudy Research Hub`, description: description.slice(0, 300), path: p, image: `/api/note-card?title=${encodeURIComponent(pageTitle.slice(0, 80))}&kind=Research`,
        keywords: [pageTitle, "research methodology", "university students Kenya"], body: shell(plain),
        jsonLd: { "@context": "https://schema.org", "@type": p.includes("/guides/") ? "Article" : "WebPage", name: pageTitle, ...(p.includes("/guides/") ? { headline: pageTitle } : {}), description, url: `https://www.ompathstudy.com${p}`, inLanguage: "en", publisher: { "@type": "Organization", name: "OmpathStudy", url: "https://www.ompathstudy.com" } },
      }), undefined, false);
      n++;
    }
    return n;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
