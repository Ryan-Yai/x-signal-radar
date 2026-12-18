import { describe, expect, it } from "vitest";
import { clusterSignals } from "../core/cluster";
import { VELOCITY, formatScoreMath, scoreRaw, scoreVelocity } from "../core/velocity";
import { DATASET_AS_OF } from "../data/dataset";
import { SAMPLE_SIGNALS } from "../data/sampleSignals";

const NOW = "2026-12-17T18:00:00.000Z";
const RECENT_START = "2026-12-15T18:00:00.000Z";
const PRIOR_START = "2026-12-13T18:00:00.000Z";

function at(iso: string, source = "x") {
  return { publishedAt: iso, source };
}

describe("scoreVelocity", () => {
  it("uses weights that sum to 100", () => {
    expect(VELOCITY.weights.heat + VELOCITY.weights.volume + VELOCITY.weights.breadth).toBe(100);
  });

  it("scores a saturated recent burst at 100 and a spent prior window at 0", () => {
    const sources = ["x", "arxiv", "github", "hackernews", "x", "arxiv"];
    const burst = scoreVelocity(
      sources.map((source) => at("2026-12-17T12:00:00.000Z", source)),
      NOW,
    );
    expect(burst.score).toBe(100);
    expect(burst.heat).toBe(1);
    expect(burst.volume).toBe(1);
    expect(burst.breadth).toBe(1);

    const spent = scoreVelocity(
      Array.from({ length: 6 }, () => at("2026-12-14T12:00:00.000Z")),
      NOW,
    );
    expect(spent.recentCount).toBe(0);
    expect(spent.priorCount).toBe(6);
    expect(spent.heatAdjusted).toBe(0);
    expect(spent.score).toBe(0);
  });

  it("returns 0 when both windows are empty", () => {
    const quiet = scoreVelocity([at("2026-12-01T00:00:00.000Z")], NOW);
    expect(quiet.recentCount).toBe(0);
    expect(quiet.priorCount).toBe(0);
    expect(quiet.olderCount).toBe(1);
    expect(quiet.score).toBe(0);
    expect(scoreVelocity([], NOW).score).toBe(0);
  });

  it("damps a single recent signal and caps volume at 6", () => {
    const single = scoreVelocity([at("2026-12-17T12:00:00.000Z")], NOW);
    expect(single.recentCount).toBe(1);
    expect(single.support).toBeCloseTo(1 / 3);
    expect(single.score).toBe(45);

    const two = scoreVelocity(
      [at("2026-12-17T12:00:00.000Z", "x"), at("2026-12-17T13:00:00.000Z", "arxiv")],
      NOW,
    );
    expect(two.score).toBe(63);

    const six = scoreVelocity(
      Array.from({ length: 6 }, () => at("2026-12-17T12:00:00.000Z", "x")),
      NOW,
    );
    const nine = scoreVelocity(
      Array.from({ length: 9 }, () => at("2026-12-17T12:00:00.000Z", "x")),
      NOW,
    );
    expect(six.volume).toBe(1);
    expect(nine.volume).toBe(1);
    expect(nine.score).toBe(six.score);
  });

  it("assigns boundary timestamps to the older window and ignores the future", () => {
    const result = scoreVelocity(
      [
        at(NOW, "x"),
        at(RECENT_START, "arxiv"),
        at(new Date(Date.parse(RECENT_START) + 1).toISOString(), "github"),
        at(PRIOR_START, "hackernews"),
        at(new Date(Date.parse(PRIOR_START) + 1).toISOString(), "x"),
        at("2026-12-18T00:00:00.000Z", "x"),
        at("not-a-date", "x"),
      ],
      NOW,
    );
    expect(result.recentCount).toBe(2);
    expect(result.priorCount).toBe(2);
    expect(result.olderCount).toBe(1);
    expect(result.ignoredCount).toBe(2);
    expect(result.uniqueRecentSources).toBe(2);
    expect(result.now).toBe(NOW);
    expect(result.recentStart).toBe(RECENT_START);
    expect(result.priorStart).toBe(PRIOR_START);
  });

  it("rejects a clock that does not parse", () => {
    expect(() => scoreVelocity([], "tomorrow")).toThrow(/dataset clock/i);
  });

  it("locks the bundled topic scores", () => {
    const clusters = clusterSignals(SAMPLE_SIGNALS, { now: DATASET_AS_OF });
    const scoreOf = (prefix: string) => {
      const topic = clusters.find((cluster) => cluster.signals.some((signal) => signal.id.startsWith(`${prefix}-`)));
      if (!topic) throw new Error(`missing ${prefix}`);
      return topic.velocity;
    };

    expect(scoreOf("pr")).toMatchObject({ score: 86, recentCount: 5, priorCount: 1, olderCount: 1, uniqueRecentSources: 4 });
    expect(scoreOf("gw")).toMatchObject({ score: 86, recentCount: 4, priorCount: 0, uniqueRecentSources: 3 });
    expect(scoreOf("kq")).toMatchObject({ score: 81, recentCount: 3, priorCount: 0, uniqueRecentSources: 3 });
    expect(scoreOf("tt")).toMatchObject({ score: 75, recentCount: 4, priorCount: 1, uniqueRecentSources: 3 });
    expect(scoreOf("vl")).toMatchObject({ score: 56, recentCount: 3, priorCount: 2, uniqueRecentSources: 2 });
    expect(scoreOf("wl")).toMatchObject({ score: 54, recentCount: 3, priorCount: 3, uniqueRecentSources: 3 });
    expect(scoreOf("ca")).toMatchObject({ score: 54, recentCount: 2, priorCount: 1, uniqueRecentSources: 2 });
    expect(scoreOf("bl")).toMatchObject({ score: 54, recentCount: 2, priorCount: 1, uniqueRecentSources: 2 });
    expect(scoreOf("sd")).toMatchObject({ score: 45, recentCount: 2, priorCount: 2, uniqueRecentSources: 2 });
    expect(scoreOf("qf")).toMatchObject({ score: 45, recentCount: 1, priorCount: 0, uniqueRecentSources: 1 });
    expect(scoreOf("wm")).toMatchObject({ score: 23, recentCount: 1, priorCount: 3, olderCount: 3, uniqueRecentSources: 1 });

    for (const cluster of clusters) {
      expect(Math.round(scoreRaw(cluster.velocity) + 1e-9)).toBe(cluster.velocity.score);
      expect(formatScoreMath(cluster.velocity)).toContain(`â†’ ${cluster.velocity.score}`);
    }
  });
});
