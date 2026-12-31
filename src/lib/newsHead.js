// The title, heading and description of each view of the news. The page in the browser and the page given to search engines use the same words.
import { REGIONS, placeNamed } from "./world.js";

const THE = new Set(["United States", "United Kingdom", "United Arab Emirates", "Netherlands", "Philippines", "Bahamas", "Maldives", "Gambia", "Comoros", "Seychelles", "Solomon Islands", "Marshall Islands", "Central African Republic", "Dominican Republic", "Czech Republic", "Vatican City", "Americas", "Middle East"]);
/** "Brazil", but "the United States". */
export const inWords = (name) => (THE.has(name) ? `the ${name}` : name);
export function newsHead(section = "", place = "") {
  if (section === "health") return { name: "", heading: "Health guides", lead: "Common conditions in plain words: the signs, the causes, the treatment and how to prevent them.", title: "Health Guides: Signs, Causes and Treatment | OmpathStudy", description: "Common conditions explained in plain language: what they are, the signs, the causes, when to see a doctor, treatment and prevention.", path: "/news?section=health" };
  if (section === "training") return { name: "", heading: "Medical schools and careers", lead: "How to get in, what it costs, internship, licences and working abroad.", title: "Medical Schools, Internship and Careers | OmpathStudy", description: "How to get into medical school, what it costs, how internship and licensing work, and how to work as a health professional in another country.", path: "/news?section=training" };
  const region = REGIONS[place], name = region ?? placeNamed(place)?.name;
  if (name) {
    const the = inWords(name);
    return { name: the, heading: `Health news from ${the}`, lead: region ? `Outbreaks, treatments and health policy across ${the}, in plain words.` : `What is happening to health in ${the}: outbreaks, hospitals, treatments and policy.`, title: `${name} Health News: Outbreaks and Updates | OmpathStudy`, description: `The latest health news from ${the}: outbreaks reported by WHO, new treatments, hospitals and health policy, explained in plain words.`, path: region ? `/news?region=${place}` : `/news?place=${encodeURIComponent(name)}` };
  }
  return { name: "", heading: "Health news", lead: "Outbreaks, treatments and health policy from every part of the world, in plain words.", title: "World Health News, Explained | OmpathStudy", description: "The latest health news from around the world: outbreaks, treatments, prevention and policy, explained in plain language, with sources.", path: "/news" };
}
