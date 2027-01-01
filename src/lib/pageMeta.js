import { worldTitle } from "./worldText.js";
// What search engines are told about every fixed page, which addresses exist at all, and how the
// titles of notes and question sets are written. Used by the crawler renderer (api/og-meta.ts).

import { HEALTH_COURSES } from "./courses.js";
import { FIXED as NEXT_PAGES } from "../next/pages.js";
const HUBS = ["/", "/blog", "/mcqs", "/papers", "/topics", "/clinical", "/pharmacology", "/games"];
const CLINICAL = ["/clinical", "/clinical/osce-2019", "/clinical/osce-stations", "/clinical/quiz", "/clinical/findings", "/clinical/stations", "/clinical/counsel", "/clinical/drugs", "/clinical/why", "/clinical/traps", "/clinical/tools"];
/** `text`: the main points a reader sees on that page, for search engines, which get this instead of the app. Keep it true to the page. */
const page = (title, description, links = HUBS, text = []) => ({ title, description, links, text });

export const PAGE_META = {
  "/notes": page("Medical Study Notes by Year and Unit | Ompath Study", "Medical notes arranged by year and unit, from first-year anatomy to final-year clerkships. Free to read, with practice questions beside each topic."),
  "/topics": page("Medical Topics A to Z: Notes and Questions | Ompath Study", "Find any disease, structure or process from A to Z. Each topic page brings together notes, pictures, practice questions and related topics."),
  "/new-notes": page("New Medical Notes Added This Month | Ompath Study", "The newest medical notes on Ompath Study, by year and unit, so you can see what was added since your last visit."),
  "/recent": page("Recently Added Notes, MCQs and Papers | Ompath Study", "The latest medical notes, question sets, flashcards and past papers added to Ompath Study, newest first."),
  "/pharmacology": page("Pharmacology: Drug Cards and Quizzes | Ompath Study", "Learn drugs by class: how each one works, uses, doses, side effects and cautions, with condition guides, cancer drugs and quick quizzes."),
  "/clinical": page("Clinical Cases and OSCE Practice Online | Ompath Study", "Work through ward-round cases, OSCE stations, ECG and imaging, counselling and drug reasoning, with feedback on every decision.", CLINICAL),
  "/clinical/osce-2019": page("OSCE Station Bank with Answers | Ompath Study", "Medical OSCE stations with the case, the figures, the examiner's questions and model answers, ready to practise alone or in a group.", CLINICAL),
  "/clinical/osce-stations": page("OSCE Stations with Model Answers | Ompath Study", "Practise OSCE stations for clinical exams: read the case, answer the examiner's questions, then compare with the model answers.", CLINICAL),
  "/clinical/osce": page("Timed OSCE Circuit for Medical Students | Ompath Study", "Six timed OSCE stations back to back, with marking points at the end of each one. Good practice for clinical exams.", CLINICAL),
  "/clinical/quiz": page("Clinical Reasoning Quiz with Explanations | Ompath Study", "Rapid clinical questions with the reasoning behind each answer, drawn from ward cases across medicine, surgery, obstetrics and paediatrics.", CLINICAL),
  "/clinical/findings": page("Normal or Abnormal? Examination Findings | Ompath Study", "Decide whether an examination finding is normal and report it the way a doctor would. Short practice for bedside and OSCE exams.", CLINICAL),
  "/clinical/stations": page("ECG, X-ray and Imaging Stations | Ompath Study", "Describe, interpret and diagnose from ECGs, X-rays and scans, station by station, with a worked answer for each picture.", CLINICAL),
  "/clinical/counsel": page("Counselling Stations: Bad News and Consent | Ompath Study", "Practise breaking bad news, HIV counselling, consent and suicide risk assessment, with the points an examiner listens for.", CLINICAL),
  "/clinical/drugs": page("Drug Reasoning: Why This Drug? | Ompath Study", "Choose a drug for a real patient, explain why, and say what could go wrong. Clinical pharmacology practice for the wards.", CLINICAL),
  "/clinical/why": page("Why Ladders: From Sign to Physiology | Ompath Study", "Start from a clinical sign and keep asking why until you reach the physiology. A simple way to understand disease in depth.", CLINICAL),
  "/clinical/traps": page("Ward Round Traps and How to Avoid Them | Ompath Study", "The questions and assumptions that catch medical students on ward rounds, each with the correct reasoning.", CLINICAL),
  "/clinical/tools": page("Ward Tools: Calculators and Normal Values | Ompath Study", "Clinical calculators, scores and normal values for students on the wards, together on one page.", CLINICAL),
  "/clinical/consultant": page("Consultant Questions: Rapid Ward Practice | Ompath Study", "Rapid questions of the kind consultants ask on ward rounds, taken from clinical cases, with short model answers.", CLINICAL),
  "/clinical/cards": page("Recall Cards: Signs and Their Causes | Ompath Study", "See a clinical sign and name its causes. Quick recall cards for medical students preparing for clinical exams.", CLINICAL),
  "/clinical/reason": page("Reverse Reasoning: Finding to Diagnosis | Ompath Study", "Work backwards from a clinical finding to the disease that explains it, and learn to defend your diagnosis.", CLINICAL),
  "/books": page("Medical Textbooks by Subject and Year | Ompath Study", "A guide to medical textbooks by subject and year: which to read for an overview, which to study in depth and which to test yourself with."),
  "/games": page("Medical Quiz Games, New Every Day | Ompath Study", "Daily medical quiz games: image spot, true or false, case showdowns and more. Play alone or challenge a friend."),
  "/revision-pack": page("Make a Medical Revision Pack | Ompath Study", "Pick a unit and build a revision pack of notes, questions and past papers you can read on screen or print."),
  "/exam-revision": page("CAT and Exam Revision by Unit | Ompath Study", "Past papers, MCQs and essay questions sorted by CAT, semester and unit, so you can revise for the exam that is coming next.", ["/papers", "/mcqs", "/exams", "/blog", "/revision-pack"]),
  "/imed": page("Internal Medicine Notes and Questions | Ompath Study", "Internal medicine for the junior clerkship: notes by system, practice questions, ECG and clinical cases.", ["/year/4", "/clinical", "/pharmacology", "/topics"]),
  "/course-outlines": page("MBChB Course Outlines by Department | Ompath Study", "Course outlines by department and year, with the topics each unit covers and links to notes and questions on them."),
  "/about-us": page("About Ompath Study: Who We Are | Ompath Study", "Ompath Study is a free revision library built for medical and health students, with notes, questions, past papers and study tools.", ["/", "/contact", "/partners", "/contribute"], ["Ompath Study started as a student's own collection of notes and grew from there. Everything is organised the way a course is: by year, by unit, by topic.", "In medical school the notes are everywhere: some in lecture slides, some in a chat group, some in a photo of a past paper on a friend's phone. Here they are in one place, with the questions next to the notes and the answers explained.", "You can read study notes for each year and unit, look up any disease, structure or process on its own topic page, attempt past papers and question banks, and make flashcards from any page.", "Notes come from lectures, standard textbooks and past papers, rewritten into short, clear pages. This is a study aid, not medical advice."]),
  "/contact": page("Contact Ompath Study", "Send a question, report a mistake in a note or ask for a topic. We read every message.", ["/", "/about-us", "/partners"], ["You can write by email or WhatsApp with feedback, corrections, notes to share or help with your account. To report a mistake, tell us the page and what is wrong. Every page also has a Report an issue button.", "Lecture notes, slides and past papers help everyone. Send them with the unit, the year and the lecturer, and say whether you would like a credit. Only share material you are allowed to share."]),
  "/privacy": page("Privacy Policy | Ompath Study", "What Ompath Study stores about you, why, and how to have it removed, written in plain words.", ["/", "/about-us", "/contact"], ["If you create an account, the site keeps your email address and the profile details you choose to give, and saves your own study progress, bookmarks, flashcards and quiz results. Ompath Study does not sell personal data.", "Site analytics counts totals only, such as page views, visits and broad device types. Searches made on the site are counted as words only, never with who searched, so that missing topics can be written.", "When you use Ompath AI, your question and matching passages from the site are sent to an AI service so it can answer, so do not type personal details into a question.", "You can ask for your account and data to be deleted at any time. Everything here is for education and does not replace a doctor, a lecturer or your hospital's guidelines."]),
  "/partners": page("Partner with Ompath Study", "Universities, student societies, publishers, hospitals and sponsors can work with Ompath Study to support medical students.", ["/", "/about-us", "/contact"], ["Universities and medical schools can give students a free, organised revision library, with notes, MCQs and past papers matched to the course outline.", "Student societies, medical associations and specialty colleges can share notes and question banks with members, or run a joint contest. Authors, lecturers and publishers can reach students with full credit.", "Hospitals, NGOs and health programmes can offer training material for interns, nurses and community health teams that works on a phone. Sponsors can support a contest, a prize or a topic series."]),
  "/contribute": page("Share a Past Paper, Unlock Premium | Ompath Study", "Upload a past paper or CAT, help other medical students revise and unlock premium access free.", ["/papers", "/exam-revision", "/"]),
  "/wrap": page("OmpathStudy Wrap: the Year in Numbers", "How OmpathStudy grew this year, in a short film you can share: the notes, the practice questions, the topics and the day it all started.", ["/news", "/topics", "/blog", "/"]),
  "/news": page("World Health News, Explained | OmpathStudy", "The latest health news from around the world: outbreaks, treatments, prevention and policy, explained in plain language, with sources.", ["/stories", "/topics", "/blog", "/"]),
  ...Object.fromEntries(Object.entries(NEXT_PAGES).map(([path, m]) => [path, page(m.title, m.description, ["/pulse", "/health-days", "/health-groups", "/add-opportunity"])])),
  "/health": page("Health Help: Symptoms, First Aid, Medicines | OmpathStudy", "Check a symptom, follow first aid steps, understand a medicine or a test result, and find the emergency number of your country. Free.", ["/health", "/symptoms", "/first-aid", "/questions", "/medicines", "/get-help"]),
  "/symptoms": page("Symptom Search: What Could It Be? | OmpathStudy", "Write what you feel in your own words and see the likely causes, what tells them apart, how soon you need care and what to ask a doctor.", ["/health", "/conditions", "/first-aid", "/questions", "/medicines", "/get-help"]),
  "/conditions": page("Conditions A to Z: Symptoms and Treatment | OmpathStudy", "Common illnesses from A to Z: the symptoms of each, how it is confirmed and treated, when to see a doctor and what can be mistaken for it.", ["/health", "/symptoms", "/first-aid", "/questions", "/medicines", "/get-help"]),
  "/first-aid": page("First Aid Steps for Emergencies | OmpathStudy", "What to do for choking, burns, bleeding, snake bite, poisoning, a seizure or a person who is not breathing. Short steps for the first minutes.", ["/health", "/symptoms", "/first-aid", "/questions", "/medicines", "/get-help"]),
  "/medicines": page("Medicines A to Z and Interaction Checker | OmpathStudy", "What common medicines are for, their warnings and side effects, and a check of which ones should not be taken together.", ["/health", "/symptoms", "/first-aid", "/questions", "/medicines", "/get-help"]),
  "/health-calculators": page("Health Calculators: BMI, Sugar, Due Date | OmpathStudy", "Work out your BMI, what your blood pressure and blood sugar mean, your due date, fertile days, exercise heart rate and daily energy.", ["/health", "/symptoms", "/first-aid", "/questions", "/medicines", "/get-help"]),
  "/wellbeing": page("Free Depression and Anxiety Check | OmpathStudy", "A private check of mood and worry that is not saved, a calming breathing exercise, and free helplines to talk to someone in your country.", ["/health", "/symptoms", "/first-aid", "/questions", "/medicines", "/get-help"]),
  "/get-help": page("Emergency Numbers by Country, Who to Call | OmpathStudy", "The ambulance and police number of your country, free helplines, how to find care near you, and a student consultant for your questions.", ["/health", "/symptoms", "/first-aid", "/questions", "/medicines", "/get-help"]),
  "/vaccines": page("Child Vaccine Schedule With Dates | OmpathStudy", "The vaccines every child needs and when. Enter the birth date to see the day of each visit, choose your country and add it to your calendar.", ["/health", "/symptoms", "/first-aid", "/questions", "/medicines", "/get-help"]),
  "/ask-a-doctor": page("Ask a Doctor Online for Free | OmpathStudy", "Describe your symptoms and see at once what it could be and how soon to be seen. A registered health professional can then answer.", ["/health", "/symptoms", "/conditions", "/read-prescription", "/first-aid", "/get-help"]),
  "/read-prescription": page("Read a Doctor's Handwriting on a Prescription | OmpathStudy", "Take a photo of a prescription or clinic notes and get the medicines, doses and illness in plain words. What BD, TDS, 1x3 and 5/7 mean.", ["/health", "/medicines", "/lab-results", "/visit-plan", "/questions", "/get-help"]),
  "/lab-results": page("Understand Your Blood Test Results | OmpathStudy", "Type a number from your lab report and see what it means: haemoglobin, white cells, sugar, cholesterol, kidney, liver and thyroid tests.", ["/health", "/questions", "/health-calculators", "/medicines", "/visit-plan", "/get-help"]),
  "/outbreaks": page("Disease Outbreaks Now, Around the World | OmpathStudy", "The outbreaks WHO reports now, such as Ebola, mpox, cholera and yellow fever: where they are, the signs, how they spread and how to stay safe.", ["/health", "/news", "/questions", "/vaccines", "/first-aid", "/get-help"]),
  "/visit-plan": page("Questions to Ask Your Doctor: a Checklist | OmpathStudy", "Get ready for a clinic visit: what to ask about a new problem, a medicine, an operation, a child or a pregnancy, and what to take with you.", ["/health", "/symptoms", "/first-aid", "/questions", "/medicines", "/get-help"]),
  "/how-we-write": page("How We Write and Check Our Health Pages | OmpathStudy", "Who writes the health pages on OmpathStudy, what is checked before they appear, where facts come from, and what we do not claim.", ["/health", "/symptoms", "/first-aid", "/questions", "/medicines", "/get-help"]),
  "/maswali": page("Maswali ya Afya na Majibu Yake | OmpathStudy", "Majibu ya wazi kwa Kiswahili kuhusu dalili, sababu, matibabu, dawa, vipimo na wakati wa kumwona daktari, pamoja na vyanzo vyake.", ["/questions", "/health", "/get-help"]),
  ...Object.fromEntries(HEALTH_COURSES.map((c) => [`/course/${c.slug}`, page(`${c.name.replace(/ and dietetics/, "")}: Free Notes, MCQs and Papers | OmpathStudy`, `Free notes, question banks, flashcards and past papers for ${c.name.toLowerCase()} students: ${c.units.slice(0, 3).map((u) => u.name.toLowerCase()).join(", ")} and more.`, ["/topics", "/mcqs", "/flashcards", "/pharmacology", "/papers", "/clinical"], [c.learn, `${c.name} students study these subjects here, free: ${c.units.map((u) => u.name).join(", ")}.`, "Past papers and CATs come from students. Every accepted paper gets answers and explanations."])])),
  "/courses": page("Past Papers With Answers for Every Course | OmpathAcademy", "Past papers with model answers for IT and computing, business, hospitality and tourism, social sciences and law, science and engineering.", ["/it", "/business", "/hospitality", "/social", "/science"]),
  "/questions": page("Common Health Questions Answered | OmpathStudy", "Clear answers to the health questions people ask most: symptoms, causes, treatment, normal values and when to see a doctor, with sources.", ["/news", "/topics", "/stories", "/"]),
  "/download-app": page("Download the Ompath Study Android App", "Get medical notes, MCQs, flashcards and past papers on your Android phone, with offline reading.", ["/", "/games", "/blog"]),
  "/learning-intelligence": page("Turn Anki Reviews into a Study Plan | Ompath Study", "Connect Anki and see which topics you are forgetting, what to review today and which notes to read next.", ["/anki-card-maker", "/anki-for-medical-students", "/flashcards"]),
  "/anki-for-medical-students": page("Anki for Medical Students: How to Start | Ompath Study", "How to use Anki in medical school: setting up, making good cards from lectures and keeping reviews under control.", ["/anki-card-maker", "/learning-intelligence", "/flashcards"]),
  "/anki-card-maker": page("Anki Card Maker: Lectures to Flashcards | Ompath Study", "Turn lecture PDFs and slides into Anki flashcards on your own computer. Free to download, and your files stay with you.", ["/anki-for-medical-students", "/anki-card-maker/blog", "/learning-intelligence"]),
  "/anki-card-maker/blog": page("Anki Card Maker Guides and Updates | Ompath Study", "Guides, tips and release notes for Anki Card Maker, the free tool that makes flashcards from your lectures.", ["/anki-card-maker", "/anki-for-medical-students"]),
};

