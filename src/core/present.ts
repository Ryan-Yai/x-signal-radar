import type { Signal, SourceId } from "../types";
import type { TopicCluster } from "./cluster";

export type TopicSort = "velocity" | "signals" | "latest";

export function filterSignals(
  signals: readonly Signal[],
  sources: readonly SourceId[],
  query: string,
): Signal[] {
  const allowed = new Set(sources);
  const needle = query.trim().toLowerCase();
  return signals.filter((signal) => {
    if (!allowed.has(signal.source)) return false;
    if (!needle) return true;
    return `${signal.title}\n${signal.summary}\n${signal.author}`.toLowerCase().includes(needle);
  });
}

export function sortTopics(topics: readonly TopicCluster[], sort: TopicSort): TopicCluster[] {
  return [...topics].sort((left, right) => {
    if (sort === "signals") {
      return (
        right.signals.length - left.signals.length ||
        right.velocity.score - left.velocity.score ||
        left.label.localeCompare(right.label)
      );
    }
    if (sort === "latest") {
      return (
        latestStamp(right) - latestStamp(left) ||
        right.velocity.score - left.velocity.score ||
        left.label.localeCompare(right.label)
      );
    }
    return (
      right.velocity.score - left.velocity.score ||
      right.velocity.recentCount - left.velocity.recentCount ||
      left.label.localeCompare(right.label)
    );
  });
}

function latestStamp(topic: TopicCluster): number {
  let latest = 0;
  for (const signal of topic.signals) {
    const stamp = Date.parse(signal.publishedAt);
    if (!Number.isNaN(stamp) && stamp > latest) latest = stamp;
  }
  return latest;
}
