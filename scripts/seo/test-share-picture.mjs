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
await fetch("https://upload.wikimedia.org/").catch(() => {}); // Node readies its own internet reader once, before compiling is refused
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
const site = "https://www.ompathstudy.com";
// the site's own files come from this folder, so a missing picture is found here and not after publishing
globalThis.fetch = async (url, o) => {
  const u = new URL(String(url));
  if (u.origin !== site) return realFetch(url, o);
  const file = `public${u.pathname}`;
  if (!fs.existsSync(file)) return new Response("missing", { status: 404 });
  return new Response(fs.readFileSync(file), { headers: { "content-type": file.endsWith(".jpg") ? "image/jpeg" : file.endsWith(".json") ? "application/json" : "font/woff" } });
};

const cards = [
  ["Anki for medical students", "Anki"], ["Medical MCQs with answers", "MCQs"], ["Pharmacology MCQs", "MCQs"], ["Diabetes in Kenya", "Health news"], ["Add a past paper", "Upload"],
  ["Year 4 past papers and CATs", "Past papers"], ["Flashcards", "Flashcards"], ["Timed exams", "Exams"], ["Clinical cases", "Clinical"], ["Medical books by year", "Books"], ["Study games with friends", "Games"],
  ["Research support", "Research"], ["Ompath Study on your phone", "App"], ["Student stories", "Student stories"], ["Year 4 teaching timetable", "Timetable"], ["Written questions", "Written questions"], ["Privacy", "Ompath Study"],
];
const sizes = new Set();
for (const [title, kind] of cards) {
  const r = await onRequestGet({ request: new Request(`${site}/api/note-card?${new URLSearchParams({ title, kind })}`) });
  if (r.status !== 200) { console.error(title, r.status, r.headers.get("x-card-error")); process.exit(1); }
  const png = Buffer.from(await r.arrayBuffer());
  sizes.add(png.length);
  console.log(title, r.status, png.length);
  if (process.argv[2]) fs.writeFileSync(`${process.argv[2]}/${title.replace(/\W/g, "")}.png`, png);
}
process.exit(sizes.size === cards.length ? 0 : 1);
