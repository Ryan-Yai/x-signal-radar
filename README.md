# x-signal-radar

x-signal-radar is a topic radar for AI and tech signals. It groups near-duplicate headlines, scores how much each topic sped up, and exports a short Markdown research brief.

In live mode it fetches real signals from Hacker News, arXiv, and GitHub through a same-origin Cloudflare Pages Function proxy (`functions/api/proxy.js`) — no API keys needed. X is not connected because its API is paid. If the live sources are unreachable (for example under plain `npm run dev`, where `/api/proxy` does not exist), the app falls back to a bundled set of 49 fictional sample signals and says so in the banner.

## 中文简介

x-signal-radar 是一个 AI / 技术话题雷达。实时模式下，它通过同源的 Cloudflare Pages Function 代理（`functions/api/proxy.js`）抓取 Hacker News、arXiv 和 GitHub 的真实信号，不需要 API key。X 没有接入，因为它的 API 收费。如果实时源连不上（比如本地直接 `npm run dev` 时没有 `/api/proxy`），页面会自动回退到仓库自带的 49 条虚构示例信号，并在横幅里明说。

程序只对标题做归一化，用平均链接层次聚类把相近标题收成话题，再比较最近 48 小时与再往前 48 小时的数量，得到 0 到 100 的 velocity score。选中话题后可以导出一份 Markdown 研究简报。分数描述的是这批信号内部的加速情况，不能当成任何平台的真实热度或准确率。

## Live data and sample fallback

Live mode loads three sources through `/api/proxy?source=hn|arxiv|github`:

- **Hacker News** — stories from the last 7 days (Algolia API), filtered to AI/tech titles with at least 3 points.
- **arXiv** — the latest cs.AI / cs.CL / cs.LG papers. arXiv sends no CORS headers, which is one reason the proxy exists.
- **GitHub** — repositories under `topic:llm` and `topic:ai-agent` pushed in the last 7 days, most-starred first. GitHub search cannot OR topic qualifiers, so the proxy queries both and merges.

A single source failing is tolerated and noted in the banner; the app only falls back when every source fails or returns nothing. The velocity clock in live mode is the fetch time.

The fallback is the bundled sample: 49 fictional signals with fixed timestamps and a dataset clock of **17 Dec 2026, 18:00 UTC**. The banner and every brief state which mode produced the numbers. Engagement counts (points, stars, comments) are shown per signal and are not inputs to the score.

## Screenshots

These images are from a local run against the bundled sample file, so they show sample mode.

![Topic list, source filters, and the PocketReason velocity breakdown](docs/screenshots/overview.png)

![PocketReason score arithmetic: 5 recent signals, 1 prior signal, score 86](docs/screenshots/topic-detail.png)

![Markdown research brief with the sample-data notice and a download button](docs/screenshots/research-brief.png)

![arXiv filter reclusters the sample and rescores the remaining titles](docs/screenshots/source-filter.png)

![Narrow layout with the sample banner and source filters](docs/screenshots/mobile.png)

## Quick start

Node.js 20 or newer.

```bash
npm install
npm test
npm run dev
```

