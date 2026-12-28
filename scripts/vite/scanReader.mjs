import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The reader for scanned papers (Tesseract) is served from this site at /scan-reader/. Its default is an outside file
// server that turns some networks away, and then no scan could be added at all.
const modules = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../node_modules");
export const SCAN_READER_FILES = {
  "worker.min.js": "tesseract.js/dist/worker.min.js",
  "tesseract-core-lstm.wasm.js": "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "tesseract-core-simd-lstm.wasm.js": "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
  "tesseract-core-relaxedsimd-lstm.wasm.js": "tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js",
  "eng.traineddata.gz": "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
};

export function scanReader() {
  return {
    name: "ompath-scan-reader",
    configureServer(server) {
      server.middlewares.use("/scan-reader/", (req, res, next) => {
        const from = SCAN_READER_FILES[decodeURIComponent(String(req.url).split("?")[0]).replace(/^\/+/, "")];
        if (!from) return next();
        res.setHeader("Content-Type", from.endsWith(".js") ? "text/javascript" : "application/octet-stream");
        fs.createReadStream(path.join(modules, from)).pipe(res);
      });
    },
    generateBundle() {
      for (const [name, from] of Object.entries(SCAN_READER_FILES)) this.emitFile({ type: "asset", fileName: `scan-reader/${name}`, source: fs.readFileSync(path.join(modules, from)) });
    },
  };
}
