/**
 * A study year kept on the phone (IndexedDB, so clearing old page files never removes it). The pages ask here when the internet does not answer.
 */
export type SavedKind = "articles" | "mcq_sets" | "flashcard_sets";
type Row = Record<string, any> & { id: string; title?: string; slug?: string | null };
export type SavedInfo = { year: number; at: number; articles: number; mcq_sets: number; flashcard_sets: number };
const KINDS: SavedKind[] = ["articles", "mcq_sets", "flashcard_sets"];
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

let opened: Promise<IDBDatabase> | null = null;
const db = () => (opened ??= new Promise<IDBDatabase>((resolve, reject) => {
  if (typeof indexedDB === "undefined") { reject(new Error("no storage")); return; }
  const ask = indexedDB.open("ompath-offline", 1);
  ask.onupgradeneeded = () => ask.result.createObjectStore("kv");
  ask.onsuccess = () => resolve(ask.result);
  ask.onerror = () => { opened = null; reject(ask.error); };
}));
async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const store = (await db()).transaction("kv", mode).objectStore("kv");
  return new Promise((resolve, reject) => { const r = work(store); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
}
export const keep = (key: string, value: unknown) => run("readwrite", (s) => s.put(value, key)).then(() => undefined, () => undefined);
export const recall = <T>(key: string): Promise<T | null> => run<T>("readonly", (s) => s.get(key)).then((v) => v ?? null, () => null);
/** Removes every entry whose name starts with this. */
export const forget = (prefix: string) => run("readwrite", (s) => s.delete(IDBKeyRange.bound(prefix, prefix + "\uffff"))).then(() => undefined, () => undefined);

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k); // older phones have no Object.hasOwn
const slugOf = (t: string) => t.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const bare = (s: string) => s.replace(/-[0-9a-f]{6,12}$/i, "");
/** Every form a link to this row can take: its id, its stored address, the address without the id ending, its title. */
export const linkNames = (r: Row) => [...new Set([r.id, r.slug || "", bare(r.slug || ""), slugOf(r.title || "")].map((x) => x.toLowerCase()).filter(Boolean))];

export async function savedInfo(): Promise<SavedInfo | null> { return recall<SavedInfo>("info"); }

export async function findSaved<T = Row>(kind: SavedKind, link: string): Promise<T | null> {
  const index = await recall<Record<string, number>>(`index:${kind}`);
  if (!index) return null;
  let key = link; try { key = decodeURIComponent(link); } catch { /* use it as it is */ }
  key = key.trim().toLowerCase();
  const id = UUID.exec(key)?.[0];
  const name = [id, key, bare(key)].find((n) => n && has(index, n));
  if (!name) return null;
  const rows = await recall<Row[]>(`rows:${kind}:${index[name]}`);
  return (rows?.find((r) => linkNames(r).includes(name)) as T | undefined) ?? null;
}

let busy: Promise<SavedInfo> | null = null;
/** Downloads the year piece by piece. The copy already on the phone stays whole until the new one is complete. */
export function saveYear(year: number, progress: (percent: number) => void = () => undefined): Promise<SavedInfo> {
  return (busy ??= (async () => {
    const got: Record<SavedKind, Row[][]> = { articles: [], mcq_sets: [], flashcard_sets: [] };
    for (const [k, kind] of KINDS.entries()) {
      for (let page = 0, more = true; more; page++) {
        const r = await fetch(`/api/offline?year=${year}&kind=${kind}&page=${page}`, { signal: AbortSignal.timeout(60000) });
        if (!r.ok) throw new Error("The download stopped.");
        const body = await r.json() as { rows: Row[]; more: boolean };
        if (!Array.isArray(body.rows)) throw new Error("The download stopped.");
        got[kind].push(body.rows); more = body.more;
        progress(Math.min(98, Math.round(((k + (more ? (page + 1) / (page + 4) : 1)) / KINDS.length) * 100)));
      }
    }
    const count = (kind: SavedKind) => got[kind].reduce((n, p) => n + p.length, 0);
    const info: SavedInfo = { year, at: Date.now(), articles: count("articles"), mcq_sets: count("mcq_sets"), flashcard_sets: count("flashcard_sets") };
    // One transaction: all of it, or (no room, app closed) none of it.
    const tx = (await db()).transaction("kv", "readwrite"), store = tx.objectStore("kv");
    store.delete(IDBKeyRange.bound("rows:", "rows:\uffff"));
    for (const kind of KINDS) {
      const index: Record<string, number> = {};
      got[kind].forEach((rows, page) => { store.put(rows, `rows:${kind}:${page}`); for (const r of rows) for (const n of linkNames(r)) if (!has(index, n)) index[n] = page; });
      store.put(index, `index:${kind}`);
    }
    store.put(info, "info");
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onabort = tx.onerror = () => reject(tx.error ?? new Error("No room on the phone.")); });
    progress(100);
    window.dispatchEvent(new Event("ompath:saved-year"));
    return info;
  })().finally(() => { busy = null; }));
}

/** Whether our own site answers. A phone can say it is online on a network that passes nothing. */
export const reachable = () => fetch(`/robots.txt?t=${Date.now()}`, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(6000) }).then((r) => r.ok, () => false);

/** The live version, or the one on the phone when the internet does not answer. A page that was taken down stays down. */
export async function orSaved<T>(kind: SavedKind, link: string, live: () => Promise<T | null>, shape: (row: any) => T | null = (r) => r as T): Promise<T | null> {
  const saved = async () => { const r = await findSaved(kind, link); return r ? shape(r) : null; };
  if (navigator.onLine === false) { const s = await saved(); if (s) return s; }
  try {
    const got = await live();
    if (got) return got;
  } catch (error) {
    const s = await saved();
    if (s) return s;
    throw error;
  }
  const s = await saved();
  return s && !(await reachable()) ? s : null;
}
