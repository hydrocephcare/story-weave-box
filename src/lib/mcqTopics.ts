import { groupByTopic, outlineForUnit } from "@/lib/noteTopics";

export type TopicOfSets<T> = { id: string; title: string; items: T[] };
/** The question sets of one unit under its topics: the course outline's topics where there is one, otherwise the subject each set is about. */
export function mcqTopics<T extends { title: string; category: string }>(sets: T[], nameOf: (s: T) => string): TopicOfSets<T>[] {
  const found = outlineForUnit(sets.find((s) => outlineForUnit(s.category))?.category);
  // a checklist of the whole course would swallow every topic
  const outline = found && { ...found, sections: found.sections.filter((s) => !/course content|checklist/i.test(s.title)) };
  // an outline that is cut into terms instead of subjects ("Trimester 1") says nothing about topics
  if (outline && !outline.sections.some((s) => /\b(?:trimester|semester|term)\s*\d/i.test(s.title))) return groupByTopic(sets.map((s) => ({ title: nameOf(s), set: s })), outline).map((g) => ({ id: g.id, title: g.id === "other" ? "Other topics" : g.title, items: g.items.map((i) => i.set) }));
  const by = new Map<string, TopicOfSets<T>>();
  for (const s of sets) {
    // "Malaria (Part 2)", "Malaria: set 3" and "Malaria" are one topic
    const title = nameOf(s).replace(/\s*[(:,–-]?\s*(?:part|set|section|paper|quiz)\s*(?:\d+|[ivx]+|[a-c])\)?\s*$/i, "").trim() || nameOf(s), id = title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const g = by.get(id) ?? { id, title, items: [] };
    g.items.push(s); by.set(id, g);
  }
  return [...by.values()].sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));
}
