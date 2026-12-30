// Draws the ready-made share cards into public/share/card: one for each main page (share-pages.json), each kind of page and each subject.
// It needs Python with Pillow, which turns the drawings into small JPEG files.
// Run it after changing a screen in public/share, a card's design or a main page's title: node scripts/seo/draw-share-cards.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import { noteCardTree } from "../../src/lib/noteCard.js";
import { SUBJECT_KINDS, SUBJECT_PICS, pageCard, screenFor } from "../../src/lib/sharePictures.js";

const OUT = "public/share/card";
const RAW = fs.mkdtempSync(path.join(os.tmpdir(), "share-cards-"));
const font = fs.readFileSync("public/fonts/share-700.woff");
const uri = (file) => `data:image/jpeg;base64,${fs.readFileSync(`public${file}`).toString("base64")}`;
async function draw(name, input) {
  const svg = await satori(noteCardTree(input), { width: 1200, height: 630, fonts: [{ name: "sans-serif", data: font, weight: 700, style: "normal" }] });
  const png = new Resvg(svg, { fitTo: { mode: "width", value: 1200 } }).render().asPng();
  fs.writeFileSync(path.join(RAW, `${name}.png`), png);
}
const withScreen = (input) => { const { file, frame } = screenFor(input.kind, input.title); return { ...input, screen: uri(file), frame }; };

fs.mkdirSync(OUT, { recursive: true });
const jobs = [];
for (const page of JSON.parse(fs.readFileSync("scripts/seo/share-pages.json", "utf8"))) {
  const title = page.title.split(" | ")[0], year = (page.unit || "").match(/^Year (\d)$/)?.[1];
  // "Year 4" is already in the title of a year page; elsewhere it is worth a label
  jobs.push([pageCard(page), withScreen({ ...page, title, unit: year ? "" : page.unit, year: year && !/^Year \d/.test(title) ? year : "" })]);
}
const KIND_TITLES = {
  anki: ["Anki", "Anki for medical students"], mcqs: ["MCQs", "MCQs with explanations"], flashcards: ["Flashcards", "Flashcards to revise with"], timetable: ["Timetable", "Class and exam timetables"],
  upload: ["Upload", "Add a past paper"], essays: ["Written questions", "Written questions with answers"], papers: ["Past papers", "Past papers and CATs with answers"], exams: ["Exams", "Timed exams, marked at once"],
  clinical: ["Clinical", "Clinical cases and OSCE practice"], pharmacology: ["Pharmacology", "Drugs, how they work and quizzes"], books: ["Books", "Medical books by subject"], games: ["Games", "Study games with friends"],
  research: ["Research", "Research help for students"], app: ["App", "Ompath Study on your phone"], news: ["Health news", "Health news"], stories: ["Stories", "Medical student stories"],
  topics: ["Topic", "Medical topics, explained"], home: ["Home", "Medical notes, MCQs and past papers"],
};
for (const [name, [kind, title]] of Object.entries(KIND_TITLES)) jobs.push([`kind-${name}`, { ...withScreen({ kind, title }), screen: uri(`/share/${name}.jpg`) }]);
jobs.push(["friend-zone-invite", withScreen({ kind: "Friend Zone", title: "You are invited to play" })], ["friend-zone-result", withScreen({ kind: "Friend Zone", title: "Can you beat this score?" })]);
const label = (s) => s[0].toUpperCase() + s.slice(1);
for (const [, subject] of SUBJECT_PICS) for (const [key, kind] of Object.entries(SUBJECT_KINDS)) {
  const title = { notes: `${label(subject)} notes`, mcqs: `${label(subject)} MCQs`, flashcards: `${label(subject)} flashcards`, topics: label(subject), essays: `${label(subject)} written questions` }[key];
  jobs.push([`${key}-${subject}`, { kind, title, image: uri(`/unit-img/${subject}.jpg`), fit: "cover" }]);
}
// "--only=health-questions" draws only the cards with those words in their name and leaves the others as they are
const only = process.argv.find((x) => x.startsWith("--only="))?.slice(7);
if (only) jobs.splice(0, jobs.length, ...jobs.filter(([name]) => name.includes(only)));
const keep = new Set(jobs.map(([name]) => `${name}.jpg`));
if (!only) for (const file of fs.readdirSync(OUT)) if (!keep.has(file)) fs.unlinkSync(`${OUT}/${file}`);
let next = 0;
await Promise.all([0].map(async () => { while (next < jobs.length) await draw(...jobs[next++]); }));
execFileSync("python", ["-c", "import sys,glob,os\nfrom PIL import Image\nfor f in glob.glob(sys.argv[1]+'/*.png'): Image.open(f).convert('RGB').save(os.path.join(sys.argv[2],os.path.basename(f)[:-4]+'.jpg'),quality=82,optimize=True,progressive=True)", RAW, OUT], { stdio: "inherit" });
fs.rmSync(RAW, { recursive: true });
console.log(`${jobs.length} cards drawn`);
