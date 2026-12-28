// Draws share pictures under Cloudflare's limits: .wasm files arrive ready made, nothing may be compiled while running,
// and there is a worker scope without a page address. Run: node scripts/seo/test-share-picture.mjs [folder to save the pictures in]
import fs from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

registerHooks({
  load(url, context, next) {
    if (!url.endsWith(".wasm")) return next(url, context);
    const file = JSON.stringify(fileURLToPath(url));
    return { format: "module", shortCircuit: true, source: `import fs from "node:fs"; export default globalThis.__ready(fs.readFileSync(${file}));` };
  },
});
const RealModule = WebAssembly.Module, realInstantiate = WebAssembly.instantiate;
globalThis.__ready = (bytes) => new RealModule(bytes);
const { onRequestGet } = await import("../../functions/api/note-card.js");
const refuse = () => { throw new Error("Wasm code generation disallowed by embedder"); };
WebAssembly.compile = refuse;
WebAssembly.Module = new Proxy(RealModule, { construct: refuse });
WebAssembly.instantiate = (m, i) => (m instanceof RealModule ? realInstantiate(m, i) : refuse());
globalThis.WorkerGlobalScope = class {};
globalThis.self = globalThis;
process.type = "renderer"; // the engine then no longer takes this for plain Node
const realFetch = globalThis.fetch;
globalThis.fetch = (url, o) => String(url).includes("/fonts/share-700.woff") ? Promise.resolve(new Response(fs.readFileSync("public/fonts/share-700.woff"))) : realFetch(url, o);

const sizes = new Set();
for (const [title, kind] of [["Anki for medical students", "Anki"], ["Pharmacology MCQs", "MCQs"], ["Diabetes in Kenya", "Health news"], ["Add a past paper", "Upload"]]) {
  const r = await onRequestGet({ request: new Request(`https://www.ompathstudy.com/api/note-card?${new URLSearchParams({ title, kind })}`) });
  if (r.status !== 200) { console.error(kind, r.status, r.headers.get("x-card-error")); process.exit(1); }
  const png = Buffer.from(await r.arrayBuffer());
  sizes.add(png.length);
  console.log(kind, r.status, png.length);
  if (process.argv[2]) fs.writeFileSync(`${process.argv[2]}/${kind.replace(/\W/g, "")}.png`, png);
}
process.exit(sizes.size === 4 ? 0 : 1);
