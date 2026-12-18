import type { SourceId } from "./types";

export const SOURCE_ORDER: readonly SourceId[] = ["x", "arxiv", "github", "hackernews"];

export const SOURCE_META: Record<SourceId, { label: string; short: string }> = {
  x: { label: "X", short: "X" },
  arxiv: { label: "arXiv", short: "arXiv" },
  github: { label: "GitHub Trending", short: "GitHub" },
  hackernews: { label: "Hacker News", short: "HN" },
};
