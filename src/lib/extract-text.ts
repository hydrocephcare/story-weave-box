import JSZip from "jszip";

/** Reads the text out of a file inside the browser. The file itself is never uploaded. */
export const MAX_FILE_BYTES = 40 * 1024 * 1024;
const MAX_OCR_PAGES = 25;

export type Progress = (message: string, fraction?: number) => void;

async function ocrImage(source: HTMLCanvasElement | Blob, worker: Awaited<ReturnType<typeof makeWorker>>): Promise<string> {
  const { data } = await worker.recognize(source as never);
  return data.text || "";
}

async function makeWorker(onProgress?: Progress, label = "Reading the scan") {
  const { createWorker } = await import("tesseract.js");
  return createWorker("eng", 1, {
    logger: (m: { status: string; progress: number }) => { if (m.status === "recognizing text") onProgress?.(label, m.progress); },
  });
}

async function openPdf(file: File) {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  return pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
}

async function pdfText(file: File, onProgress?: Progress): Promise<string> {
  const doc = await openPdf(file);
  const pages: string[] = [];
  const limit = Math.min(doc.numPages, 60);
  for (let n = 1; n <= limit; n++) {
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
    pages.push(lines.join("\n"));
  }
  const text = pages.join("\n\n");
  // a scanned PDF has pictures, not text: fall back to reading the pictures
  if (text.replace(/\s+/g, "").length >= 120 * Math.min(doc.numPages, 3)) return text;
  return pdfScanText(doc, onProgress);
}

async function pdfScanText(doc: Awaited<ReturnType<typeof openPdf>>, onProgress?: Progress): Promise<string> {
  const total = Math.min(doc.numPages, MAX_OCR_PAGES);
  onProgress?.("This looks like a scan. Getting the reader ready…", 0);
  const worker = await makeWorker();
  try {
    const out: string[] = [];
    for (let n = 1; n <= total; n++) {
      onProgress?.(`Reading page ${n} of ${total}…`, (n - 1) / total);
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: 1.8 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("This browser cannot read scanned pages.");
      await page.render({ canvasContext: context, viewport } as never).promise;
      out.push(await ocrImage(canvas, worker));
      canvas.width = canvas.height = 0;
    }
    return out.join("\n\n");
  } finally {
    await worker.terminate();
  }
}

async function imageText(file: File, onProgress?: Progress): Promise<string> {
  onProgress?.("Getting the reader ready…", 0);
  const worker = await makeWorker(onProgress, "Reading the photo");
  try { return await ocrImage(file, worker); } finally { await worker.terminate(); }
}

async function docxText(file: File): Promise<string> {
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

/** The heaviest quality that still fits the page budget. Safari cannot write WebP, so it gives JPEG. */
export function squeeze(encode: (type: string, quality: number) => string, budget = PAGE_BYTES): string {
  let best = "";
  for (const quality of [0.6, 0.45, 0.32, 0.22]) {
    let url = encode("image/webp", quality);
    if (!url.startsWith("data:image/webp")) url = encode("image/jpeg", quality);
    if (!/^data:image\/(webp|jpeg)/.test(url)) return "";
    best = url;
    if (url.length * 0.75 <= budget) break;
  }
  return best;
}

const isPdf = (file: File) => file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf";
const isPicture = (file: File) => /\.(png|jpe?g|webp|bmp)$/i.test(file.name) || file.type.startsWith("image/");

function sheet(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width); canvas.height = Math.ceil(height) + Math.round(Math.ceil(width) * 0.036);
  const ctx = canvas.getContext("2d");
  if (ctx) { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  return { canvas, ctx };
}
function finish(canvas: HTMLCanvasElement) {
  stamp(canvas);
  const url = squeeze((type, quality) => canvas.toDataURL(type, quality));
  canvas.width = canvas.height = 0;
  return url;
}

/**
 * Goes through the file page by page and hands over a small, watermarked picture of each (never the original file).
 * A photo counts as one page. Word and text files have no pages to picture. Returns how many pages the file has.
 */
export async function eachPageImage(file: File, take: (n: number, total: number, image: string) => Promise<void>, from = 1): Promise<number> {
  if (isPdf(file)) {
    const doc = await openPdf(file);
    const last = Math.min(doc.numPages, MAX_VIEW_PAGES);
    for (let n = from; n <= last; n++) {
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: VIEW_WIDTH / page.getViewport({ scale: 1 }).width });
      const { canvas, ctx } = sheet(viewport.width, viewport.height);
      if (!ctx) break;
      await page.render({ canvasContext: ctx, viewport } as never).promise;
      const image = finish(canvas);
      if (image) await take(n, doc.numPages, image);
    }
    return doc.numPages;
  }
  if (!isPicture(file)) return 0;
  if (from > 1) return 1;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, VIEW_WIDTH / bitmap.width);
  const { canvas, ctx } = sheet(bitmap.width * scale, bitmap.height * scale);
  ctx?.drawImage(bitmap, 0, 0, bitmap.width * scale, bitmap.height * scale);
  const image = finish(canvas);
  if (image) await take(1, 1, image);
  return 1;
}
