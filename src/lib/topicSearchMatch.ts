export interface SearchableTopic {
  s: string;
  n: string;
  a?: string[];
  ai?: number;
  d?: number;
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
  return label.split(" ").filter((word) => word.length > 0).map((word) => word[0]).join("");
}

function stripRedundantAcronym(label: string): string {
  const words = label.split(" ").filter(Boolean);
  if (words.length < 3) return label;
  const suffix = words[words.length - 1];
  const base = words.slice(0, -1).join(" ");
  return suffix.length >= 2 && suffix === acronym(base) ? base : label;
}

function tokenScore(query: string, candidate: string): number {
  if (query === candidate) return 1;
  if (query.length < 5 || candidate.length < 5) return 0;
  const d = distance(query, candidate);
  return Math.max(0, 1 - d / Math.max(query.length, candidate.length));
}

/**
 * Resolve exact topic names and aliases first, then conservative spelling matches.
 * Prefix and acronym matching is deliberately single-token only: a short alias
 * such as PALM must never capture a longer, unrelated phrase such as
 * "palma aponeurosis". Multi-word searches must be supported by their words.
 */
export function matchTopicIndex<T extends SearchableTopic>(query: string, index: T[], limit = 3): T[] {
  const q = normalize(query);
  if (q.length < 2) return [];
  const queryTokens = q.split(" ").filter(Boolean);
  const ranked = index.map((topic) => {
    const labels = [topic.n, ...(topic.a ?? [])].map((raw) => ({ label: stripRedundantAcronym(normalize(raw)), acronymAlias: /^[A-Z]{2,6}$/.test(raw.trim()) })).filter((item) => item.label);
    let score = 0;
    for (const { label, acronymAlias } of labels) {
      const labelTokens = label.split(" ");
      const initials = acronym(label);
      if (label === q) {
        score = Math.max(score, 1);
        continue;
      }
      if (queryTokens.length === 1) {
        if (initials === q && q.length >= 2) score = Math.max(score, 0.99);
        else if (label.startsWith(q) && q.length >= 3) score = Math.max(score, 0.96);
        else if (q.startsWith(label) && label.length >= 4) score = Math.max(score, 0.94);
      }

      const queryScores = queryTokens.map((word) =>
        Math.max(0, ...labelTokens.map((candidate) => tokenScore(word, candidate)))
      );
      if (queryScores.every((value) => value >= 0.78)) {
        score = Math.max(score, queryScores.reduce((sum, value) => sum + value, 0) / queryScores.length);
        continue;
      }

      // A specific phrase may include a modifier that is not part of the
      // published page title ("palmar aponeurosis"). Permit that only when
      // every title token is represented and at least one is an exact word.
      const labelScores = labelTokens.map((word) =>
        Math.max(0, ...queryTokens.map((candidate) => tokenScore(candidate, word)))
      );
      const hasExactCoreWord = labelTokens.some((word) => queryTokens.includes(word));
      if (!acronymAlias && hasExactCoreWord && labelScores.every((value) => value >= 0.78)) {
        const coverage = labelScores.reduce((sum, value) => sum + value, 0) / labelScores.length;
        const modifierPenalty = labelTokens.length / queryTokens.length;
        score = Math.max(score, coverage * (0.82 + 0.18 * modifierPenalty));
      }
    }
    return { topic, score };
  }).filter((item) => item.score >= 0.78);

  return ranked
    .sort((a, b) => b.score - a.score || Number(b.topic.d) - Number(a.topic.d) || a.topic.s.length - b.topic.s.length || Number(b.topic.ai) - Number(a.topic.ai))
    .slice(0, limit)
    .map((item) => item.topic);
}
