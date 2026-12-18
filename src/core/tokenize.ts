const TOKEN_RE = /[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g;

const STOP = new Set([
  "a", "an", "the", "of", "for", "and", "to", "in", "on", "with", "from", "by", "at",
  "it", "its", "is", "are", "was", "were", "be", "been", "being", "as", "or", "if",
  "than", "then", "so", "not", "no", "nor", "but", "into", "over", "under", "without",
  "within", "during", "while", "inside", "outside", "onto", "about", "beside", "this",
  "that", "these", "those", "can", "may", "might", "should", "would", "will", "just",
  "how", "why", "what", "when", "who", "new", "via", "using", "use", "used", "uses",
  "show", "shows", "sample", "samples", "demo", "demos", "note", "notes", "thread",
  "comment", "comments", "author", "claim", "claims", "model", "models", "ai", "llm",
  "llms", "paper", "papers", "repo", "repos", "hn", "early", "first", "your", "our",
  "their", "his", "her", "one", "two", "still", "small", "very", "really", "per", "vs",
  "out", "up", "down", "off", "own", "same", "other", "another", "across", "after",
  "before", "between", "because", "where", "which", "also", "only", "more", "most",
  "some", "any", "each", "all", "such", "there", "here", "keep", "keeps", "kept",
  "make", "makes", "made", "look", "looks", "watching", "watch", "does", "did",
]);

export interface TitleAnalysis {
  tokens: string[];
  surfaces: Map<string, string>;
}

/** Lowercase, with a small plural trim so "proofs" and "proof" can match. */
export function stemToken(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.length > 5 && /(ches|shes|sses|xes|zes)$/.test(lower)) {
    return lower.slice(0, -2);
  }
  if (lower.length > 4 && lower.endsWith("s") && !lower.endsWith("ss")) {
    return lower.slice(0, -1);
  }
  return lower;
}

export function analyzeTitle(title: string): TitleAnalysis {
  const surfaces = new Map<string, string>();
  const tokens = new Set<string>();
  for (const raw of title.match(TOKEN_RE) ?? []) {
    absorb(tokens, surfaces, raw);
    if (raw.includes("-")) {
      for (const part of raw.split("-")) absorb(tokens, surfaces, part);
    }
  }
  return { tokens: [...tokens].sort(), surfaces };
}

export function mergeSurfaces(maps: readonly Map<string, string>[]): Map<string, string> {
  const merged = new Map<string, string>();
  for (const map of maps) {
    for (const [stem, surface] of map) rememberSurface(merged, stem, surface);
  }
  return merged;
}

export function isMixedCase(value: string): boolean {
  return /[A-Z]/.test(value) && /[a-z]/.test(value);
}

export function interiorCapitals(value: string): number {
  const letters = value.replace(/[^A-Za-z]/g, "");
  let count = 0;
  for (let i = 1; i < letters.length; i += 1) {
    const char = letters[i];
    if (char >= "A" && char <= "Z") count += 1;
  }
  return count;
}

function absorb(tokens: Set<string>, surfaces: Map<string, string>, raw: string): void {
  const stem = stemToken(raw);
  if (!keep(stem)) return;
  tokens.add(stem);
  rememberSurface(surfaces, stem, displayForm(raw, stem));
}

function keep(stem: string): boolean {
  if (STOP.has(stem)) return false;
  if (stem.length >= 3) return true;
  return stem.length === 2 && /\d/.test(stem);
}

function displayForm(raw: string, stem: string): string {
  if (isMixedCase(raw) || /^[A-Z]{2,4}$/.test(raw)) return raw;
  return stem;
}

function rememberSurface(surfaces: Map<string, string>, stem: string, incoming: string): void {
  const previous = surfaces.get(stem);
  if (!previous || preferSurface(incoming, previous)) surfaces.set(stem, incoming);
}

function preferSurface(incoming: string, previous: string): boolean {
  const incomingNamed = isMixedCase(incoming) || /^[A-Z]{2,4}$/.test(incoming);
  const previousNamed = isMixedCase(previous) || /^[A-Z]{2,4}$/.test(previous);
  if (incomingNamed !== previousNamed) return incomingNamed;
  if (isMixedCase(incoming) !== isMixedCase(previous)) return isMixedCase(incoming);
  return incoming.length > previous.length;
}
