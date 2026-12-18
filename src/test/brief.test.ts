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

    expect(markdown.startsWith("# 研究简报：PocketReason")).toBe(true);
    expect(markdown).toContain(SAMPLE_NOTICE);
    expect(markdown).toContain("话题热度分：86");
    expect(markdown).toContain("本话题示例信号：7 条");
    expect(markdown).toContain("pr-7");
    expect(markdown).toContain("https://example.com/x-signal-radar/sample/pr-7");
    expect(markdown).toContain("示例评论：7");
    expect(markdown).toContain("内置示例数据");
    expect(markdown).toContain("0.50");
    expect(markdown.toLowerCase()).not.toContain("accuracy");
    expect(briefFilename(topic)).toBe("x-signal-radar-pocketreason.md");
  });
});