Open the URL Vite prints. The default is [http://127.0.0.1:5173/](http://127.0.0.1:5173/). Plain `npm run dev` has no `/api/proxy`, so it shows the sample fallback. To run live mode locally, build first and serve with Wrangler, which runs the Pages Function:

```bash
npm run build
npx wrangler pages dev dist
```

```bash
npm run build
npm run preview
```

`npm test` runs the clustering, scoring, brief, and live-adapter mapper tests. `npm run typecheck` is `tsc --noEmit`, and the production build runs that check before Vite bundles the app.

## Using the radar

The left column filters the current dataset (live or sample). Source checkboxes and the search box run **before** clustering, so turning a source off can shrink or split a topic. Press `/` to focus search.

The middle column ranks topics. The default sort is the velocity score, then the recent-window count, then the label. Each card shows the score, the representative headline, the sources in the cluster, and a per-day sparkline. Sparklines in the list share one vertical scale.

The right column is the selected topic:

- **Recent / Prior / Earlier** are counts against the dataset clock (fetch time in live mode, fixed clock in sample mode).
- **Adjusted heat, volume, breadth, and support** are the four components of the score.
- The equation under the meters is the number the ring displays.
- **Shared title terms** are the normalized words the cluster has in common.
- **Download Markdown** saves a research brief. **Copy brief** writes the same text to the clipboard.

The sidebar lists the live adapters: Hacker News, arXiv, and GitHub are connected through the proxy; X is listed as not configured because its API is paid. The app does not scrape X.

## Architecture

```
live HN / arXiv / GitHub via /api/proxy   (sample fallback if unreachable)
        |
        v
source filter + text search
        |
        v
normalize titles  ->  average-link clustering
        |
        v
velocity score
        |
        +--> topic list and detail
        +--> Markdown brief
```

A fuller walkthrough, including the worked PocketReason and Wattmark arithmetic, is in [docs/architecture.md](docs/architecture.md).

### Clustering

Titles are lowercased. Hyphenated words are kept whole and also split. A light plural trim makes `proofs` match `proof`. A stoplist removes function words and a few generic words such as `model` and `sample`.

Two titles score 0 unless they share at least two of those words. Otherwise the score is the shared-word count divided by the length of the shorter title. Groups merge with average-link clustering while that average stays at or above **0.50**. One shared word does not glue two stories together: `gpu` shows up in both PocketReason and Bandline, and those topics stay separate.

The label is the word that appears in the most headlines in the topic. Ties prefer a mixed-case name such as PocketReason.

### Velocity score

Two 48-hour windows end at the dataset clock. A signal exactly on a boundary counts toward the older window.

```
r = signals in the recent window
p = signals in the prior window
n = r + p

heat     = 0 if n = 0, else r / n
support  = min(1, n / 3)
adjusted = 0 if n = 0, else 0.5 + (heat - 0.5) × support
volume   = min(1, r / 6)
breadth  = min(1, distinct recent sources / 4)

score    = round(55 × adjusted + 30 × volume + 15 × breadth)
```

Heat is the share of in-window signals that arrived recently. Support holds a thin sample near the neutral value 0.5 until three signals sit in the two windows. Volume and breadth then account for how many signals arrived and how many sources they came from. The weights sum to 100, and each component is capped at 1, so the score stays in 0–100.

On the bundled file, PocketReason scores **86** (5 recent, 1 prior, 4 sources) and Wattmark scores **23** (1 recent, 3 prior, 1 source). Those two results are locked by tests. The arithmetic is written out in [docs/architecture.md](docs/architecture.md).

The score describes acceleration inside this sample file. A higher score means more of that topic's sample signals landed in the recent window, with enough volume and source breadth to count.

### Adapters

`src/adapters/loaders.ts` defines a small loader interface. `sampleLoader` returns the bundled dataset; `liveLoader` calls `loadLiveDataset` in `src/adapters/live.ts`, which fetches `/api/proxy` for Hacker News, arXiv, and GitHub and maps each response to signals. The X loader still rejects with "not configured" because the X API is paid. `functions/api/proxy.js` is the Cloudflare Pages Function behind `/api/proxy`: an allowlist proxy that builds each upstream query server-side and caches responses for 15 minutes.

## Layout

```
functions/api    Cloudflare Pages Function proxy for live sources
src/adapters     sample loader, live loaders, and response mappers
src/core         tokenize, cluster, velocity, brief
src/data         49 bundled sample signals and the dataset clock
src/ui           React screens
src/test         vitest
docs             architecture notes and screenshots
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm test` | Clustering, scoring, brief, and live mapper tests |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | Typecheck, then production bundle |
| `npm run preview` | Serve the production bundle |

## License

[MIT](LICENSE). Copyright (c) 2026 Ryan Yi.

## Author

Ryan Yi ([@Ryan-Yai](https://github.com/Ryan-Yai)), a university student who posts about AI and tech.
