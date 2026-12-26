// A durable upload queue for contributed papers. Files are kept in IndexedDB, so a refresh, a closed tab or a dropped
// connection never loses them: the queue simply carries on from the start of the interrupted file when the site is opened again.
import { extractText, pdfPageCount, renderPageImages } from "@/lib/extract-text";
import { figurePages } from "@/lib/figure-pages";

export type JobState = "queued" | "working" | "uploaded" | "duplicate" | "declined" | "canceled" | "error";
export interface Job {
  id: string; name: string; size: number; university: string; state: JobState; fraction: number; stage: string;
  addedAt: number; slug?: string; token?: string; title?: string; message?: string; blob?: Blob | null;
}

const DB = "ompath-uploads", STORE = "jobs";
let dbPromise: Promise<IDBDatabase> | null = null;
const open = () => (dbPromise ||= new Promise<IDBDatabase>((resolve, reject) => {
  const req = indexedDB.open(DB, 1);
  req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
}));
const tx = async <T,>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>) => {
  const db = await open();
  return new Promise<T>((resolve, reject) => { const r = run(db.transaction(STORE, mode).objectStore(STORE)); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
};

let jobs: Job[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
export const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const getJobs = () => jobs;
const save = (job: Job) => { void tx("readwrite", (s) => s.put(job)).catch(() => undefined); };
const patch = (job: Job, change: Partial<Job>) => { Object.assign(job, change); jobs = [...jobs]; emit(); save(job); };

const aborters = new Map<string, AbortController>();
let loaded = false;

export async function initQueue() {
  if (loaded) { void pump(); return; }
  loaded = true;
  try {
    const all = await tx<Job[]>("readonly", (s) => s.getAll() as IDBRequest<Job[]>);
    jobs = all.sort((a, b) => b.addedAt - a.addedAt);
    // anything that was mid-way when the page closed starts again from its saved file
    for (const j of jobs) if (j.state === "working") { j.state = "queued"; j.fraction = 0; j.stage = "Waiting"; }
  } catch { jobs = []; }
  emit();
  window.addEventListener("online", () => { for (const j of jobs) if (j.state === "error" && j.blob) { j.state = "queued"; j.stage = "Waiting"; } jobs = [...jobs]; emit(); void pump(); });
  void pump();
}

export async function addFiles(files: File[], university: string) {
  await initQueue();
  for (const file of files) {
    const job: Job = { id: crypto.randomUUID(), name: file.name, size: file.size, university, state: "queued", fraction: 0, stage: "Waiting", addedAt: Date.now(), blob: file };
    jobs = [job, ...jobs]; save(job);
  }
  emit(); void pump();
}

export function cancelJob(id: string) {
  const job = jobs.find((j) => j.id === id); if (!job) return;
  aborters.get(id)?.abort();
  if (job.state === "queued" || job.state === "working") patch(job, { state: "canceled", stage: "Canceled", blob: null });
}
export function retryJob(id: string) {
  const job = jobs.find((j) => j.id === id); if (!job || !job.blob) return;
  patch(job, { state: "queued", fraction: 0, stage: "Waiting", message: undefined }); void pump();
}
export async function removeJob(id: string) {
  jobs = jobs.filter((j) => j.id !== id); emit(); await tx("readwrite", (s) => s.delete(id)).catch(() => undefined);
}

async function post(body: unknown, signal: AbortSignal, tries = 4): Promise<Response> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try { return await fetch("/api/contribute", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal }); }
    catch (e) { if (signal.aborted) throw e; last = e; await new Promise((r) => setTimeout(r, 1500 * (i + 1))); }
  }
  throw last instanceof Error ? last : new Error("The connection dropped. We will keep trying.");
}

async function keepFigurePages(file: File, text: string, slug: string, token: string) {
  try {
    const total = await pdfPageCount(file);
    const wanted = figurePages(text, total);
    if (!wanted.length) return;
    const shots = await renderPageImages(file, wanted);
    await Promise.all(shots.map((s) => fetch("/api/contribute", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "page", slug, token, n: s.n, total, image: s.image }) }).catch(() => undefined)));
  } catch { /* the figures are a bonus; the paper is already saved */ }
}

async function run(job: Job) {
  const ctl = new AbortController(); aborters.set(job.id, ctl);
  const file = new File([job.blob as Blob], job.name);
  try {
    patch(job, { state: "working", fraction: 0.02, stage: "Uploading" });
    const text = await extractText(file, (_s, f) => patch(job, { fraction: 0.05 + (f ?? 0) * 0.6 }));
    if (ctl.signal.aborted) return;
    patch(job, { fraction: 0.7 });
    const res = await post({ text, fileName: job.name, university: job.university }, ctl.signal);
    const data = await res.json().catch(() => ({}));
    if (res.status === 409) return patch(job, { state: "duplicate", fraction: 1, stage: "Already on the site", message: data.error, slug: data.existing?.slug, title: data.existing?.title, blob: null });
    if (res.status !== 201) return patch(job, { state: "declined", stage: "Not accepted", message: data.error || "We could not add that file.", blob: null });
    patch(job, { slug: data.slug, token: data.pageToken, title: data.title, fraction: 0.75 });
    patch(job, { state: "uploaded", fraction: 1, stage: "Uploaded", blob: null });
    // the clean version is built in the background; nothing here waits for it
    void fetch("/api/contribute", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "tidy", slug: data.slug }) }).catch(() => undefined);
    // only the pages that carry a figure are kept, sent after the paper is already done
    void keepFigurePages(file, text, data.slug, data.pageToken);
  } catch (error) {
    if (ctl.signal.aborted) return;
    patch(job, { state: "error", stage: "Paused", message: error instanceof Error ? error.message : "Something went wrong. Tap retry." });
  } finally { aborters.delete(job.id); }
}

const LANES = 3;
let active = 0;
function pump() {
  while (active < LANES) {
    const next = jobs.find((j) => j.state === "queued" && j.blob);
    if (!next) return;
    next.state = "working"; active++;
    void run(next).finally(() => { active--; pump(); });
  }
}

export const myUploads = () => jobs.filter((j) => j.slug && j.state === "uploaded");
