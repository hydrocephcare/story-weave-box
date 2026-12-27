// Asks the site for the year's figures and adds them to src/data/wraps.json. node scripts/wrap/figures.mjs 2027 (runs in the yearly workflow)
import fs from "node:fs";
import { maintenanceRequest } from "../topics/maintenance-client.mjs";
const file = new URL("../../src/data/wraps.json", import.meta.url), year = Number(process.argv[2]);
const topics = JSON.parse(fs.readFileSync(new URL("../../public/topics/index.json", import.meta.url), "utf8")).length;
const w = await maintenanceRequest("wrap-figures", { year });
if (!(w.notes > 0 && w.questions > 0 && w.moments?.length >= 3)) throw new Error("The figures are not complete: " + JSON.stringify(w).slice(0, 300));
const list = JSON.parse(fs.readFileSync(file, "utf8")).filter((x) => x.year !== year);
fs.writeFileSync(file, JSON.stringify([{ ...w, topics, seconds: 48, published: new Date().toISOString().slice(0, 10) }, ...list], null, 2) + "\n");
console.log(JSON.stringify(w));
