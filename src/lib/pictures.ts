// The picture register. Every note, MCQ set, card deck, essay set and topic owns its picture(s), and one file belongs to one item only:
// scripts/pictures/assign.mjs refuses a file that is already used, and src/test/picture-register.test.ts checks it. Pages only read it here.
import { useEffect, useState } from "react";

export type PictureKind = "article" | "topic" | "mcq" | "flashcard" | "essay";
export type Picture = { url: (width?: 250 | 500 | 960) => string; page: string; id: string };
type Register = Record<string, string[]>;

const files = new Map<PictureKind, Promise<Register>>();
const ready = new Map<PictureKind, Register>();
const load = (kind: PictureKind) => {
  let p = files.get(kind);
  if (!p) {
    p = fetch(`/pictures/${kind}.json`).then((r) => (r.ok ? r.json() : {})).then((j: Register) => { ready.set(kind, j); return j; }).catch(() => { files.delete(kind); return {}; });
    files.set(kind, p);
  }
  return p;
};

/** Ids are stored short: the first 12 characters of a database id, or the whole slug of a topic. */
export const pictureKey = (kind: PictureKind, id: string) => (kind === "topic" ? id : id.slice(0, 12));

/** "c:a/ab/Name.jpg" is a Wikimedia Commons file ("C:" when it is wide enough for a hero), "s:2016/10/name.png" a Servier drawing, "a:slug.jpg" an illustration made for the topic. */
export function readPicture(ref: string): Picture | null {
  const path = ref.slice(2);
  if (/^c:/i.test(ref)) {
    const name = path.split("/").pop() ?? "";
    const wide = ref[0] === "C";
    return {
      id: ref,
      url: (w = 500) => `https://upload.wikimedia.org/wikipedia/commons/thumb/${path}/${w === 960 && !wide ? 500 : w}px-${name}${/\.svg$/i.test(name) ? ".png" : ""}`,
      page: `https://commons.wikimedia.org/wiki/File:${name}`,
    };
  }
  if (ref.startsWith("a:")) return { id: ref, url: () => `/pictures/made/${path}`, page: `/pictures/made/${path}` };
  if (ref.startsWith("s:")) return { id: ref, url: () => `https://smart.servier.com/wp-content/uploads/${path}`, page: "https://smart.servier.com/" };
  return null;
}

/** The register of one kind, or null while it loads. */
export function usePictures(kind: PictureKind): ((id: string | null | undefined, slot?: number) => Picture | null) | null {
  const [reg, setReg] = useState<Register | null>(ready.get(kind) ?? null);
  useEffect(() => { let on = true; void load(kind).then((r) => { if (on) setReg(r); }); return () => { on = false; }; }, [kind]);
  if (!reg) return null;
  return (id, slot = 0) => { const ref = id ? reg[pictureKey(kind, id)]?.[slot] : undefined; return ref ? readPicture(ref) : null; };
}

export type PictureCredit = { credit: string; licence: string; caption: string };
export async function pictureCredit(kind: PictureKind, id: string): Promise<PictureCredit[]> {
  try {
    const key = pictureKey(kind, id);
    const r = await fetch(`/pictures/credits/${kind}-${shard(key)}.json`);
    const j = r.ok ? ((await r.json()) as Record<string, [string, string, string][]>) : {};
    return (j[key] ?? []).map(([credit, licence, caption]) => ({ credit, licence, caption }));
  } catch { return []; }
}
/** Credits are split into 16 small files so a page downloads only a little. */
export const shard = (key: string) => { let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 16).toString(16); };

/** The register holds the cover of a topic. Its other pictures are in 16 small files, so that lists of topics do not download them. */
async function moreTopicPictures(slug: string): Promise<string[]> {
  try { const r = await fetch(`/pictures/more/topic-${shard(slug)}.json`); return r.ok ? ((await r.json()) as Register)[slug] ?? [] : []; } catch { return []; }
}

export type OwnPicture = Picture & PictureCredit;
/** Every picture one item owns, with its caption, author and licence: the first is the cover, the others illustrate the text. */
export function useOwnPictures(kind: PictureKind, id: string | null | undefined): OwnPicture[] {
  const [pics, setPics] = useState<OwnPicture[]>([]);
  useEffect(() => {
    let on = true;
    setPics([]);
    if (id) void load(kind).then(async (reg) => {
      const refs = [...(reg[pictureKey(kind, id)] ?? []), ...(kind === "topic" ? await moreTopicPictures(id) : [])];
      if (!refs.length) return;
      const credits = await pictureCredit(kind, id);
      if (on) setPics(refs.flatMap((r, i) => { const p = readPicture(r); return p ? [{ ...p, credit: credits[i]?.credit ?? "", licence: credits[i]?.licence ?? "", caption: credits[i]?.caption ?? "" }] : []; }));
    });
    return () => { on = false; };
  }, [kind, id]);
  return pics;
}
