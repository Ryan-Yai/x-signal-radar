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
  label: "内置示例数据",
  status: "ready",
  detail: "应用自带的虚构信号，实时数据源连不上时作为回退显示。",
  async load() {
    return getSampleDataset();
  },
};

export const liveLoader: SignalLoader = {
  id: "live",
  label: "实时信号",
  status: "ready",
  detail: "Hacker News、arXiv、GitHub 经本站 /api/proxy 函数抓取。",
  load: () => loadLiveDataset(),
};

export const liveLoaders: readonly SignalLoader[] = [
  {
    id: "live-x",
    label: "X",
    status: "not_configured",
    detail: "未连接：X 的 API 收费，本应用不调用也不抓取 X。",
    async load() {
      throw new Error("X 数据源未连接：X 的 API 收费。");
    },
  },
  {
    id: "live-arxiv",
    label: "arXiv",
    status: "ready",
    detail: "最新 cs.AI / cs.CL / cs.LG 论文，经本站代理获取（arXiv 不返回跨域头）。",
    load: () => loadLiveDataset(),
  },
  {
    id: "live-github",
    label: "GitHub Trending",
    status: "ready",
    detail: "近期有更新的 topic:llm 与 topic:ai-agent 仓库，按 Star 数排序，经本站代理获取。",
    load: () => loadLiveDataset(),
  },
  {
    id: "live-hackernews",
    label: "Hacker News",
    status: "ready",
    detail: "最近 7 天的 AI/科技帖子，经本站代理调用 Algolia 接口获取。",
    load: () => loadLiveDataset(),
  },
];
