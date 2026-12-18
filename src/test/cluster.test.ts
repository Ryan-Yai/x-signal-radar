import { describe, expect, it } from "vitest";
import { liveLoaders, sampleLoader } from "../adapters/loaders";
import { clusterSignals } from "../core/cluster";
import { filterSignals, sortTopics } from "../core/present";
import { countsByDay, utcDays } from "../core/series";
import { titleSimilarity } from "../core/similarity";
import { analyzeTitle, stemToken } from "../core/tokenize";
import { DATASET_AS_OF, SAMPLE_NOTICE, getSampleDataset } from "../data/dataset";
import { SAMPLE_SIGNALS } from "../data/sampleSignals";
import type { Signal, SourceId } from "../types";

const NOW = "2026-12-17T18:00:00.000Z";
const PREFIXES = ["pr", "tt", "kq", "gw", "vl", "wl", "ca", "sd", "wm", "bl", "qf"] as const;

function makeSignal(id: string, title: string, publishedAt = "2026-12-17T12:00:00.000Z", source: SourceId = "x"): Signal {
  return {
    id,
    source,
    title,
    summary: "Sample summary used only by the test.",
    author: "tester",
    publishedAt,
    sampleLocator: `https://example.com/x-signal-radar/sample/${id}`,
    engagement: { kind: "likes", count: 1 },
  };
}

function membership(signals: readonly Signal[], now = DATASET_AS_OF): Map<string, string[]> {
  const clusters = clusterSignals(signals, { now });
  return new Map(clusters.map((cluster) => [cluster.id, cluster.signals.map((signal) => signal.id).sort()]));
}

describe("tokenize", () => {
  it("stems simple plurals and keeps hyphenated words", () => {
    expect(stemToken("proofs")).toBe("proof");
    expect(stemToken("traces")).toBe("trace");
    expect(stemToken("attaches")).toBe("attach");
    expect(analyzeTitle("Proofs on-device").tokens).toEqual(["device", "on-device", "proof"]);
  });

  it("drops stoplist words and keeps short tokens that contain a digit", () => {
    expect(analyzeTitle("The models are sample notes").tokens).toEqual([]);
    expect(analyzeTitle("A 3B checkpoint").tokens).toEqual(["3b", "checkpoint"]);
    expect(analyzeTitle("CI only").tokens).toEqual([]);
  });
});

describe("title similarity", () => {
  it("is zero until two normalized words are shared", () => {
    const alpha = analyzeTitle("alpha beta gamma").tokens;
    const beta = analyzeTitle("alpha delta epsilon").tokens;
    expect(titleSimilarity(alpha, beta)).toBe(0);
    expect(titleSimilarity([], alpha)).toBe(0);
  });

  it("uses the shorter title as the denominator", () => {
    const left = analyzeTitle("alpha beta gamma delta").tokens;
    const right = analyzeTitle("alpha beta gamma theta").tokens;
    expect(titleSimilarity(left, right)).toBeCloseTo(0.75);
  });
});

describe("clusterSignals", () => {
  it("groups near-duplicate titles and keeps a one-word overlap apart", () => {
    const clusters = clusterSignals(
      [
        makeSignal("a1", "alpha beta gamma delta"),
        makeSignal("a2", "alpha beta gamma theta"),
        makeSignal("b1", "alpha quartz marble violet crane"),
        makeSignal("b2", "redstone parser update"),
      ],
      { now: NOW },
    );
    const groups = clusters.map((cluster) => cluster.signals.map((signal) => signal.id).sort());
    expect(groups).toContainEqual(["a1", "a2"]);
    expect(groups.find((ids) => ids.includes("b1"))).toEqual(["b1"]);
    expect(groups.find((ids) => ids.includes("b2"))).toEqual(["b2"]);
  });

  it("does not merge titles that only reach a 0.40 overlap", () => {
    const clusters = clusterSignals(
      [
        makeSignal("low-1", "alpha beta gamma delta extra"),
        makeSignal("low-2", "alpha beta zeta theta iota"),
      ],
      { now: NOW },
    );
    expect(clusters).toHaveLength(2);
  });

  it("merges plural near-duplicates", () => {
    const clusters = clusterSignals(
      [
        makeSignal("p1", "Widget folds towels daily"),
        makeSignal("p2", "Widget fold towel photo"),
      ],
      { now: NOW },
    );
    expect(clusters).toHaveLength(1);
    expect(clusters[0].signals.map((signal) => signal.id).sort()).toEqual(["p1", "p2"]);
  });

  it("returns one cluster for an empty title and none for an empty list", () => {
    expect(clusterSignals([], { now: NOW })).toEqual([]);
    expect(clusterSignals([makeSignal("empty", "")], { now: NOW })).toHaveLength(1);
  });

  it("keeps each bundled sample story in its own topic", () => {
    const clusters = clusterSignals(SAMPLE_SIGNALS, { now: DATASET_AS_OF });
    const report = clusters.map((cluster) => `${cluster.label}: ${cluster.signals.map((signal) => signal.id).join(",")}`).join("\n");
    expect(clusters, report).toHaveLength(PREFIXES.length);
    for (const prefix of PREFIXES) {
      const ids = SAMPLE_SIGNALS.filter((signal) => signal.id.startsWith(`${prefix}-`)).map((signal) => signal.id).sort();
      const hits = clusters.filter((cluster) => cluster.signals.some((signal) => signal.id.startsWith(`${prefix}-`)));
      expect(hits, report).toHaveLength(1);
      expect(hits[0].signals.map((signal) => signal.id).sort(), report).toEqual(ids);
    }
  });

  it("labels the bundled topics from their sample project names", () => {
    const clusters = clusterSignals(SAMPLE_SIGNALS, { now: DATASET_AS_OF });
    const byPrefix = Object.fromEntries(
      PREFIXES.map((prefix) => {
        const cluster = clusters.find((item) => item.signals.some((signal) => signal.id.startsWith(`${prefix}-`)));
        return [prefix, cluster?.label];
      }),
    );
    expect(byPrefix).toEqual({
      pr: "PocketReason",
      tt: "TaskTape",
      kq: "KernelQuilt",
      gw: "Gatewalk",
      vl: "VidLab",
      wl: "WeightLicense",
      ca: "CertAnswer",
      sd: "Draftcache",
      wm: "Wattmark",
      bl: "Bandline",
      qf: "Queuefair",
    });
    const pocket = clusters.find((cluster) => cluster.label === "PocketReason");
    expect(pocket?.representativeId).toBe("pr-5");
  });

  it("is stable when the sample rows are shuffled", () => {
    const original = membership(SAMPLE_SIGNALS);
    const shuffled = membership(shuffle(SAMPLE_SIGNALS, 7));
    expect([...shuffled.values()].sort()).toEqual([...original.values()].sort());
  });
});

