/**
 * Velocity score for one topic.
 *
 * Two 48-hour windows end at the dataset clock:
 *   heat     = recent / (recent + prior)     (0 when both windows are empty)
 *   support  = min(1, (recent + prior) / 3)
 *   adjusted = 0.5 + (heat - 0.5) * support  (0 when both windows are empty)
 *   volume   = min(1, recent / 6)
 *   breadth  = min(1, distinct recent sources / 4)
 *   score    = round(55 * adjusted + 30 * volume + 15 * breadth)
 *
 * A signal exactly on a window boundary belongs to the older side.
 * Timestamps after the clock, or timestamps that do not parse, are ignored.
 */
export const VELOCITY = {
  recentHours: 48,
  priorHours: 48,
  volumeCap: 6,
  breadthCap: 4,
  supportCap: 3,
  weights: { heat: 55, volume: 30, breadth: 15 },
} as const;

export interface VelocityEvent {
  publishedAt: string;
  source: string;
}

export interface VelocityResult {
  score: number;
  recentCount: number;
  priorCount: number;
  olderCount: number;
  ignoredCount: number;
  momentum: number;
  heat: number;
  support: number;
  heatAdjusted: number;
  volume: number;
  breadth: number;
  uniqueRecentSources: number;
  recentHours: number;
  priorHours: number;
  now: string;
  recentStart: string;
  priorStart: string;
}

const HOUR_MS = 60 * 60 * 1000;

export function scoreVelocity(events: readonly VelocityEvent[], nowIso: string): VelocityResult {
  const now = Date.parse(nowIso);
  if (Number.isNaN(now)) throw new Error(`Invalid dataset clock: ${nowIso}`);

  const recentStart = now - VELOCITY.recentHours * HOUR_MS;
  const priorStart = recentStart - VELOCITY.priorHours * HOUR_MS;
  let recentCount = 0;
  let priorCount = 0;
  let olderCount = 0;
  let ignoredCount = 0;
  const recentSources = new Set<string>();

  for (const event of events) {
    const time = Date.parse(event.publishedAt);
    if (Number.isNaN(time) || time > now) {
      ignoredCount += 1;
      continue;
    }
    if (time > recentStart) {
      recentCount += 1;
      recentSources.add(event.source);
    } else if (time > priorStart) {
      priorCount += 1;
    } else {
      olderCount += 1;
    }
  }

  const windowTotal = recentCount + priorCount;
  const heat = windowTotal === 0 ? 0 : recentCount / windowTotal;
  const momentum = windowTotal === 0 ? 0 : (recentCount - priorCount) / windowTotal;
  const support = Math.min(1, windowTotal / VELOCITY.supportCap);
  const heatAdjusted = windowTotal === 0 ? 0 : 0.5 + (heat - 0.5) * support;
  const volume = Math.min(1, recentCount / VELOCITY.volumeCap);
  const breadth = Math.min(1, recentSources.size / VELOCITY.breadthCap);
  const raw = scoreRaw({
    heatAdjusted,
    volume,
    breadth,
  });
  const score = clamp(Math.round(raw + 1e-9), 0, 100);

  return {
    score,
    recentCount,
    priorCount,
    olderCount,
    ignoredCount,
    momentum,
    heat,
    support,
    heatAdjusted,
    volume,
    breadth,
    uniqueRecentSources: recentSources.size,
    recentHours: VELOCITY.recentHours,
    priorHours: VELOCITY.priorHours,
    now: new Date(now).toISOString(),
    recentStart: new Date(recentStart).toISOString(),
    priorStart: new Date(priorStart).toISOString(),
  };
}

export function scoreRaw(parts: Pick<VelocityResult, "heatAdjusted" | "volume" | "breadth">): number {
  return (
    VELOCITY.weights.heat * parts.heatAdjusted +
    VELOCITY.weights.volume * parts.volume +
    VELOCITY.weights.breadth * parts.breadth
  );
}

export function formatScoreMath(result: VelocityResult): string {
  const raw = scoreRaw(result);
  const weights = VELOCITY.weights;
  return `${weights.heat} Ã— ${result.heatAdjusted.toFixed(4)} + ${weights.volume} Ã— ${result.volume.toFixed(4)} + ${weights.breadth} Ã— ${result.breadth.toFixed(4)} = ${raw.toFixed(4)} â†’ ${result.score}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
