/** Reads the text out of a file inside the browser. The file itself is never uploaded. */
export const MAX_FILE_BYTES = 40 * 1024 * 1024;
const MAX_OCR_PAGES = 25;
/** Drawing for the screen waits for the screen, and stops when the student looks at another tab. Drawing for print does not. */
const OFF_SCREEN = "print";
/** Dots across a scanned page when its words are read (about 135 to the inch on A4). */
const READ_WIDTH = 1120;

export type Progress = (message: string, fraction?: number) => void;

type Reader = { recognize: (source: never) => Promise<{ data: { text?: string } }>; terminate: () => Promise<unknown> };
/** How many pages of a scan are read side by side: half the processor's cores, so the rest of the site stays quick. */
export const readerCount = (cores = typeof navigator === "undefined" ? 2 : navigator.hardwareConcurrency || 2) => Math.max(1, Math.min(4, Math.floor(cores / 2)));
const MAX_READERS = readerCount();
let readers = 0;
const idle: Reader[] = [];
const waiting: Array<(reader: Reader | null) => void> = [];
let restTimer: ReturnType<typeof setTimeout> | undefined;

/** The reader's own files come from this site (scripts/vite/scanReader.mjs). A dropped connection gets two more tries. */
async function startReader(): Promise<Reader> {
  const { createWorker } = await import("tesseract.js");
  const from = `${location.origin}${import.meta.env.BASE_URL}scan-reader`;
  for (let left = 2; ; left--) {
    try {
      return await new Promise<Reader>((resolve, reject) => {
        // a failed start is told through errorHandler; the promise itself may then never settle
        createWorker("eng", 1, { workerPath: `${from}/worker.min.js`, workerBlobURL: false, corePath: from, langPath: from, errorHandler: reject }).then(async (w) => {
          // papers are dark ink on light paper: looking again for light words on dark doubles the time for nothing
          await w.setParameters({ tessedit_do_invert: "0" } as never);
          resolve(w as unknown as Reader);
        }).catch(reject);
      });
    } catch (error) {
      if (!left) throw error instanceof Error ? error : new Error(String(error));
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

/** Readers are shared by every file in the queue and kept warm between pages, because starting one takes seconds. */
async function takeReader(): Promise<Reader> {
  clearTimeout(restTimer);
  for (;;) {
    const free = idle.pop();
    if (free) return free;
    if (readers < MAX_READERS) {
      readers++;
      try { return await startReader(); }
      catch (error) { readers--; waiting.shift()?.(null); throw error; }
    }
    const next = await new Promise<Reader | null>((resolve) => waiting.push(resolve));
    if (next) return next;
  }
}
function giveBack(reader: Reader) {
  const next = waiting.shift();
  if (next) return next(reader);
  idle.push(reader);
  clearTimeout(restTimer);
  restTimer = setTimeout(() => { for (const r of idle.splice(0)) { readers--; void r.terminate(); } }, 30_000);
}
/** Starts one reader while the student is still picking a file. Not on a data-saving connection: it is about 7 MB the first time. */
export function warmReader() {
  if (readers || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  void takeReader().then(giveBack).catch(() => undefined);
}
async function ocrImage(source: HTMLCanvasElement | Blob): Promise<string> {
  const reader = await takeReader();
  try { return (await reader.recognize(source as never)).data.text || ""; } finally { giveBack(reader); }
}

/** Runs `work` for 1…total, a few at a time, and keeps the answers in page order. */
export async function inParallel<T>(total: number, lanes: number, work: (n: number) => Promise<T>): Promise<T[]> {
  const out: T[] = new Array(total);
  let next = 1;
  await Promise.all(Array.from({ length: Math.min(lanes, total) }, async () => { while (next <= total) { const n = next++; out[n - 1] = await work(n); } }));
  return out;
}

/** The same file is read for its words and again for its page pictures: it is opened once. */
const opened = new WeakMap<File, ReturnType<typeof openPdfFresh>>();
const openPdf = (file: File) => {
  const had = opened.get(file);
  if (had) return had;
  const doc = openPdfFresh(file);
  opened.set(file, doc);
  doc.catch(() => opened.delete(file));
  return doc;
};
export async function closeFile(file: File) {
  const doc = opened.get(file);
  opened.delete(file);
  await doc?.then((d) => d.loadingTask.destroy()).catch(() => undefined);
}
async function openPdfFresh(file: File) {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  return pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
}

async function pdfText(file: File, onProgress?: Progress): Promise<string> {
  const doc = await openPdf(file);
  const pages = await inParallel(Math.min(doc.numPages, 60), 6, async (n) => {
    const content = await (await doc.getPage(n)).getTextContent();
    let line = "", lastY: number | null = null;
    const lines: string[] = [];
    for (const item of content.items as Array<{ str: string; transform: number[] }>) {
      const y = Math.round(item.transform[5]);
      if (lastY !== null && Math.abs(y - lastY) > 3) { lines.push(line.trim()); line = ""; }
      line += item.str + " ";
      lastY = y;
    }
    if (line.trim()) lines.push(line.trim());
    return lines.join("\n");
  });
  const text = pages.join("\n\n");
  // a scanned PDF has pictures, not text: fall back to reading the pictures
  if (text.replace(/\s+/g, "").length >= 120 * Math.min(doc.numPages, 3)) return text;
  return pdfScanText(doc, onProgress);
}

async function pdfScanText(doc: Awaited<ReturnType<typeof openPdf>>, onProgress?: Progress): Promise<string> {
  const total = Math.min(doc.numPages, MAX_OCR_PAGES);
  let read = 0;
  const out = await inParallel(total, MAX_READERS, async (n) => {
      const page = await doc.getPage(n);
      // sized to the page and not to the scanner: some scans are stored as posters, which took ten times as long to read
      const viewport = page.getViewport({ scale: READ_WIDTH / page.getViewport({ scale: 1 }).width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("This browser cannot read scanned pages.");
      await page.render({ canvasContext: context, viewport, intent: OFF_SCREEN } as never).promise;
      const text = await ocrImage(canvas);
      canvas.width = canvas.height = 0;
      onProgress?.("Reading", ++read / total);
      return text;
  });
  return out.join("\n\n");
}

async function imageText(file: File, onProgress?: Progress): Promise<string> {
  onProgress?.("Reading", 0.2);
  // a phone photo has far more dots than the words need
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const text = await ocrImage(canvas);
  canvas.width = canvas.height = 0;
  return text;
}

async function docxText(file: File): Promise<string> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const xml = await zip.file("word/document.xml")?.async("string");
  if (!xml) throw new Error("That Word file could not be read.");
  return xml
    .replace(/<\/w:p>/g, "\n").replace(/<w:tab\/>/g, " ").replace(/<w:br\/>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

export async function extractText(file: File, onProgress?: Progress): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new Error("That file is over 40 MB. Please upload a smaller one.");
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf") || file.type === "application/pdf") return pdfText(file, onProgress);
  if (name.endsWith(".docx")) return docxText(file);
  if (/\.(png|jpe?g|webp|bmp)$/.test(name) || file.type.startsWith("image/")) return imageText(file, onProgress);
  if (name.endsWith(".txt") || name.endsWith(".md") || file.type.startsWith("text/")) return file.text();
  throw new Error("Please upload a PDF, Word (.docx), photo or text file.");
}

/** Wide enough to read small print on a phone when zoomed in. */
const VIEW_WIDTH = 1000;
export const MAX_VIEW_PAGES = 60;
/** What one page may weigh. A 23 MB scan of 10 pages ends up as a few hundred KB. */
const PAGE_BYTES = 70 * 1024;

function stamp(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.save();
  ctx.globalAlpha = 0.09;
  ctx.fillStyle = "#0f766e";
  ctx.font = `bold ${Math.round(canvas.width / 9)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(-Math.PI / 6);
  ctx.fillText("OmpathStudy", 0, 0);
  ctx.restore();
  // the strip sits under the page, never over its last line
  const strip = Math.round(canvas.width * 0.036);
  ctx.fillStyle = "#0f766e";
  ctx.fillRect(0, canvas.height - strip, canvas.width, strip);
  ctx.fillStyle = "#fff";
  ctx.font = `bold ${Math.round(strip * 0.52)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("ompathstudy.com · free past papers", canvas.width / 2, canvas.height - strip * 0.32);
}

type Encode = (type: string, quality: number) => Promise<Blob | null>;
/** Good quality if it fits the page budget, small if not: two tries at most, because each takes a third of a second. Safari cannot write WebP, so it gives JPEG. */
export async function squeeze(encode: Encode, budget = PAGE_BYTES): Promise<Blob | null> {
  let best: Blob | null = null;
  for (const quality of [0.55, 0.24]) {
    let blob = await encode("image/webp", quality);
    if (blob?.type !== "image/webp") blob = await encode("image/jpeg", quality);
    if (!blob || !/^image\/(webp|jpeg)$/.test(blob.type)) return null;
    best = blob;
    if (blob.size <= budget) break;
  }
  return best;
}
const asDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });

const isPdf = (file: File) => file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf";
const isPicture = (file: File) => /\.(png|jpe?g|webp|bmp)$/i.test(file.name) || file.type.startsWith("image/");

function sheet(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width); canvas.height = Math.ceil(height) + Math.round(Math.ceil(width) * 0.036);
  const ctx = canvas.getContext("2d");
  if (ctx) { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  return { canvas, ctx };
}
async function finish(canvas: HTMLCanvasElement) {
  stamp(canvas);
  // toBlob squeezes beside the page, so the site stays quick
  const blob = await squeeze((type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality)));
  canvas.width = canvas.height = 0;
  return blob ? asDataUrl(blob) : "";
}

/**
 * Goes through the file, three pages side by side, and hands over a small, watermarked picture of each (never the original file).
 * A photo counts as one page. Word and text files have no pages to picture. Returns how many pages the file has.
 */
export async function eachPageImage(file: File, take: (n: number, total: number, image: string) => Promise<void>, from = 1): Promise<number> {
  if (isPdf(file)) {
    const doc = await openPdf(file);
    const last = Math.min(doc.numPages, MAX_VIEW_PAGES);
    await inParallel(Math.max(0, last - from + 1), 3, async (i) => {
      const n = from + i - 1;
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: VIEW_WIDTH / page.getViewport({ scale: 1 }).width });
      const { canvas, ctx } = sheet(viewport.width, viewport.height);
      if (!ctx) return;
      await page.render({ canvasContext: ctx, viewport, intent: OFF_SCREEN } as never).promise;
      const image = await finish(canvas);
      if (image) await take(n, doc.numPages, image);
    });
    return doc.numPages;
  }
  if (!isPicture(file)) return 0;
  if (from > 1) return 1;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, VIEW_WIDTH / bitmap.width);
  const { canvas, ctx } = sheet(bitmap.width * scale, bitmap.height * scale);
  ctx?.drawImage(bitmap, 0, 0, bitmap.width * scale, bitmap.height * scale);
  const image = await finish(canvas);
  if (image) await take(1, 1, image);
  return 1;
}
