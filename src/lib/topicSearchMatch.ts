export interface SearchableTopic {
  s: string;
  n: string;
  a?: string[];
  ai?: number;
  d?: number;
}

export type TopicMatchKind = "exact-title" | "exact-alias" | "abbreviation" | "spelling" | "phrase";
export interface RankedTopicMatch<T extends SearchableTopic = SearchableTopic> {
  topic: T;
  score: number;
  kind: TopicMatchKind;
}

const normalize = (value: string) => value.toLocaleLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const previous = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = previous;
    }
  }
  return row[b.length];
}

function acronym(label: string): string {
  return label.split(" ").filter(Boolean).map((word) => word[0]).join("");
}

function stripRedundantAcronym(label: string): string {
  const words = label.split(" ").filter(Boolean);
  if (words.length < 3) return label;
  const suffix = words[words.length - 1];
  const base = words.slice(0, -1).join(" ");
  return suffix.length >= 2 && suffix === acronym(base) ? base : label;
}

function spellingScore(query: string, candidate: string): number {
  if (query === candidate) return 1;
  if (query.length < 5 || candidate.length < 5) return 0;
  const edits = distance(query, candidate);
  const allowed = Math.max(query.length, candidate.length) >= 10 ? 2 : 1;
  if (edits > allowed) return 0;
  return 1 - edits / Math.max(query.length, candidate.length);
}

function better(current: RankedTopicMatch | null, candidate: RankedTopicMatch): RankedTopicMatch {
  return !current || candidate.score > current.score ? candidate : current;
}

/**
 * Deterministic medical-topic matching. Exact titles and approved aliases always
 * outrank spelling/phrase matches. Acronyms are accepted only as a complete
 * single-token query; they cannot capture a longer unrelated phrase.
 */
export function rankTopicMatches<T extends SearchableTopic>(query: string, index: T[], limit = 3): RankedTopicMatch<T>[] {
  const q = normalize(query);
  if (q.length < 2 || !Array.isArray(index) || !index.length) return [];
  const queryTokens = q.split(" ").filter(Boolean);
  const ranked: RankedTopicMatch<T>[] = [];

  for (const topic of index) {
    const title = stripRedundantAcronym(normalize(topic.n));
    const aliases = (topic.a ?? []).map((raw) => ({ value: normalize(raw), acronymAlias: /^[A-Z]{2,6}$/.test(raw.trim()) })).filter((x) => x.value);
    let best: RankedTopicMatch<T> | null = null;

    if (title === q) best = { topic, score: 1, kind: "exact-title" };
    for (const alias of aliases) {
      if (alias.value === q) best = better(best, { topic, score: 0.995, kind: "exact-alias" });
    }
    if (best?.score === 1 || best?.score === 0.995) {
      ranked.push(best);
      continue;
    }

    // A title's initialism is a single-token shorthand, never a phrase matcher.
    if (queryTokens.length === 1 && q.length >= 2 && acronym(title) === q) {
      best = better(best, { topic, score: 0.97, kind: "abbreviation" });
    }

    const titleTokens = title.split(" ").filter(Boolean);
    if (queryTokens.length === 1) {
      // Conservative completion for a partially typed long word. Do not use
      // short prefixes such as "palm" to match arbitrary title words.
      if (q.length >= 5 && titleTokens.some((word) => word.startsWith(q))) {
        best = better(best, { topic, score: 0.88, kind: "spelling" });
      }
      const scores = titleTokens.map((word) => spellingScore(q, word));
      const score = Math.max(0, ...scores);
      if (score >= 0.8) best = better(best, { topic, score: 0.9 + score * 0.08, kind: "spelling" });
    } else {
      // Correct each query word against the title, requiring every title word
      // to be represented and at least one exact core word. Extra modifiers
      // are allowed ("palmar aponeurosis" -> "Aponeurosis") but not ignored
      // when they are the only evidence for a match.
      const titleScores = titleTokens.map((word) => Math.max(0, ...queryTokens.map((token) => spellingScore(token, word))));
      const hasExactCoreWord = titleTokens.some((word) => queryTokens.includes(word));
      if (hasExactCoreWord && titleScores.every((score) => score >= 0.8)) {
        const coverage = titleScores.reduce((sum, score) => sum + score, 0) / titleScores.length;
        const modifierPenalty = Math.min(1, titleTokens.length / queryTokens.length);
        best = better(best, { topic, score: 0.82 + coverage * 0.08 + modifierPenalty * 0.02, kind: "phrase" });
      }

      // A multi-word alias must match as a phrase. Acronym aliases are never
      // expanded into phrase matches.
      for (const alias of aliases.filter((x) => !x.acronymAlias && x.value === q)) {
        best = better(best, { topic, score: 0.995, kind: "exact-alias" });
      }
    }
    if (best && best.score >= 0.82) ranked.push(best);
  }

  return ranked.sort((a, b) =>
    b.score - a.score ||
    Number(b.topic.d) - Number(a.topic.d) ||
    a.topic.s.length - b.topic.s.length ||
    Number(b.topic.ai) - Number(a.topic.ai)
  ).slice(0, limit);
}

/** Backwards-compatible result-only API for existing topic index consumers. */
export function matchTopicIndex<T extends SearchableTopic>(query: string, index: T[], limit = 3): T[] {
  return rankTopicMatches(query, index, limit).map((item) => item.topic);
}

/** Only exact titles and explicitly approved aliases are safe for AI-generated navigation. */
export function findExactTopicMatch<T extends SearchableTopic>(query: string, index: T[]): T | null {
  const canonicalQuery = stripRedundantAcronym(normalize(query));
  if (canonicalQuery.length < 2 || !Array.isArray(index)) return null;

  let best: { topic: T; score: number } | null = null;
  for (const topic of index) {
    const title = stripRedundantAcronym(normalize(topic.n));
    const titleMatch = title === canonicalQuery;
    const aliasMatch = (topic.a ?? []).some((alias) => normalize(alias) === canonicalQuery);
    if (!titleMatch && !aliasMatch) continue;

    const score = titleMatch ? 1 : 0.995;
    const betterTie = best && score === best.score && (
      Number(topic.d) > Number(best.topic.d) ||
      (Number(topic.d) === Number(best.topic.d) && topic.s.length < best.topic.s.length) ||
      (Number(topic.d) === Number(best.topic.d) && topic.s.length === best.topic.s.length && Number(topic.ai) > Number(best.topic.ai))
    );
    if (!best || score > best.score || betterTie) best = { topic, score };
  }
  return best?.topic ?? null;
}
