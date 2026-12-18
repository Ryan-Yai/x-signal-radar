import type { Signal, SignalDataset } from "../types";

/**
 * Live adapters for Hacker News, arXiv, and GitHub.
 *
 * The browser never calls those APIs directly. It calls the same-origin
 * Cloudflare Pages Function at /api/proxy (see functions/api/proxy.js),
 * which builds the upstream query server-side. That avoids arXiv's missing
 * CORS headers and keeps the page working where the upstream APIs are slow
 * or unreachable from the browser. X is not connected: its API is paid.
 */

const AI_KEYWORDS = [
  "ai",
  "llm",
  "llms",
  "gpt",
  "chatgpt",
  "claude",
  "gemini",
  "grok",
  "openai",
  "anthropic",
  "deepmind",
  "deepseek",
  "llama",
  "mistral",
  "qwen",
  "copilot",
  "chatbot",
  "agent",
  "agents",
  "agentic",
  "neural",
  "transformer",
  "diffusion",
  "inference",
  "embedding",
  "embeddings",
  "robot",
  "robots",
  "robotics",
  "gpu",
  "gpus",
  "nvidia",
  "chip",
  "chips",
  "model",
  "models",
];

const AI_TITLE_PATTERN = new RegExp(`\\b(${AI_KEYWORDS.join("|")})\\b`, "i");

export function isAiTitle(title: string): boolean {
  return AI_TITLE_PATTERN.test(title);
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

/** Map a Hacker News Algolia search_by_date response to signals. */
export function mapHackerNews(json: unknown): Signal[] {
  const hits = asRecord(json).hits;
  if (!Array.isArray(hits)) return [];
  const signals: Signal[] = [];
  for (const raw of hits) {
    const hit = asRecord(raw);
    const title = asString(hit.title).trim();
    const points = asNumber(hit.points);
    const createdAt = asString(hit.created_at);
    if (!title || points < 3 || !createdAt || !isAiTitle(title)) continue;
    const objectId = asString(hit.objectID);
    const url = asString(hit.url) || `https://news.ycombinator.com/item?id=${objectId}`;
    signals.push({
      id: `hn-${objectId}`,
      source: "hackernews",
      title,
      summary: `${points} points · ${asNumber(hit.num_comments)} comments on Hacker News`,
      author: asString(hit.author) || "unknown",
      publishedAt: new Date(createdAt).toISOString(),
      sampleLocator: url,
      engagement: { kind: "points", count: points },
    });
  }
  return signals;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function xmlField(entry: string, tag: string): string {
  const match = entry.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return match ? decodeXmlEntities(match[1]).replace(/\s+/g, " ").trim() : "";
}

/** Map an arXiv Atom feed to signals. Regex parsing keeps this usable in node tests. */
export function mapArxiv(xmlText: string): Signal[] {
  const entries = xmlText.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
  const signals: Signal[] = [];
  for (const entry of entries) {
    const idUrl = xmlField(entry, "id");
    const title = xmlField(entry, "title");
    const published = xmlField(entry, "published");
    if (!idUrl || !title || !published) continue;
    const arxivId = idUrl.replace(/^https?:\/\/arxiv\.org\/abs\//, "");
    const authors = [...entry.matchAll(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/g)].map(
      (match) => decodeXmlEntities(match[1]).trim(),
    );
    signals.push({
      id: `arxiv-${arxivId}`,
      source: "arxiv",
      title,
      summary: truncate(xmlField(entry, "summary"), 280),
      author: authors.length > 0 ? authors.join(", ") : "unknown",
      publishedAt: new Date(published).toISOString(),
      sampleLocator: idUrl.replace(/^http:/, "https:"),
      // arXiv has no public engagement count; 0 comments keeps the shape honest.
      engagement: { kind: "comments", count: 0 },
    });
  }
  return signals;
}

/** Map a GitHub repository search response to signals. */
export function mapGithub(json: unknown): Signal[] {
  const items = asRecord(json).items;
  if (!Array.isArray(items)) return [];
  const signals: Signal[] = [];
  for (const raw of items) {
    const repo = asRecord(raw);
    const fullName = asString(repo.full_name);
    const pushedAt = asString(repo.pushed_at);
    if (!fullName || !pushedAt) continue;
    const description = asString(repo.description).trim();
    const name = asString(repo.name) || fullName;
    const topics = Array.isArray(repo.topics) ? repo.topics.filter((t): t is string => typeof t === "string") : [];
    signals.push({
      id: `gh-${asNumber(repo.id)}`,
      source: "github",
      title: truncate(description ? `${name}: ${description}` : name, 140),
      summary: truncate(
        [fullName, description, topics.length > 0 ? `Topics: ${topics.join(", ")}` : ""]
          .filter(Boolean)
          .join(" · "),
        280,
      ),
      author: asString(asRecord(repo.owner).login) || fullName.split("/")[0] || "unknown",
      publishedAt: new Date(pushedAt).toISOString(),
      sampleLocator: asString(repo.html_url) || `https://github.com/${fullName}`,
      engagement: { kind: "stars", count: asNumber(repo.stargazers_count) },
    });
  }
  return signals;
}

interface LiveSource {
  key: "hn" | "arxiv" | "github";
  label: string;
  parse: (response: Response) => Promise<Signal[]>;
}

const LIVE_SOURCES: LiveSource[] = [
  {
    key: "hn",
    label: "Hacker News",
    parse: async (response) => mapHackerNews(await response.json()),
  },
  {
    key: "arxiv",
    label: "arXiv",
    parse: async (response) => mapArxiv(await response.text()),
  },
  {
    key: "github",
    label: "GitHub",
    parse: async (response) => mapGithub(await response.json()),
  },
];

/**
 * Fetch live signals through the same-origin proxy. A single source failing
 * is tolerated; this throws only when every source fails or returns nothing,
 * so the caller can fall back to the bundled sample dataset.
 */
export async function loadLiveDataset(fetchFn: typeof fetch = fetch): Promise<SignalDataset> {
  const settled = await Promise.allSettled(
    LIVE_SOURCES.map(async (source) => {
      const response = await fetchFn(`/api/proxy?source=${source.key}`);
      if (!response.ok) throw new Error(`${source.label} proxy returned ${response.status}`);
      return { source, signals: await source.parse(response) };
    }),
  );

  const okLabels: string[] = [];
  const failedLabels: string[] = [];
  const byId = new Map<string, Signal>();
  settled.forEach((result, index) => {
    const label = LIVE_SOURCES[index].label;
    if (result.status === "fulfilled" && result.value.signals.length > 0) {
      okLabels.push(label);
      for (const signal of result.value.signals) byId.set(signal.id, signal);
    } else {
      failedLabels.push(label);
    }
  });

  const signals = [...byId.values()].sort((a, b) =>
    a.publishedAt < b.publishedAt ? -1 : a.publishedAt > b.publishedAt ? 1 : 0,
  );
  if (signals.length === 0) {
    throw new Error(`Live sources returned no signals (failed: ${failedLabels.join(", ") || "none"})`);
  }

  const fetchedAt = new Date().toISOString();
  const failureNote =
    failedLabels.length > 0 ? ` ${failedLabels.join(", ")} did not respond and is missing from this view.` : "";
  return {
    id: "live",
    label: `Live signals (${okLabels.join(", ")})`,
    kind: "live",
    asOf: fetchedAt,
    notice:
      `Live data fetched ${fetchedAt} from ${okLabels.join(", ")} via this site's proxy. ` +
      `X is not connected (its API is paid). Scores describe acceleration inside this fetched set, ` +
      `not audience size on any platform.${failureNote}`,
    signals,
  };
}
