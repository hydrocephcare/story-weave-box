/** A photo made ready to be read: turned the right way, not bigger than needed, with the parts that the reader covered painted over before it leaves the phone. */
export type Cover = { x: number; y: number; w: number; h: number };
const LONG = 2000;
export async function openPhoto(file: File): Promise<HTMLCanvasElement> {
  if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) throw new Error("Choose a photo or a picture file.");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw new Error("This picture cannot be opened here. Take a photo of it, or save it as JPG."); });
  const k = Math.min(1, LONG / Math.max(bitmap.width, bitmap.height)), c = document.createElement("canvas");
  c.width = Math.round(bitmap.width * k); c.height = Math.round(bitmap.height * k);
  c.getContext("2d")!.drawImage(bitmap, 0, 0, c.width, c.height); bitmap.close();
  return c;
}
export function turned(from: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = from.height; c.height = from.width;
  const g = c.getContext("2d")!; g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(from, 0, 0);
  return c;
}
/** The covers turn with the photo. */
export const turnCover = (b: Cover): Cover => ({ x: 1 - b.y - b.h, y: b.x, w: b.h, h: b.w });
export function readyToSend(from: HTMLCanvasElement, covers: Cover[]): string {
  const c = document.createElement("canvas"); c.width = from.width; c.height = from.height;
  const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(from, 0, 0); g.fillStyle = "#111";
  for (const b of covers) g.fillRect(b.x * c.width, b.y * c.height, b.w * c.width, b.h * c.height);
  for (const q of [0.86, 0.7, 0.5]) { const d = c.toDataURL("image/jpeg", q); if (d.length < 4_000_000) return d.slice(d.indexOf(",") + 1); }
  throw new Error("That photo is too big. Take it from a little further away.");
}
