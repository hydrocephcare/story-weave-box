import wraps from "@/data/wraps.json";

export type Wrap = (typeof wraps)[number];
/** Newest first. A new year is added by scripts/wrap/figures.mjs, together with its films. */
export const WRAPS: Wrap[] = [...wraps].sort((a, b) => b.year - a.year);
export const wrapOf = (year?: string | number) => (year ? WRAPS.find((w) => w.year === Number(year)) : WRAPS[0]);
export const film = (year: number, wide = false) => `/wrap/${year}${wide ? "-wide" : ""}.mp4`;
export const cover = (year: number, wide = false) => `/wrap/${year}${wide ? "-wide" : ""}.jpg`;
