import type { Signal, SourceId } from "../types";
import type { TopicCluster } from "./cluster";

export function utcDays(signals: readonly Pick<Signal, "publishedAt">[]): string[] {
  const stamps = signals.map((signal) => Date.parse(signal.publishedAt)).filter((stamp) => !Number.isNaN(stamp));
  if (stamps.length === 0) return [];
  const start = Date.parse(`${new Date(Math.min(...stamps)).toISOString().slice(0, 10)}T00:00:00.000Z`);
  const end = Date.parse(`${new Date(Math.max(...stamps)).toISOString().slice(0, 10)}T00:00:00.000Z`);
  const days: string[] = [];
  for (let stamp = start; stamp <= end; stamp += 24 * 60 * 60 * 1000) {
    days.push(new Date(stamp).toISOString().slice(0, 10));
  }
  return days;
}

export function countsByDay(signals: readonly Pick<Signal, "publishedAt">[], days: readonly string[]): number[] {
  const counts = new Map(days.map((day) => [day, 0]));
  for (const signal of signals) {
    const day = signal.publishedAt.slice(0, 10);
    if (counts.has(day)) counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return days.map((day) => counts.get(day) ?? 0);
}

export function peakDailyCount(topics: readonly TopicCluster[], days: readonly string[]): number {
  let peak = 1;
  for (const topic of topics) {
    for (const count of countsByDay(topic.signals, days)) peak = Math.max(peak, count);
  }
  return peak;
}

export function sourceCounts(signals: readonly Signal[]): Record<SourceId, number> {
  return {
    x: signals.filter((signal) => signal.source === "x").length,
    arxiv: signals.filter((signal) => signal.source === "arxiv").length,
    github: signals.filter((signal) => signal.source === "github").length,
    hackernews: signals.filter((signal) => signal.source === "hackernews").length,
  };
}

export function slugify(value: string): string {
  const slug = value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return slug || "topic";
}
