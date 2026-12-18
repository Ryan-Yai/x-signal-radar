import { describe, expect, it } from "vitest";
import { isAiTitle, loadLiveDataset, mapArxiv, mapGithub, mapHackerNews } from "../adapters/live";

describe("mapHackerNews", () => {
  it("keeps AI stories with enough points and drops the rest", () => {
    const signals = mapHackerNews({
      hits: [
        {
          objectID: "101",
          title: "OpenAI releases a new GPT model",
          url: "https://example.com/gpt",
          author: "alice",
          points: 120,
          num_comments: 45,
          created_at: "2026-12-18T01:00:00.000Z",
        },
        {
          objectID: "102",
          title: "Ask HN: best mechanical keyboard?",
          url: "",
          author: "bob",
          points: 80,
          num_comments: 200,
          created_at: "2026-12-18T02:00:00.000Z",
        },
        {
          objectID: "103",
          title: "A tiny LLM inference trick",
          url: "",
          author: "carol",
          points: 2,
          num_comments: 0,
          created_at: "2026-12-18T03:00:00.000Z",
        },
        {
          objectID: "104",
          title: "Claude agents in production",
          url: "",
          author: "dan",
          points: 30,
          num_comments: 12,
          created_at: "2026-12-18T04:00:00.000Z",
        },
      ],
    });
    expect(signals.map((signal) => signal.id)).toEqual(["hn-101", "hn-104"]);
    expect(signals[0].engagement).toEqual({ kind: "points", count: 120 });
    expect(signals[0].sampleLocator).toBe("https://example.com/gpt");
    // No story URL falls back to the HN item page.
    expect(signals[1].sampleLocator).toBe("https://news.ycombinator.com/item?id=104");
  });

  it("keyword filter matches whole words only", () => {
    expect(isAiTitle("AI model ships")).toBe(true);
    expect(isAiTitle("Said the sailor to the captain")).toBe(false);
    expect(isAiTitle("New GPU cluster announced")).toBe(true);
  });
});

describe("mapArxiv", () => {
  it("parses Atom entries and decodes XML entities", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>http://arxiv.org/abs/2612.01234v1</id>
    <title>Agents &amp; Tools: A &lt;Survey&gt; of
      Tool Use</title>
    <summary>We study agents &amp; tools. It&#39;s a survey &quot;of surveys&quot;.</summary>
    <published>2026-12-17T17:59:59Z</published>
    <author><name>Jane Doe</name></author>
    <author><name>John Roe</name></author>
  </entry>
  <entry>
    <id>http://arxiv.org/abs/2612.05678v2</id>
    <title>Second Paper</title>
    <summary>Short abstract.</summary>
    <published>2026-12-16T10:00:00Z</published>
    <author><name>Solo Author</name></author>
  </entry>
</feed>`;
    const signals = mapArxiv(xml);
    expect(signals).toHaveLength(2);
    expect(signals[0].id).toBe("arxiv-2612.01234v1");
    expect(signals[0].title).toBe("Agents & Tools: A <Survey> of Tool Use");
    expect(signals[0].summary).toContain("It's a survey \"of surveys\".");
    expect(signals[0].author).toBe("Jane Doe, John Roe");
    expect(signals[0].sampleLocator).toBe("https://arxiv.org/abs/2612.01234v1");
    expect(signals[0].publishedAt).toBe("2026-12-17T17:59:59.000Z");
  });

  it("returns nothing for an empty feed", () => {
    expect(mapArxiv("<feed></feed>")).toEqual([]);
  });
});

describe("mapGithub", () => {
  it("maps repositories with stars and pushed_at", () => {
    const signals = mapGithub({
      items: [
        {
          id: 42,
          name: "agent-kit",
          full_name: "acme/agent-kit",
          description: "Build LLM agents fast",
          html_url: "https://github.com/acme/agent-kit",
          stargazers_count: 1234,
          pushed_at: "2026-12-18T05:00:00Z",
          topics: ["llm", "ai-agent"],
          owner: { login: "acme" },
        },
        { id: 43, name: "broken", full_name: "", pushed_at: "" },
      ],
    });
    expect(signals).toHaveLength(1);
    expect(signals[0].title).toBe("agent-kit: Build LLM agents fast");
    expect(signals[0].engagement).toEqual({ kind: "stars", count: 1234 });
    expect(signals[0].author).toBe("acme");
    expect(signals[0].publishedAt).toBe("2026-12-18T05:00:00.000Z");
  });
});

describe("loadLiveDataset", () => {
  function fakeFetch(routes: Record<string, () => Response>): typeof fetch {
    return (async (input: RequestInfo | URL) => {
      const url = String(input);
      const source = new URL(url, "https://radar.example").searchParams.get("source") ?? "";
      const route = routes[source];
      if (!route) return new Response("nope", { status: 404 });
      return route();
    }) as typeof fetch;
  }

  it("merges sources and tolerates one failing", async () => {
    const fetchFn = fakeFetch({
      hn: () =>
        Response.json({
          hits: [
            {
              objectID: "1",
              title: "GPT model news",
              url: "https://example.com",
              author: "a",
              points: 50,
              num_comments: 5,
              created_at: "2026-12-18T01:00:00.000Z",
            },
          ],
        }),
      arxiv: () => new Response("boom", { status: 502 }),
      github: () =>
        Response.json({
          items: [
            {
              id: 7,
              name: "llm-tool",
              full_name: "acme/llm-tool",
              description: "LLM tooling",
              html_url: "https://github.com/acme/llm-tool",
              stargazers_count: 10,
              pushed_at: "2026-12-18T02:00:00Z",
              topics: ["llm"],
              owner: { login: "acme" },
            },
          ],
        }),
    });
    const dataset = await loadLiveDataset(fetchFn);
    expect(dataset.kind).toBe("live");
    expect(dataset.signals.map((signal) => signal.id)).toEqual(["hn-1", "gh-7"]);
    expect(dataset.notice).toContain("arXiv did not respond");
    expect(dataset.notice).toContain("X is not connected");
  });

  it("throws when every source fails so the caller can fall back", async () => {
    const fetchFn = fakeFetch({
      hn: () => new Response("boom", { status: 502 }),
      arxiv: () => new Response("boom", { status: 502 }),
      github: () => new Response("boom", { status: 502 }),
    });
    await expect(loadLiveDataset(fetchFn)).rejects.toThrow(/no signals/);
  });
});
