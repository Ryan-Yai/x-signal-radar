import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { liveLoaders } from "../adapters/loaders";
import { loadLiveDataset } from "../adapters/live";
import { clusterSignals } from "../core/cluster";
import { filterSignals, sortTopics, type TopicSort } from "../core/present";
import { countsByDay, peakDailyCount, sourceCounts, utcDays } from "../core/series";
import { getSampleDataset } from "../data/dataset";
import { SOURCE_META, SOURCE_ORDER } from "../sources";
import type { SignalDataset, SourceId } from "../types";
import { formatDay, formatUtc } from "./format";
import { ScoreRing } from "./ScoreRing";
import { Sidebar } from "./Sidebar";
import { Sparkline } from "./Sparkline";
import { TopicDetail } from "./TopicDetail";

export function RadarPage() {
  const [dataset, setDataset] = useState<SignalDataset>(() => getSampleDataset());
  const [loadState, setLoadState] = useState<"loading" | "live" | "fallback">("loading");
  const live = dataset.kind === "live";
  const { topicId } = useParams();
  const navigate = useNavigate();
  const [sources, setSources] = useState<SourceId[]>([...SOURCE_ORDER]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<TopicSort>("velocity");
  const routed = useRef(false);

  const filtered = useMemo(
    () => filterSignals(dataset.signals, sources, query),
    [dataset.signals, sources, query],
  );
  const topics = useMemo(
    () => sortTopics(clusterSignals(filtered, { now: dataset.asOf }), sort),
    [filtered, dataset.asOf, sort],
  );
  const days = useMemo(() => utcDays(dataset.signals), [dataset.signals]);
  const peak = useMemo(() => peakDailyCount(topics, days), [topics, days]);
  const totals = useMemo(() => sourceCounts(dataset.signals), [dataset.signals]);

  const matched = topics.find((topic) => topic.id === topicId) ?? null;
  const active = topicId ? matched : (topics[0] ?? null);
  const mode = topics.length === 0 ? "empty" : active ? "selected" : "missing";

  useEffect(() => {
    let cancelled = false;
    loadLiveDataset()
      .then((liveDataset) => {
        if (cancelled) return;
        setDataset(liveDataset);
        setLoadState("live");
      })
      .catch(() => {
        if (!cancelled) setLoadState("fallback");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    document.title = active ? `${active.label} · x-signal-radar` : "x-signal-radar";
  }, [active]);

  useEffect(() => {
    if (routed.current || topicId || !topics[0]) return;
    routed.current = true;
    navigate(`/topics/${topics[0].id}`, { replace: true });
  }, [topicId, topics, navigate]);

  useEffect(() => {
    const next = topics[0];
    if (!topicId || !next) return;
    if (!topics.some((topic) => topic.id === topicId)) {
      navigate(`/topics/${next.id}`, { replace: true });
    }
  }, [topicId, topics, navigate]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) return;
      }
      event.preventDefault();
      document.getElementById("signal-search")?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function toggleSource(source: SourceId) {
    setSources((current) => {
      const next = current.includes(source) ? current.filter((item) => item !== source) : [...current, source];
      return SOURCE_ORDER.filter((item) => next.includes(item));
    });
  }

  function resetFilters() {
    setSources([...SOURCE_ORDER]);
    setQuery("");
    setSort("velocity");
  }

  const dayStart = days[0] ? formatDay(days[0]) : "";
  const dayEnd = days.length > 0 ? formatDay(days[days.length - 1]) : "";

  return (
    <div className="app">
      <a className="skip" href="#topic-list">
        Skip to topics
      </a>
      <header className="topbar">
        <div className="brand">
          <span className="mark" aria-hidden="true">
            <span className="mark-sweep" />
          </span>
          <div>
            <p className="kicker">{live ? "Live data · HN + arXiv + GitHub" : loadState === "loading" ? "Loading live data…" : "Sample data · offline fallback"}</p>
            <h1>x-signal-radar</h1>
          </div>
        </div>
        <p className="tagline">
          {live
            ? "Clusters near-duplicate AI and tech headlines from Hacker News, arXiv, and GitHub, then scores which topics sped up."
            : "Clusters near-duplicate headlines from a bundled set of AI and tech signals, then scores which topics sped up."}
        </p>
        <dl className="stats">
          <div>
            <dt>Signals</dt>
            <dd>{dataset.signals.length}</dd>
          </div>
          <div>
            <dt>Topics</dt>
            <dd>{topics.length}</dd>
          </div>
          <div>
            <dt>{live ? "Fetched" : "Dataset clock"}</dt>
            <dd>{formatUtc(dataset.asOf)}</dd>
          </div>
        </dl>
      </header>

      <p className="banner" data-testid="data-banner">
        {live ? (
          <>
            <strong>{dataset.signals.length} live signals.</strong> {dataset.notice}
          </>
        ) : loadState === "loading" ? (
          <>
            <strong>Loading live signals…</strong> Showing the bundled sample dataset meanwhile.
          </>
        ) : (
          <>
            <strong>{dataset.signals.length} fictional signals.</strong> Live sources were unreachable, so this is the
            bundled sample fallback. {dataset.notice}
          </>
        )}
      </p>

      <div className="workspace">
        <Sidebar
          query={query}
          sort={sort}
          sources={sources}
          sourceTotals={totals}
          showing={filtered.length}
          total={dataset.signals.length}
          onQuery={setQuery}
          onSort={setSort}
          onToggleSource={toggleSource}
          onReset={resetFilters}
        />

        <main className="list-pane" id="topic-list">
          <div className="list-head">
            <h2>Topics</h2>
            <p>
              {topics.length} topics from {filtered.length} {live ? "live" : "sample"} signals
              {dayStart && dayEnd ? ` · ${dayStart} to ${dayEnd}` : ""}. Press / to search.
            </p>
          </div>
          {topics.length === 0 ? (
            <div className="empty-copy">
              <h2>No signals</h2>
              <p>Nothing in the current dataset matches these filters.</p>
              <button type="button" className="button" onClick={resetFilters}>
                Reset filters
              </button>
            </div>
          ) : (
            <ol className="topic-list" data-testid="topic-list">
              {topics.map((topic, index) => {
                const representative =
                  topic.signals.find((signal) => signal.id === topic.representativeId) ?? topic.signals[0];
                const counts = countsByDay(topic.signals, days);
                const current = topic.id === active?.id;
                return (
                  <li key={topic.id}>
                    <Link
                      className="topic-card"
                      to={`/topics/${topic.id}`}
                      aria-current={current ? "page" : undefined}
                    >
                      <ScoreRing score={topic.velocity.score} />
                      <span className="topic-copy">
                        <span className="topic-kicker">
                          <span className="rank">{String(index + 1).padStart(2, "0")}</span>
                          <span className="topic-label">{topic.label}</span>
                        </span>
                        <span className="topic-title">{representative?.title}</span>
                        <span className="topic-meta">
                          <span>
                            {topic.signals.length} signals · {topic.velocity.recentCount} recent
                          </span>
                          <span className="source-row">
                            {topic.sources.map((source) => (
                              <span key={source} className={`source-pill source-${source}`}>
                                {SOURCE_META[source].short}
                              </span>
                            ))}
                          </span>
                        </span>
                      </span>
                      <span className="spark-wrap">
                        <Sparkline counts={counts} peak={peak} />
                        <span className="fine">per day</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </main>

        <TopicDetail
          topic={active}
          mode={mode}
          topTopicId={topics[0]?.id ?? null}
          days={days}
          notice={dataset.notice}
          kind={dataset.kind}
          onReset={resetFilters}
        />
      </div>

      <footer className="footer">
        <p>
          x-signal-radar · MIT · {liveLoaders.filter((loader) => loader.status === "ready").length} of{" "}
          {liveLoaders.length} live adapters connected (X is paid, not connected) ·{" "}
          {live ? "fetched" : "sample clock"} {formatUtc(dataset.asOf)}
        </p>
      </footer>
    </div>
  );
}
