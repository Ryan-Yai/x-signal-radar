import { describe, expect, it } from "vitest";
import { briefFilename, renderBrief } from "../core/brief";
import { clusterSignals } from "../core/cluster";
import { DATASET_AS_OF, SAMPLE_NOTICE } from "../data/dataset";
import { SAMPLE_SIGNALS } from "../data/sampleSignals";

describe("renderBrief", () => {
  it("exports the PocketReason score from the sample signals", () => {
    const topic = clusterSignals(SAMPLE_SIGNALS, { now: DATASET_AS_OF }).find((cluster) => cluster.label === "PocketReason");
    if (!topic) throw new Error("PocketReason missing");
    const markdown = renderBrief(topic, { notice: SAMPLE_NOTICE });

    expect(markdown.startsWith("# Research brief: PocketReason")).toBe(true);
    expect(markdown).toContain(SAMPLE_NOTICE);
    expect(markdown).toContain("Velocity score: 86");
    expect(markdown).toContain("Sample signals in this topic: 7");
    expect(markdown).toContain("pr-7");
    expect(markdown).toContain("https://example.com/x-signal-radar/sample/pr-7");
    expect(markdown).toContain("Sample comments: 7");
    expect(markdown).toContain("bundled sample dataset");
    expect(markdown).toContain("0.50");
    expect(markdown.toLowerCase()).not.toContain("accuracy");
    expect(briefFilename(topic)).toBe("x-signal-radar-pocketreason.md");
  });
});
