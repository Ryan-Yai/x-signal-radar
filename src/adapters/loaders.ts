import { getSampleDataset } from "../data/dataset";
import type { SignalDataset } from "../types";
import { loadLiveDataset } from "./live";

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
  detail: "Fictional signals shipped with the app. Used as a fallback when live sources are unreachable.",
  async load() {
    return getSampleDataset();
  },
};

export const liveLoader: SignalLoader = {
  id: "live",
  label: "Live signals",
  status: "ready",
  detail: "Hacker News, arXiv, and GitHub fetched through this site's /api/proxy function.",
  load: () => loadLiveDataset(),
};

export const liveLoaders: readonly SignalLoader[] = [
  {
    id: "live-x",
    label: "X",
    status: "not_configured",
    detail: "Not connected: the X API is paid. This app does not call or scrape X.",
    async load() {
      throw new Error("X adapter is not configured. The X API is paid, so X is not connected.");
    },
  },
  {
    id: "live-arxiv",
    label: "arXiv",
    status: "ready",
    detail: "Latest cs.AI / cs.CL / cs.LG papers via the site proxy (arXiv sends no CORS headers).",
    load: () => loadLiveDataset(),
  },
  {
    id: "live-github",
    label: "GitHub Trending",
    status: "ready",
    detail: "Recently pushed topic:llm and topic:ai-agent repositories, most-starred first, via the site proxy.",
    load: () => loadLiveDataset(),
  },
  {
    id: "live-hackernews",
    label: "Hacker News",
    status: "ready",
    detail: "AI/tech stories from the last 7 days via the Algolia API, through the site proxy.",
    load: () => loadLiveDataset(),
  },
];
