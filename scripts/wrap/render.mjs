// Makes the yearly Wrap film from src/data/wraps.json: public/wrap/<year>.mp4 (upright, for phones and statuses), <year>-wide.mp4 (for YouTube) and their covers.
// node scripts/wrap/render.mjs 2026            the films
// node scripts/wrap/render.mjs 2026 --stills   only pictures of some moments, to look at
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import http from "node:http"; import { spawn, spawnSync } from "node:child_process"; import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || "playwright-core");
const root = path.resolve(import.meta.dirname, "../.."), year = Number(process.argv[2]), stills = process.argv.includes("--stills");
const d = JSON.parse(fs.readFileSync(path.join(root, "src/data/wraps.json"), "utf8")).find((w) => w.year === year);
if (!d) throw new Error(`No figures for ${year} in src/data/wraps.json`);
const out = process.env.WRAP_OUT || path.join(root, "public/wrap"), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wrap-")), ff = process.env.FFMPEG || "ffmpeg", FPS = 30;
fs.mkdirSync(out, { recursive: true });
const server = http.createServer((q, r) => { const u = new URL(q.url, "http://x").pathname, f = u === "/" ? path.join(import.meta.dirname, "scene.html") : path.join(root, "public", path.normalize(u)); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { "Content-Type": u === "/" ? "text/html" : "image/jpeg" }); r.end(b); }); });
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${server.address().port}`;

/** Our own tune, so no one else's music is used: a soft bass, plucked chords and a brush, 100 beats a minute. */
function music(file) {
  const R = 44100, N = R * d.seconds, L = new Float32Array(N), Q = new Float32Array(N), beat = 0.6, hz = (m) => 440 * 2 ** ((m - 69) / 12);
  const add = (t, len, f, pan = 0) => { const s = Math.floor(t * R); for (let i = 0; i < len * R && s + i < N; i++) { const x = f(i / R); L[s + i] += x * (1 - pan); Q[s + i] += x * (1 + pan); } };
  const chords = [[50, 62, 66, 69, 73], [47, 62, 66, 69, 74], [43, 59, 62, 66, 71], [45, 61, 64, 69, 71]], bars = Math.floor(d.seconds / (beat * 4));
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let b = 0; b < bars; b++) {
    const c = chords[b % 4], t0 = b * beat * 4, last = b >= bars - 2;
    for (const n of c.slice(1)) add(t0, 2.6, (t) => 0.028 * Math.min(1, t * 4) * Math.exp(-t * 0.9) * (Math.sin(6.2832 * hz(n) * t) + 0.4 * Math.sin(6.2832 * hz(n) * 1.003 * t)));
    for (let e = 0; e < 8; e++) { const n = c[1 + ((e * 3 + b) % 4)] + (e % 4 === 3 ? 12 : 0); if (!last || e < 4) add(t0 + e * beat / 2 + (e % 2 ? 0.03 : 0), 0.9, (t) => 0.085 * Math.exp(-t * 6) * (Math.sin(6.2832 * hz(n) * t) + 0.5 * Math.sin(12.566 * hz(n) * t) * Math.exp(-t * 9)), e % 2 ? 0.35 : -0.35); }
    if (b >= 2) for (const k of [0, 1.5, 2.5]) add(t0 + k * beat, 0.7, (t) => 0.2 * Math.min(1, t * 90) * Math.exp(-t * 4) * Math.sin(6.2832 * hz(c[0] - 12) * t + 0.6 * Math.sin(6.2832 * hz(c[0]) * t)));
    if (b >= 2 && !last) for (let k = 0; k < 4; k++) {
      if (k % 2 === 0) add(t0 + k * beat, 0.3, (t) => 0.42 * Math.exp(-t * 14) * Math.sin(6.2832 * (48 * t + 5 * (1 - Math.exp(-t * 30)))));
      else add(t0 + k * beat, 0.16, (t) => 0.075 * Math.exp(-t * 26) * rnd());
      add(t0 + (k + 0.5) * beat, 0.05, (t) => 0.03 * Math.exp(-t * 90) * rnd(), 0.25);
    }
  }
  const b = Buffer.alloc(44 + N * 4); b.write("RIFF", 0); b.writeUInt32LE(36 + N * 4, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(R, 24); b.writeUInt32LE(R * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) { const g = 1.5 * Math.min(1, i / R / 0.05, (N - i) / R / 2.2); b.writeInt16LE(Math.round(Math.tanh(L[i] * g) * 32000), 44 + i * 4); b.writeInt16LE(Math.round(Math.tanh(Q[i] * g) * 32000), 46 + i * 4); }
  fs.writeFileSync(file, b);
}

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });
const open = async (W, H) => { const p = await browser.newPage({ viewport: { width: W, height: H } }); await p.goto(base); await p.evaluate(([x, w, h]) => { window.BASE = ""; return window.build(x, w, h); }, [d, W, H]); return p; };
const shapes = [["", 1080, 1920], ["-wide", 1920, 1080]];
if (stills) {
  for (const [n, W, H] of shapes) { const p = await open(W, H); for (const t of [3.5, 9.5, 16.5, 23.8, 30.3, 35, 42.3, 47]) { await p.evaluate((x) => window.seek(x), t); await p.screenshot({ path: path.join(out, `still${n}-${String(t).padStart(4, "0")}.png`) }); } }
} else {
  const wav = path.join(tmp, "tune.wav"); music(wav);
  const total = d.seconds * FPS, PARTS = Number(process.env.WRAP_PARTS || 3);
  for (const [n, W, H] of shapes) {
    const files = await Promise.all(Array.from({ length: PARTS }, async (_, k) => {
      const p = await open(W, H), file = path.join(tmp, `p${n}${k}.mp4`), from = Math.floor(total * k / PARTS), to = Math.floor(total * (k + 1) / PARTS);
      const enc = spawn(ff, ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", FPS, "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", file].map(String), { stdio: ["pipe", "inherit", "inherit"] });
      const ended = new Promise((ok, no) => enc.on("close", (c) => (c ? no(new Error("encoder " + c)) : ok())));
      for (let f = from; f < to; f++) { await p.evaluate((x) => window.seek(x), f / FPS); const b = await p.screenshot({ type: "jpeg", quality: 93 }); if (!enc.stdin.write(b)) await new Promise((ok) => enc.stdin.once("drain", ok)); }
      enc.stdin.end(); await ended;
      if (k === 0) { await p.evaluate(() => window.seek(3.5)); await p.screenshot({ type: "jpeg", quality: 82, path: path.join(out, `${year}${n}.jpg`) }); }
      await p.close(); return file;
    }));
    const list = path.join(tmp, `l${n}.txt`); fs.writeFileSync(list, files.map((f) => `file '${f.replace(/\\/g, "/")}'`).join("\n"));
    const r = spawnSync(ff, ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-i", wav, "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", path.join(out, `${year}${n}.mp4`)], { stdio: "inherit" });
    if (r.status) throw new Error("joining failed");
  }
}
await browser.close(); server.close(); fs.rmSync(tmp, { recursive: true, force: true });
