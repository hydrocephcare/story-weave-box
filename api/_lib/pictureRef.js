// A picture of the register (public/pictures) as an address. The same rule as src/lib/pictures.ts, for the server.
import { MAIN } from "../../src/lib/hosts.js";
export function readPicture(ref) {
  const path = String(ref).slice(2);
  if (/^c:/i.test(ref)) {
    const name = path.split("/").pop() || "", wide = ref[0] === "C";
    return { url: (w = 500) => `https://upload.wikimedia.org/wikipedia/commons/thumb/${path}/${w === 960 && !wide ? 500 : w}px-${name}${/\.svg$/i.test(name) ? ".png" : ""}`, page: `https://commons.wikimedia.org/wiki/File:${name}` };
  }
  if (ref.startsWith("a:")) return { url: () => `${MAIN}/pictures/made/${path}`, page: `${MAIN}/pictures/made/${path}` };
  if (ref.startsWith("s:")) return { url: () => `https://smart.servier.com/wp-content/uploads/${path}`, page: "https://smart.servier.com/" };
  return null;
}
