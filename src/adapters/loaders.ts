import { getSampleDataset } from "../data/dataset";
import type { SignalDataset } from "../types";

export interface SignalLoader {
  id: string;
  label: string;
  status: "ready" | "not_configured";
  detail: string;
  load(): Promise<SignalDataset>;
}

export const sampleLoader: SignalLoader = {
  id: "sample",
  label: "Bundled sample dataset",
  status: "ready",
  detail: "Fictional signals shipped with the app. Loaded from disk. No network call.",
  async load() {
    return getSampleDataset();
  },
};

export const liveLoaders: readonly SignalLoader[] = [
  {
    id: "live-x",
    label: "X",
    status: "not_configured",
    detail: "No X credentials are bundled. This demo does not call or scrape X.",
    async load() {
      throw new Error("X adapter is not configured. Use the bundled sample dataset.");
    },
  },
  {
    id: "live-arxiv",
    label: "arXiv",
    status: "not_configured",
    detail: "No arXiv client is bundled. This demo does not request arXiv.",
    async load() {
      throw new Error("arXiv adapter is not configured. Use the bundled sample dataset.");
    },
  },
  {
    id: "live-github",
    label: "GitHub Trending",
    status: "not_configured",
    detail: "No GitHub token is bundled. This demo does not request GitHub.",
    async load() {
      throw new Error("GitHub adapter is not configured. Use the bundled sample dataset.");
    },
  },
  {
    id: "live-hackernews",
    label: "Hacker News",
    status: "not_configured",
    detail: "No Hacker News client is bundled. This demo does not request Hacker News.",
    async load() {
      throw new Error("Hacker News adapter is not configured. Use the bundled sample dataset.");
    },
  },
];
