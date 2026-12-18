import { SOURCE_META } from "../sources";
import { ENGAGEMENT_LABELS, type Signal } from "../types";
import { CLUSTER_THRESHOLD, type TopicCluster } from "./cluster";
import { VELOCITY, formatScoreMath } from "./velocity";
import { slugify } from "./series";

export interface BriefInput {
  notice: string;
  /** Defaults to "sample" so older callers keep the sample wording. */
  kind?: "sample" | "live";
}

export function renderBrief(topic: TopicCluster, input: BriefInput): string {
  const live = input.kind === "live";
  const velocity = topic.velocity;
  const representative = topic.signals.find((signal) => signal.id === topic.representativeId) ?? topic.signals[0];
  const newestFirst = [...topic.signals].sort((left, right) => (left.publishedAt < right.publishedAt ? 1 : left.publishedAt > right.publishedAt ? -1 : left.id < right.id ? -1 : 1));
  const sources = topic.sources.map((source) => SOURCE_META[source].label).join("、");
  const recentSources = recentSourceLabels(topic);
  const first = topic.signals[0];
  const last = topic.signals[topic.signals.length - 1];
  const terms = topic.sharedTerms.join("、");
  const lines = [
    `# 研究简报：${topic.label}`,
    "",
    `> ${input.notice}`,
    "",
    live
      ? "由 x-signal-radar 根据 Hacker News、arXiv、GitHub 的实时信号生成（X 未连接）。"
      : "由 x-signal-radar 根据内置示例数据生成。",
    `数据时钟：${velocity.now}`,
    `话题 ID：${topic.id}`,
    "",
    "## 概览",
    "",
    `- 话题热度分：${velocity.score}`,
    live ? `- 本话题信号：${topic.signals.length} 条` : `- 本话题示例信号：${topic.signals.length} 条`,
    `- 涉及来源：${sources || "无"}`,
    `- 首条信号：${first ? first.publishedAt : "无"}`,
    `- 最新信号：${last ? last.publishedAt : "无"}`,
    `- 代表标题：${representative ? representative.title : "无"}`,
    "",
    `## 为什么是 ${velocity.score} 分`,
    "",
    "分数比较的是截止到数据时钟的两个 48 小时窗口。恰好落在边界上的信号算进较早的一边。",
    "",
    `- 近48小时窗口：${velocity.recentStart} 之后至 ${velocity.now}（${velocity.recentHours} 小时）：${velocity.recentCount} 条信号`,
    `- 前48小时窗口：${velocity.priorStart} 之后至 ${velocity.recentStart}（${velocity.priorHours} 小时）：${velocity.priorCount} 条信号`,
    `- 两个窗口之外的更早信号：${velocity.olderCount} 条`,
    `- 热度：${velocity.heat.toFixed(4)}。近48小时信号数除以两个窗口内的信号总数；窗口为空时为 0。`,
    `- 动量：${velocity.momentum.toFixed(4)}。(近48小时 − 前48小时) / (近48小时 + 前48小时)。两个窗口内至少有一条信号时，动量 = 2 × 热度 − 1；否则为 0。`,
    `- 样本支撑：${velocity.support.toFixed(4)}。min(1，两个窗口内信号数 / ${VELOCITY.supportCap})。`,
    `- 调整后热度：${velocity.heatAdjusted.toFixed(4)}。0.5 + (热度 − 0.5) × 样本支撑；两个窗口都为空时为 0。样本支撑会把样本太少的话题拉向中性值。`,
    `- 数量：${velocity.volume.toFixed(4)}。近48小时信号数 / ${VELOCITY.volumeCap}，封顶为 1。`,
    `- 来源广度：${velocity.breadth.toFixed(4)}。近48小时内的不同来源数 / ${VELOCITY.breadthCap}，封顶为 1。近48小时来源：${recentSources || "无"}。`,
    `- 合成：${formatScoreMath(velocity)}`,
    "",
    live
      ? "每条信号后面列了抓取到的互动数，它们不参与计分。"
      : "每条信号后面列了示例互动数，它们不参与计分。",
    "",
    "## 标题共同词",
    "",
    terms || "无重复的标题词。",
    "",
    "## 信号",
    "",
    ...newestFirst.flatMap((signal) => signalBlock(signal, live)),
    "## 方法",
    "",
    live
      ? "1. 信号经本站代理从 Hacker News、arXiv、GitHub 实时抓取。X 因 API 收费未连接。"
      : "1. 本简报使用内置示例数据。Hacker News、arXiv、GitHub 的实时数据源存在，但未用于本简报；X 未连接。",
    "2. 聚类只看标题。文本先转小写，连字符词既保留整体也拆开，做轻量复数还原，并用停用词表去掉功能词。",
    `3. 两条标题共享的规范化词少于两个时相似度为 0；否则相似度等于共享词数除以较短标题的词数。`,
    `4. 话题用平均链接层次聚类合并，平均两两相似度不低于 ${CLUSTER_THRESHOLD.toFixed(2)} 时继续合并。`,
    live
      ? "5. 话题热度分以上面的抓取时间作为时钟。"
      : "5. 话题热度分使用上面的数据时钟，不是你机器上的实际时间。",
    "",
    "## 怎么读这份简报",
    "",
    live
      ? "分数描述的是这批抓取数据内部的加速情况。分数高说明这个话题的信号集中涌进了近48小时窗口，不代表任何平台上的受众规模。"
      : "分数描述的是这份示例文件内部的加速情况。分数高说明这个话题的示例信号集中涌进了近48小时窗口，不代表文件之外的受众规模。",
    "",
  ];
  return lines.join("\n");
}

export function briefFilename(topic: TopicCluster): string {
  return `x-signal-radar-${slugify(topic.labelToken)}.md`;
}

function recentSourceLabels(topic: TopicCluster): string {
  const start = Date.parse(topic.velocity.recentStart);
  const end = Date.parse(topic.velocity.now);
  const sources = topic.sources.filter((source) =>
    topic.signals.some((signal) => {
      const stamp = Date.parse(signal.publishedAt);
      return signal.source === source && stamp > start && stamp <= end;
    }),
  );
  return sources.map((source) => SOURCE_META[source].label).join("、");
}

function signalBlock(signal: Signal, live: boolean): string[] {
  const engagement = ENGAGEMENT_LABELS[signal.engagement.kind];
  return [
    `### ${signal.id} · ${SOURCE_META[signal.source].label} · ${signal.publishedAt}`,
    "",
    `**${signal.title}**`,
    "",
    signal.summary,
    "",
    `- 作者：${signal.author}`,
    live ? `- ${engagement}：${signal.engagement.count}` : `- 示例${engagement}：${signal.engagement.count}`,
    live ? `- 原文链接：${signal.sampleLocator}` : `- 示例链接：${signal.sampleLocator}`,
    "",
  ];
}
