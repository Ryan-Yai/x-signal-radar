export type SourceId = "x" | "arxiv" | "github" | "hackernews";

export type EngagementKind = "likes" | "comments" | "stars" | "points";

/** Display-only count stored in the sample file. Scoring does not read it. */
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
  /** ISO-8601 timestamp. The demo treats this as the signal's sample time. */
  publishedAt: string;
  /** Reserved example URL. The app does not fetch it. */
  sampleLocator: string;
  engagement: SampleEngagement;
}

export interface SignalDataset {
  id: string;
  label: string;
  kind: "sample";
  /** Fixed clock used for every velocity score in this dataset. */
  asOf: string;
  notice: string;
  signals: Signal[];
}