/** The student's own pages: real addresses, but with nothing in them for a search engine. */
export const PRIVATE_PATHS = [
  "/admin", "/login", "/account", "/auth", "/my-revision", "/dashboard", "/performance", "/mistakes", "/smart-practice", "/my-week", "/revise",
  "/revision-planner", "/revision-index", "/supplementary-revision", "/study-map", "/saved", "/review", "/my-uploads", "/learning", "/daily", "/practice", "/me", "/must-knows",
  "/source-library", "/unedited-uploads", "/submit-story", "/search", "/zone", "/challenge", "/exam-challenge", "/generated-flashcards", "/papers/archive",
  "/flashcards/today", "/pharmacology/quiz", "/clinical/mistakes", "/clinical/case", "/brand",
];
export const isPrivatePath = (path) => PRIVATE_PATHS.some((p) => path === p || path.startsWith(p + "/"));

const LEAF = "[^/]+";
const KNOWN = [
  "symptom-checker", // forwarded to /symptoms
  "opportunities", // forwarded to /pulse
  `course/(?:${HEALTH_COURSES.map((c) => c.slug).join("|")})`,
  "", "ai", "flashcards", "mcqs", "exams", "essays", "blog", "papers", "contests", "stories", "news", "friend-zone", "finalists", "share-your-story", "about", "timetable", "timetable-2026", "library", "dental", "research",
  "year-4/semester-one-exam-hub", "exam-challenge", "year-[1-4]-library", "library/.+", "(?:dental|it|business|hospitality|social|science)/.+", "it", "business", "hospitality", "social", "science", "research/.+", `timetable/${LEAF}`, `course-outlines/${LEAF}`, "year/[1-6]", `year/[1-6]/unit/${LEAF}`,
  `(?:blog|mcqs|flashcards|essays|papers|full-papers|topic|notes|contributed|stories|news|questions|maswali|medicines|symptoms|conditions|opportunities|wrap|share-your-story|books|exams|contests)/${LEAF}`,
  `mcqs/${LEAF}/question/\\d+`, `exams/${LEAF}/start`, `books/${LEAF}/${LEAF}`, `contests/${LEAF}/.+`, `pharmacology/drug/${LEAF}`,
  `clinical/(?:stations|why|drugs|counsel)/${LEAF}`,
].map((p) => new RegExp(`^/${p}$`));

