# Architecture

x-signal-radar is a single-page app. The demo path is synchronous and local: the bundled sample file is the only dataset the screen reads. Clustering, scoring, and the Markdown brief are pure functions. The React view calls those functions and renders the result.

```
bundled sample signals
        |
        v
source filter + text search
        |
        v
normalize titles
        |
        v
average-link clustering
        |
        v
velocity score for each topic
        |
        +--> topic list and detail
        |
        +--> Markdown research brief
```

Live adapters sit beside this path. They implement the same loader interface and throw if called. The screen lists them as not configured and does not call them.

## Sample record

Each signal has an id, a source label (`x`, `arxiv`, `github`, or `hackernews`), a title, a summary, an author, a timestamp, a sample locator on `example.com`, and a sample engagement count. The engagement count is displayed and then ignored by the score.

Clustering reads the title only. The summary is context for the detail view and the brief.

The dataset clock is `2026-12-17T18:00:00.000Z`. Every score uses that instant, so opening the app tomorrow does not move the numbers.

## Title normalization

`analyzeTitle` in `src/core/tokenize.ts`:

1. Read tokens of letters, digits, and internal hyphens.
2. Keep the hyphenated form, and also keep each piece of it.
3. Lowercase.
4. Trim a trailing plural `s` on tokens longer than 4 characters, with a small extra rule for endings such as `ches`.
5. Drop a stoplist of function words and a few generic tech words (`model`, `sample`, `repo`, and similar).
6. Drop tokens shorter than 3 characters unless they contain a digit, so `3b` stays and `ci` does not.

## Similarity and clustering

For two titles, similarity is 0 when they share fewer than two normalized words. Otherwise it is:

```
shared words / word count of the shorter title
```

`clusterSignals` builds that score for every pair, then merges groups with average-link agglomerative clustering. The best pair of groups merges while its average pairwise score is at least `0.50` (`CLUSTER_THRESHOLD`). Ties break toward the groups that contain the earliest input rows, so the same multiset of titles always produces the same membership.

One shared word is not enough to merge a topic. In the bundled file, `gpu` appears in both PocketReason and Bandline, and `kernel` appears in both Bandline and KernelQuilt. Those pairs stay apart because they do not share a second word.

The topic label is the normalized word that appears in the most titles in the group. Ties prefer a mixed-case surface form (PocketReason, TaskTape), then more interior capitals, then a word that is rarer in the whole batch, then alphabetical order.

The representative headline is the title that covers the most of those high-frequency words. If several titles cover them equally, the longer title wins.

## Velocity

Two 48-hour windows end at the dataset clock. A timestamp exactly on a boundary belongs to the older window. A timestamp after the clock, or one that does not parse, is ignored.

```
r = signals in the recent 48 hours
p = signals in the prior 48 hours
n = r + p

heat      = 0                     if n = 0
          = r / n                 otherwise

support   = min(1, n / 3)

adjusted  = 0                     if n = 0
          = 0.5 + (heat - 0.5) * support

volume    = min(1, r / 6)
breadth   = min(1, distinct sources in the recent window / 4)

score     = round(55 * adjusted + 30 * volume + 15 * breadth)
```

Heat is the share of in-window signals that landed in the recent window. Support pulls that share toward 0.5 until three signals sit inside the two windows, so a single new row does not look like a saturated burst. Volume and breadth then give weight to how many signals arrived and how many sources they came from. The weights 55, 30, and 15 sum to 100, and each component is capped at 1, so the rounded score stays in 0â€“100.

Momentum is the signed form of the same split: `(r - p) / n` when `n > 0`, and 0 otherwise. When `n > 0`, momentum = `2 * heat - 1`.

### PocketReason, score 86

The bundled PocketReason topic has 7 signals. Five fall in the recent window, one falls in the prior window, and one is earlier. The recent signals use four sources.

```
heat = 5/6 = 0.8333
support = 1
adjusted = 0.8333
volume = 5/6 = 0.8333
breadth = 4/4 = 1

55 * 0.8333 + 30 * 0.8333 + 15 * 1 = 85.8333
score = 86
```

### Wattmark, score 23

Wattmark has one recent signal, three in the prior window, and three earlier signals. The recent window has one source.

```
heat = 1/4 = 0.25
support = 1
adjusted = 0.25
volume = 1/6 = 0.1667
breadth = 1/4 = 0.25

55 * 0.25 + 30 * 0.1667 + 15 * 0.25 = 22.5
score = 23
```

The earlier signals are visible on the sparkline and do not enter the score.

### Queuefair, score 45

Queuefair is one recent signal and nothing in the prior window.

```
heat = 1
support = 1/3
adjusted = 0.5 + (1 - 0.5) * (1/3) = 0.6667
volume = 1/6 = 0.1667
breadth = 0.25

55 * 0.6667 + 30 * 0.1667 + 15 * 0.25 = 45.4167
score = 45
```

Support is what keeps this one-signal topic away from the top of the list.

## Filters

Source checkboxes and the search box run before clustering. A topic that was held together by titles from several sources can shrink, or split into smaller topics, when a source is turned off. The fixed dataset clock stays in place, so "recent" still means the same 48 hours.

## Brief

`renderBrief` writes the same counts, components, and equation the detail pane shows, plus every clustered signal, its sample engagement count, and its sample locator. The download is a client-side Blob. Nothing is uploaded.

## Tests

`src/test/velocity.test.ts` locks the formula, the window boundaries, and the bundled scores above. `src/test/cluster.test.ts` locks normalization, the two-word overlap rule, the membership of every bundled story, and the label order. `src/test/brief.test.ts` checks that the PocketReason brief carries the sample notice and the score 86.
