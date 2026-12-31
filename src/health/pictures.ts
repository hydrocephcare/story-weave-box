// The pictures of the symptom and condition pages. Each one was looked at and chosen by hand: the pictures of a study topic (slides under the microscope, diagrams) do not suit these pages.
import { useEffect, useState } from "react";

export type HealthPicture = { src: string; srcSet?: string; page: string; caption: string; credit: string };
type Own = Record<string, [file: string, caption: string, credit: string][]>;
let asked: Promise<Own> | null = null;
const load = () => (asked ??= fetch("/pictures/health.json").then((r) => (r.ok ? (r.json() as Promise<Own>) : {})).catch(() => { asked = null; return {}; }));
const at = (file: string, w: number) => `/api/pic?w=${w}&f=${encodeURIComponent(file)}`;

export function useHealthPictures(page: { path: string }): HealthPicture[] {
  const [own, setOwn] = useState<Own | null>(null);
  useEffect(() => { let on = true; void load().then((o) => { if (on) setOwn(o); }); return () => { on = false; }; }, []);
  return (own?.[page.path] ?? []).map(([file, caption, credit]) => ({ src: at(file, 960), srcSet: `${at(file, 500)} 500w, ${at(file, 960)} 960w`, page: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.split("/").pop()!)}`, caption, credit })).slice(0, 3);
}
