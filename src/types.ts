export type SourceId = "x" | "arxiv" | "github" | "hackernews";

export type EngagementKind = "likes" | "comments" | "stars" | "points";

/** Chinese display labels for engagement kinds. */
export const ENGAGEMENT_LABELS: Record<EngagementKind, string> = {
  likes: "点赞",
  comments: "评论",
  stars: "Star",
  points: "分数",
};

/** Display-only engagement count (sample value or live count). Scoring does not read it. */
export interface SampleEngagement {
  kind: EngagementKind;
  count: number;
}

export interface Signal {
  id: string;
  source: SourceId;
  title: string;
  summary: string;
  author: string;
  /** ISO-8601 timestamp of the signal. */
  publishedAt: string;
  /** Link to the signal: a reserved example URL for sample data, the real URL for live data. */
  sampleLocator: string;
  engagement: SampleEngagement;
}

export interface SignalDataset {
  id: string;
  label: string;
  kind: "sample" | "live";
  /** Clock used for every velocity score in this dataset (fixed for sample, fetch time for live). */
  asOf: string;
  notice: string;
  signals: Signal[];
}
