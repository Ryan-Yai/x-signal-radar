import type { Signal, SourceId } from "../types";
import { SOURCE_ORDER } from "../sources";
import {
  analyzeTitle,
  interiorCapitals,
  isMixedCase,
  mergeSurfaces,
  type TitleAnalysis,
} from "./tokenize";
import { titleSimilarity } from "./similarity";
import { scoreVelocity, type VelocityResult } from "./velocity";

/** Average pairwise overlap required to merge two groups. */
export const CLUSTER_THRESHOLD = 0.5;

export interface TopicCluster {
  id: string;
  label: string;
  labelToken: string;
  /** Oldest signal first. */
  signals: Signal[];
  sharedTerms: string[];
  representativeId: string;
  sources: SourceId[];
  velocity: VelocityResult;
}

export interface ClusterOptions {
  now: string;
  threshold?: number;
}

/**
 * Average-link clustering over normalized titles.
 * A title joins a topic only through words it shares with the other titles.
 * Summaries are intentionally ignored.
 */
export function clusterSignals(signals: readonly Signal[], options: ClusterOptions): TopicCluster[] {
  const threshold = options.threshold ?? CLUSTER_THRESHOLD;
  const analyses = signals.map((signal) => analyzeTitle(signal.title));
  const similarity = pairwise(analyses);
  let groups: number[][] = signals.map((_, index) => [index]);

  while (groups.length > 1) {
    let bestScore = -1;
    let bestLeft = 0;
    let bestRight = 1;
    let bestKey = "\uffff";
    for (let left = 0; left < groups.length; left += 1) {
      for (let right = left + 1; right < groups.length; right += 1) {
        const score = averageLink(groups[left], groups[right], similarity);
        const key = pairKey(groups[left], groups[right]);
        if (score > bestScore + 1e-12 || (Math.abs(score - bestScore) <= 1e-12 && key < bestKey)) {
          bestScore = score;
          bestLeft = left;
          bestRight = right;
          bestKey = key;
        }
      }
    }
    if (bestScore + 1e-12 < threshold) break;
    const merged = groups[bestLeft].concat(groups[bestRight]);
    groups = groups.filter((_, index) => index !== bestLeft && index !== bestRight);
    groups.push(merged);
  }

  const corpusFrequency = documentFrequency(analyses);
  return groups
    .map((memberIndexes) =>
      toCluster(memberIndexes, signals, analyses, corpusFrequency, options.now),
    )
    .sort((left, right) => left.id.localeCompare(right.id));
}

function pairwise(analyses: readonly TitleAnalysis[]): number[][] {
  const size = analyses.length;
  const matrix = Array.from({ length: size }, () => Array<number>(size).fill(0));
  for (let left = 0; left < size; left += 1) {
    matrix[left][left] = 1;
    for (let right = left + 1; right < size; right += 1) {
      const score = titleSimilarity(analyses[left].tokens, analyses[right].tokens);
      matrix[left][right] = score;
      matrix[right][left] = score;
    }
  }
  return matrix;
}

function averageLink(left: readonly number[], right: readonly number[], similarity: readonly (readonly number[])[]): number {
  let total = 0;
  let pairs = 0;
  for (const i of left) {
    for (const j of right) {
      total += similarity[i][j];
      pairs += 1;
    }
  }
  return pairs === 0 ? 0 : total / pairs;
}

function pairKey(left: readonly number[], right: readonly number[]): string {
  const a = Math.min(...left);
  const b = Math.min(...right);
  const low = Math.min(a, b);
  const high = Math.max(a, b);
  return `${low.toString().padStart(6, "0")}:${high.toString().padStart(6, "0")}`;
}

