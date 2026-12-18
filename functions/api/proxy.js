// Cloudflare Pages Function: same-origin proxy for the live signal sources.
//
// Allowlist only — the upstream URL is built here from the `source` name, so
// this cannot be used as an open proxy. Reasons for proxying instead of
// calling the APIs from the browser:
// - arXiv sends no CORS headers, so browsers block direct calls.
// - The upstream APIs can be slow or unreachable from some networks; the
//   browser only needs to reach this site's own domain.
// - Short edge caching keeps us inside GitHub's unauthenticated rate limit.

const DAY_MS = 24 * 60 * 60 * 1000;
const UPSTREAM_HEADERS = {
  "User-Agent": "x-signal-radar (https://github.com/Ryan-Yai/x-signal-radar)",
};
const CACHE = { cacheTtl: 900, cacheEverything: true };

function hnUrl() {
  const weekAgoSeconds = Math.floor((Date.now() - 7 * DAY_MS) / 1000);
  const params = new URLSearchParams({
    tags: "story",
    hitsPerPage: "1000",
    numericFilters: `created_at_i>${weekAgoSeconds}`,
  });
  return `https://hn.algolia.com/api/v1/search_by_date?${params}`;
}

function arxivUrl() {
  const params = new URLSearchParams({
    search_query: "cat:cs.AI OR cat:cs.CL OR cat:cs.LG",
    start: "0",
    max_results: "80",
    sortBy: "submittedDate",
    sortOrder: "descending",
  });
  return `https://export.arxiv.org/api/query?${params}`;
}

function githubUrl(topic) {
  const weekAgoDate = new Date(Date.now() - 7 * DAY_MS).toISOString().slice(0, 10);
  const params = new URLSearchParams({
    q: `topic:${topic} pushed:>${weekAgoDate}`,
    sort: "stars",
    order: "desc",
    per_page: "50",
  });
  return `https://api.github.com/search/repositories?${params}`;
}

async function fetchUpstream(url, accept) {
  const response = await fetch(url, {
    headers: { ...UPSTREAM_HEADERS, Accept: accept },
    cf: CACHE,
  });
  if (!response.ok) throw new Error(`upstream returned ${response.status}`);
  return response;
}

// GitHub search does not support OR between topic qualifiers, so query both
// topics and merge, de-duplicated by repository id, most-starred first.
async function githubBody() {
  const responses = await Promise.all([
    fetchUpstream(githubUrl("llm"), "application/json"),
    fetchUpstream(githubUrl("ai-agent"), "application/json"),
  ]);
  const payloads = await Promise.all(responses.map((response) => response.json()));
  const byId = new Map();
  for (const payload of payloads) {
    for (const item of payload.items ?? []) byId.set(item.id, item);
  }
  const items = [...byId.values()]
    .sort((a, b) => (b.stargazers_count ?? 0) - (a.stargazers_count ?? 0))
    .slice(0, 50);
  return JSON.stringify({ total_count: items.length, items });
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const source = url.searchParams.get("source");
  if (source !== "hn" && source !== "arxiv" && source !== "github") {
    return Response.json(
      { error: "Unknown source. Use source=hn, source=arxiv, or source=github." },
      { status: 400 },
    );
  }

  let body;
  try {
    if (source === "github") {
      body = await githubBody();
    } else if (source === "arxiv") {
      body = await (await fetchUpstream(arxivUrl(), "application/atom+xml")).text();
    } else {
      body = await (await fetchUpstream(hnUrl(), "application/json")).text();
    }
  } catch {
    return Response.json({ error: `Upstream ${source} request failed.` }, { status: 502 });
  }

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type":
        source === "arxiv" ? "application/atom+xml; charset=utf-8" : "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=900, s-maxage=900",
    },
  });
}