/** False for an address no page answers, so it can return a real 404 instead of an indexable copy of the home page. */
export function isKnownPath(raw) {
  const path = String(raw || "/").split("?")[0].replace(/\/+$/, "") || "/";
  return Object.hasOwn(PAGE_META, path) || isPrivatePath(path) || KNOWN.some((re) => re.test(path));
}

// ---------------------------------------------------------------- titles
const MAX_TITLE = 62;
const SMALL = new Set(["and", "or", "of", "the", "in", "on", "to", "for", "with", "a", "an", "by", "vs", "at", "from"]);
const cutAtWord = (s, max) => {
  if (s.length <= max) return s;
  const cut = s.slice(0, max + 1).replace(/\s+\S*$/, "");
  const tidy = cut.replace(/\s*\([^)]*$/, "").replace(/[\s,:;&–—|(-]+$/, "").replace(/\s+(?:and|or|of|the|in|on|to|for|with|a|an|by)$/i, "");
  // a lone word left hanging after a dash or colon says nothing: "Exam Review — Revision"
  return tidy.replace(/\s*[:–—]\s*(?:[\w&]+)$/, "") || tidy;
};

/** A name fit for a search result: no site name, no "Notes" tail, no shouting, no loose punctuation. */
export function plainTitle(raw) {
  let t = String(raw ?? "").replace(/<[^>]+>|[*_#`]/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim()
    // "3.Hepatic Amoebiasis" and "18. Chest wall" carry the lecture number of the file they came from
    .replace(/^\d{1,2}\s*[.)]\s*(?=[A-Za-z])/, "");
  for (let i = 0; i < 3; i++) t = t
    .replace(/\s*[|–—-]\s*Ompath\s*Study(?:\s*Kenya)?\s*\|?$/i, "")
    .replace(/\s*[|–—:-]\s*(?:study\s+)?notes?\s*$/i, "")
    .replace(/\s*(?:[|–—:-]\s*)?(?:MCQ bank|MCQs?|flashcards?|essay questions|SAQs? and LAQs?)\s*$/i, "")
    .replace(/[\s.,:;|–—-]+$/, "");
  const letters = t.replace(/[^A-Za-z]/g, "");
  if (letters.length > 12 && letters === letters.toUpperCase())
    t = t.toLowerCase().split(" ").map((w, i) => (i && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
  return t;
}

const yearUnit = (category) => {
  const m = String(category ?? "").match(/Year\s*([1-6])\s*:?\s*(.*)$/i);
  return m ? { year: `Year ${m[1]}`, unit: m[2].trim() } : { year: "", unit: "" };
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "Weekly Year 3: Medical Virology Exam - November 20, 2026 (Sections B & C)": the date is all that tells two weeks apart, so it is never cut off. */
function weeklyTitle(raw, what) {
  const m = String(raw ?? "").match(/^Weekly\s+(?:(Year\s*[1-6])\s*:\s*)?(.+?)\s+Exam\s*[-–—]\s*(?:(\d{1,2})\s+([A-Z][a-z]+)|([A-Z][a-z]+)\s+(\d{1,2})),?\s+(20\d\d)\b/);
  if (!m || !MONTHS.includes(m[4] ?? m[5])) return "";
  const end = `${what || " Exam"}, ${m[3] ?? m[6]} ${(m[4] ?? m[5]).slice(0, 3)} ${m[7]}`, year = m[1] ? ` | ${m[1]}` : "";
  return cutAtWord(m[2], MAX_TITLE - end.length - year.length) + end + year;
}

/** Picks the fullest title that still fits in a search result. kind: "note", "mcqs", "flashcards" or "essays". */
export function searchTitle(given, category, kind = "note") {
  const raw = worldTitle(String(given ?? "")); // search results are read by everyone, so no one university is named
  let what = { note: "", mcqs: " MCQs with Answers", flashcards: " Flashcards", essays: " Essay Questions" }[kind] ?? "";
  let short = { note: "", mcqs: " MCQs", flashcards: " Flashcards", essays: " Essays" }[kind] ?? "";
  const weekly = weeklyTitle(raw, short);
  if (weekly) return weekly;
  let base = plainTitle(raw) || "Medical Revision";
  // "Part 2" and "Set 3" tell two pages apart, so they survive when a long name is shortened
  const part = base.match(/\b(?:part|set|paper|section)\s+(?:\d+|[A-D]|I{1,3})\b(?=\W*$)/i)?.[0] ?? "";
  if (short && new RegExp(`${short.trim().split(" ")[0].replace(/s$/, "")}s?\\b`, "i").test(base)) { what = ""; short = ""; }
  const { year, unit } = yearUnit(category);
  const has = (s) => s && base.toLowerCase().includes(s.toLowerCase());
  const place = [has(year) ? "" : year, has(unit) ? "" : unit].filter(Boolean).join(" ");
  const tail = kind === "note" && !/\b(notes?|paper|exam|cat|mcqs?|questions?)\b/i.test(base) ? " Notes" : "";
  const options = [
    place && `${base}${what} | ${place}${tail}`,
    place && `${base}${short} | ${place}`,
    year && !has(year) && `${base}${short} | ${year}${tail}`,
    `${base}${what} | Ompath Study`,
    `${base}${short} | Ompath Study`,
    `${base}${short}`,
  ].filter(Boolean);
  return options.find((t) => t.length <= MAX_TITLE) ?? cutAtWord(part ? base.replace(part, "") : base, MAX_TITLE - short.length - (part ? part.length + 2 : 0)) + (part ? `, ${part}` : "") + short;
}