describe("sample dataset", () => {
  it("ships a fixed clock and unique rows at or before that clock", () => {
    const dataset = getSampleDataset();
    expect(dataset.asOf).toBe(DATASET_AS_OF);
    expect(dataset.notice).toBe(SAMPLE_NOTICE);
    expect(dataset.kind).toBe("sample");
    expect(dataset.signals).toHaveLength(49);
    expect(new Set(dataset.signals.map((signal) => signal.id)).size).toBe(49);
    for (const signal of dataset.signals) {
      const stamp = Date.parse(signal.publishedAt);
      expect(Number.isNaN(stamp), signal.id).toBe(false);
      expect(stamp).toBeLessThanOrEqual(Date.parse(dataset.asOf));
      expect(signal.title.length).toBeGreaterThan(0);
      expect(signal.summary.length).toBeGreaterThan(0);
      expect(signal.sampleLocator).toContain(signal.id);
    }
  });

  it("covers 11 Dec through 17 Dec", () => {
    const days = utcDays(SAMPLE_SIGNALS);
    expect(days[0]).toBe("2026-12-11");
    expect(days[days.length - 1]).toBe("2026-12-17");
    expect(days).toHaveLength(7);
    expect(countsByDay(SAMPLE_SIGNALS, days).reduce((sum, count) => sum + count, 0)).toBe(SAMPLE_SIGNALS.length);
  });
});

describe("filters and sort", () => {
  it("filters by source and by text", () => {
    const arxiv = filterSignals(SAMPLE_SIGNALS, ["arxiv"], "");
    expect(arxiv.length).toBeGreaterThan(0);
    expect(arxiv.every((signal) => signal.source === "arxiv")).toBe(true);
    expect(filterSignals(SAMPLE_SIGNALS, [], "PocketReason")).toEqual([]);
    expect(filterSignals(SAMPLE_SIGNALS, ["x", "arxiv", "github", "hackernews"], "Queuefair").map((signal) => signal.id)).toEqual(["qf-1"]);
  });

  it("ranks the bundled topics by velocity, then recent count, then label", () => {
    const labels = sortTopics(clusterSignals(SAMPLE_SIGNALS, { now: DATASET_AS_OF }), "velocity").map((topic) => topic.label);
    expect(labels).toEqual([
      "PocketReason",
      "Gatewalk",
      "KernelQuilt",
      "TaskTape",
      "VidLab",
      "WeightLicense",
      "Bandline",
      "CertAnswer",
      "Draftcache",
      "Queuefair",
      "Wattmark",
    ]);
    const byCount = sortTopics(clusterSignals(SAMPLE_SIGNALS, { now: DATASET_AS_OF }), "signals").map((topic) => topic.label);
    expect(byCount.slice(0, 2)).toEqual(["PocketReason", "Wattmark"]);
  });
});

describe("loaders", () => {
  it("loads the bundled dataset; only the paid X adapter is not configured", async () => {
    const loaded = await sampleLoader.load();
    expect(loaded.signals).toBe(SAMPLE_SIGNALS);
    expect(sampleLoader.status).toBe("ready");
    // Order: X, arXiv, GitHub, Hacker News. X stays off because its API is paid.
    expect(liveLoaders.map((loader) => loader.status)).toEqual([
      "not_configured",
      "ready",
      "ready",
      "ready",
    ]);
    await expect(liveLoaders[0].load()).rejects.toThrow(/not configured/i);
  });
});

function shuffle<T>(items: readonly T[], seed: number): T[] {
  const copy = [...items];
  let state = seed >>> 0;
  for (let index = copy.length - 1; index > 0; index -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const swap = state % (index + 1);
    const current = copy[index];
    copy[index] = copy[swap];
    copy[swap] = current;
  }
  return copy;
}
