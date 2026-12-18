# x-signal-radar

x-signal-radar is an offline topic radar for a bundled set of AI and tech signals. It groups near-duplicate headlines, scores how much each topic sped up, and exports a short Markdown research brief.

The demo runs in the browser with no API keys and no network calls. The signals are sample data written for this project. They are labeled as X, arXiv, GitHub Trending, and Hacker News items so the filters have four sources to switch. The app does not fetch those sites.

## ä¸­æ–‡ç®€ä»‹

x-signal-radar æ˜¯ä¸€ä¸ªå¯ä»¥ç¦»çº¿è¿è¡Œçš„ AI / æŠ€æœ¯è¯é¢˜é›·è¾¾ã€‚å®ƒè¯»å–ä»“åº“è‡ªå¸¦çš„ç¤ºä¾‹ä¿¡å·ã€‚è¿™äº›ä¿¡å·åœ¨ç•Œé¢ä¸Šè¢«æ ‡æˆ Xã€arXivã€GitHub Trending å’Œ Hacker News çš„æ ·æœ¬æ¡ç›®ã€‚ç¨‹åºåªå¯¹æ ‡é¢˜åšå½’ä¸€åŒ–ï¼Œç”¨å¹³å‡é“¾æŽ¥å±‚æ¬¡èšç±»æŠŠç›¸è¿‘æ ‡é¢˜æ”¶æˆè¯é¢˜ï¼Œå†æ¯”è¾ƒæ•°æ®é›†æ—¶é’Ÿä¸Šæœ€è¿‘ 48 å°æ—¶ä¸Žå†å¾€å‰ 48 å°æ—¶çš„æ•°é‡ï¼Œå¾—åˆ° 0 åˆ° 100 çš„ velocity scoreã€‚é€‰ä¸­è¯é¢˜åŽå¯ä»¥å¯¼å‡ºä¸€ä»½ Markdown ç ”ç©¶ç®€æŠ¥ã€‚

ç¤ºä¾‹æ•°æ®æ˜¯ä¸ºæ¼”ç¤ºç¼–å†™çš„ï¼Œä¸æ˜¯å®žæ—¶æŠ“å–ã€‚åˆ†æ•°æè¿°çš„æ˜¯è¿™ä»½æ ·æœ¬æ–‡ä»¶å†…éƒ¨çš„åŠ é€Ÿæƒ…å†µï¼Œä¸èƒ½å½“æˆçœŸå®žçƒ­åº¦ã€æ˜Ÿæ ‡æˆ–å‡†ç¡®çŽ‡ã€‚ä¸éœ€è¦ API keyï¼Œä¹Ÿå¯ä»¥å®Œæ•´è¿è¡Œã€‚

## Sample data

The banner in the app, and the first line of every brief, say that the rows are sample data. There are 49 fictional signals. Timestamps are fixed. The score uses a dataset clock of **17 Dec 2026, 18:00 UTC**, not the clock on your machine.

Sample likes, comments, stars, and points are fields in that file. They are shown on each signal and are not inputs to the score.

## Screenshots

These images are from a local run of `npm run dev` against the bundled file.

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

Open the URL Vite prints. The default is [http://127.0.0.1:5173/](http://127.0.0.1:5173/).

```bash
npm run build
npm run preview
```

`npm test` runs the clustering, scoring, and brief tests. `npm run typecheck` is `tsc --noEmit`, and the production build runs that check before Vite bundles the app.

## Using the radar

The left column filters the sample. Source checkboxes and the search box run **before** clustering, so turning a source off can shrink or split a topic. Press `/` to focus search.

The middle column ranks topics. The default sort is the velocity score, then the recent-window count, then the label. Each card shows the score, the representative headline, the sources in the cluster, and a per-day sparkline. Sparklines in the list share one vertical scale.

The right column is the selected topic:

- **Recent / Prior / Earlier** are counts against the dataset clock.
- **Adjusted heat, volume, breadth, and support** are the four components of the score.
- The equation under the meters is the number the ring displays.
- **Shared title terms** are the normalized words the cluster has in common.
- **Download Markdown** saves a research brief. **Copy brief** writes the same text to the clipboard.

Live adapters for X, arXiv, GitHub, and Hacker News are listed as not configured. Calling one throws. The demo does not scrape X or send a request to any of those sites.

## Architecture

```
bundled sample signals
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
adjusted = 0 if n = 0, else 0.5 + (heat - 0.5) Ã— support
volume   = min(1, r / 6)
breadth  = min(1, distinct recent sources / 4)

score    = round(55 Ã— adjusted + 30 Ã— volume + 15 Ã— breadth)
```

Heat is the share of in-window signals that arrived recently. Support holds a thin sample near the neutral value 0.5 until three signals sit in the two windows. Volume and breadth then account for how many signals arrived and how many sources they came from. The weights sum to 100, and each component is capped at 1, so the score stays in 0â€“100.

On the bundled file, PocketReason scores **86** (5 recent, 1 prior, 4 sources) and Wattmark scores **23** (1 recent, 3 prior, 1 source). Those two results are locked by tests. The arithmetic is written out in [docs/architecture.md](docs/architecture.md).

The score describes acceleration inside this sample file. A higher score means more of that topic's sample signals landed in the recent window, with enough volume and source breadth to count.

### Adapters

`src/adapters/loaders.ts` defines a small loader interface. `sampleLoader` returns the bundled dataset. The four live loaders are present so a later client can be added behind the same function, and each one currently rejects with "not configured."

## Layout

```
src/adapters     sample loader and unconfigured live adapters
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
| `npm test` | Clustering, scoring, and brief tests |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | Typecheck, then production bundle |
| `npm run preview` | Serve the production bundle |

## License

[MIT](LICENSE). Copyright (c) 2026 Ryan Yi.

## Author

Ryan Yi ([@Ryan-Yai](https://github.com/Ryan-Yai)), a university student who posts about AI and tech.
