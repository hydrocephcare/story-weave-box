// The repaired options of topic-page questions are kept in src/data/fairMcqs.json and laid over the page each time it is built.
import fs from "node:fs";
import crypto from "node:crypto";
import { standsOut } from "../../supabase/functions/_shared/fairMcq.js";
export const FILE = "src/data/fairMcqs.json";
export const fairKey = (q) => crypto.createHash("sha1").update(`${q.q}|${q.o?.[q.a]}`.toLowerCase().replace(/[^a-z0-9|]+/g, " ")).digest("hex").slice(0, 14);
export const readFair = () => { try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { return {}; } };
/** The same questions, with the repaired options where there are any. */
export const withFair = (list, fair) => (Array.isArray(list) ? list : []).map((q) => { const o = standsOut(q.o, q.a) && fair[fairKey(q)]; return Array.isArray(o) && o.length === q.o.length ? { ...q, o } : q; });
