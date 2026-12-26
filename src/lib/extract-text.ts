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

const VIEW_WIDTH = 640;
const MAX_VIEW_PAGES = 30;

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
  ctx.fillStyle = "rgba(15,118,110,0.92)";
  ctx.fillRect(0, canvas.height - 26, canvas.width, 26);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 13px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("ompathstudy.com · free past papers", canvas.width / 2, canvas.height - 9);
}

const toWebp = (canvas: HTMLCanvasElement) => {
  stamp(canvas);
  const url = canvas.toDataURL("image/webp", 0.35);
  canvas.width = canvas.height = 0;
  return url.startsWith("data:image/webp") ? url : "";
};

const isPdf = (file: File) => file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf";

/** How many pages the file has (a picture counts as one). */
export async function pdfPageCount(file: File): Promise<number> {
  if (!isPdf(file)) return 1;
  try { return (await openPdf(file)).numPages; } catch { return 1; }
}

/** Small, watermarked copies of just the pages asked for (never the original file). Pictures give their one page. */
export async function renderPageImages(file: File, only?: number[]): Promise<{ n: number; image: string }[]> {
  const name = file.name.toLowerCase();
  const out: { n: number; image: string }[] = [];
  if (isPdf(file)) {
    const doc = await openPdf(file);
    const wanted = (only ?? Array.from({ length: Math.min(doc.numPages, MAX_VIEW_PAGES) }, (_, i) => i + 1)).filter((n) => n >= 1 && n <= doc.numPages);
    for (const n of wanted) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: VIEW_WIDTH / base.width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d");
      if (!context) break;
      context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: context, viewport } as never).promise;
      const url = toWebp(canvas);
      if (url) out.push({ n, image: url });
    }
  } else if (/\.(png|jpe?g|webp|bmp)$/.test(name) || file.type.startsWith("image/")) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, VIEW_WIDTH / bitmap.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const url = toWebp(canvas);
    if (url) out.push({ n: 1, image: url });
  }
  return out;
}