function documentFrequency(analyses: readonly TitleAnalysis[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const analysis of analyses) {
    for (const token of analysis.tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  return counts;
}

function toCluster(
  memberIndexes: readonly number[],
  signals: readonly Signal[],
  analyses: readonly TitleAnalysis[],
  corpusFrequency: Map<string, number>,
  now: string,
): TopicCluster {
  const surfaces = mergeSurfaces(memberIndexes.map((index) => analyses[index].surfaces));
  const frequency = inGroupFrequency(memberIndexes, analyses);
  const labelToken = chooseLabel(frequency, surfaces, corpusFrequency, signals.length);
  const representative = chooseRepresentative(memberIndexes, analyses, signals);
  const ordered = memberIndexes.map((index) => signals[index]).sort(compareSignals);
  return {
    id: clusterId(ordered.map((signal) => signal.id)),
    label: surfaces.get(labelToken) ?? labelToken,
    labelToken,
    signals: ordered,
    sharedTerms: sharedTerms(frequency, surfaces, memberIndexes.length),
    representativeId: signals[representative].id,
    sources: SOURCE_ORDER.filter((source) => ordered.some((signal) => signal.source === source)),
    velocity: scoreVelocity(
      ordered.map((signal) => ({ publishedAt: signal.publishedAt, source: signal.source })),
      now,
    ),
  };
}

function inGroupFrequency(memberIndexes: readonly number[], analyses: readonly TitleAnalysis[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const index of memberIndexes) {
    for (const token of analyses[index].tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  return counts;
}

function chooseLabel(
  frequency: Map<string, number>,
  surfaces: Map<string, string>,
  corpusFrequency: Map<string, number>,
  documentCount: number,
): string {
  let best = "";
  for (const token of frequency.keys()) {
    if (!best || labelBeats(token, best, frequency, surfaces, corpusFrequency, documentCount)) best = token;
  }
  return best || "topic";
}

function labelBeats(
  token: string,
  current: string,
  frequency: Map<string, number>,
  surfaces: Map<string, string>,
  corpusFrequency: Map<string, number>,
  documentCount: number,
): boolean {
  const tokenFreq = frequency.get(token) ?? 0;
  const currentFreq = frequency.get(current) ?? 0;
  if (tokenFreq !== currentFreq) return tokenFreq > currentFreq;

  const tokenSurface = surfaces.get(token) ?? token;
  const currentSurface = surfaces.get(current) ?? current;
  const tokenMixed = isMixedCase(tokenSurface) ? 1 : 0;
  const currentMixed = isMixedCase(currentSurface) ? 1 : 0;
  if (tokenMixed !== currentMixed) return tokenMixed > currentMixed;

  const tokenInterior = interiorCapitals(tokenSurface);
  const currentInterior = interiorCapitals(currentSurface);
  if (tokenInterior !== currentInterior) return tokenInterior > currentInterior;

  const tokenIdf = Math.log((documentCount + 1) / ((corpusFrequency.get(token) ?? 0) + 1));
  const currentIdf = Math.log((documentCount + 1) / ((corpusFrequency.get(current) ?? 0) + 1));
  if (Math.abs(tokenIdf - currentIdf) > 1e-12) return tokenIdf > currentIdf;

  return token.localeCompare(current) < 0;
}

function sharedTerms(frequency: Map<string, number>, surfaces: Map<string, string>, groupSize: number): string[] {
  const minimum = groupSize === 1 ? 1 : 2;
  return [...frequency.entries()]
    .filter(([, count]) => count >= minimum)
    .sort((left, right) => right[1] - left[1] || right[0].length - left[0].length || left[0].localeCompare(right[0]))
    .slice(0, 8)
    .map(([token]) => surfaces.get(token) ?? token);
}

/** Headline that covers the most common title words. Equal coverage prefers the longer title. */
function chooseRepresentative(
  memberIndexes: readonly number[],
  analyses: readonly TitleAnalysis[],
  signals: readonly Signal[],
): number {
  const frequency = inGroupFrequency(memberIndexes, analyses);
  let maxFrequency = 0;
  for (const count of frequency.values()) maxFrequency = Math.max(maxFrequency, count);
  const prototype = [...frequency.keys()].filter((token) => frequency.get(token) === maxFrequency);
  let best = memberIndexes[0];
  let bestCoverage = -1;
  for (const index of memberIndexes) {
    const tokens = new Set(analyses[index].tokens);
    const covered = prototype.filter((token) => tokens.has(token)).length;
    const coverage = prototype.length === 0 ? 0 : covered / prototype.length;
    if (coverage > bestCoverage + 1e-12) {
      best = index;
      bestCoverage = coverage;
    } else if (Math.abs(coverage - bestCoverage) <= 1e-12 && representativeBeats(signals[index], signals[best])) {
      best = index;
    }
  }
  return best;
}

function representativeBeats(candidate: Signal, current: Signal): boolean {
  if (candidate.title.length !== current.title.length) return candidate.title.length > current.title.length;
  if (candidate.publishedAt !== current.publishedAt) return candidate.publishedAt < current.publishedAt;
  return candidate.id < current.id;
}

function compareSignals(left: Signal, right: Signal): number {
  if (left.publishedAt !== right.publishedAt) return left.publishedAt < right.publishedAt ? -1 : 1;
  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}

function clusterId(ids: readonly string[]): string {
  const raw = [...ids].sort().join("|");
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `topic-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}
