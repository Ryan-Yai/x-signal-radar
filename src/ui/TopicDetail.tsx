import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { briefFilename, renderBrief } from "../core/brief";
import type { TopicCluster } from "../core/cluster";
import { countsByDay } from "../core/series";
import { VELOCITY, formatScoreMath } from "../core/velocity";
import { SOURCE_META } from "../sources";
import { formatDay, formatSigned, formatUtc } from "./format";
import { ScoreRing } from "./ScoreRing";
import { Sparkline } from "./Sparkline";

interface TopicDetailProps {
  topic: TopicCluster | null;
  mode: "selected" | "missing" | "empty";
  topTopicId: string | null;
  days: string[];
  notice: string;
  onReset: () => void;
}

export function TopicDetail({ topic, mode, topTopicId, days, notice, onReset }: TopicDetailProps) {
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    panelRef.current?.scrollTo({ top: 0 });
  }, [topic?.id]);

  if (mode === "empty" || !topic) {
    return (
      <section className="detail" ref={panelRef} data-testid="topic-detail">
        <div className="empty-copy">
          <p className="kicker">Topic</p>
          <h2>{mode === "missing" ? "Topic not in this view" : "No sample signals"}</h2>
          <p>
            {mode === "missing"
              ? "The selected topic has no sample signals under the current source filters and search."
              : "Clear the search or turn a source back on. The bundled dataset stays loaded."}
          </p>
          <div className="button-row">
            <button type="button" className="ghost" onClick={onReset}>
              Reset filters
            </button>
            {mode === "missing" && topTopicId ? (
              <Link className="button" to={`/topics/${topTopicId}`}>
                Open the top topic
              </Link>
            ) : null}
          </div>
        </div>
      </section>
    );
  }

  const velocity = topic.velocity;
  const representative = topic.signals.find((signal) => signal.id === topic.representativeId) ?? topic.signals[0];
  const counts = countsByDay(topic.signals, days);
  const markdown = renderBrief(topic, { notice });
  const newest = [...topic.signals].reverse();
  const dayText = days.map((day, index) => `${formatDay(day)} ${counts[index] ?? 0}`).join(", ");

  return (
    <section className="detail" ref={panelRef} data-testid="topic-detail" aria-labelledby="topic-heading">
      <div className="detail-hero">
        <div className="score-block">
          <ScoreRing score={velocity.score} size={108} />
          <span>Velocity</span>
        </div>
        <div>
          <p className="kicker">Topic</p>
          <h2 id="topic-heading">{topic.label}</h2>
          <p className="representative">{representative?.title}</p>
        </div>
      </div>

      <dl className="window-counts">
        <div>
          <dt>Recent</dt>
          <dd>{velocity.recentCount}</dd>
        </div>
        <div>
          <dt>Prior</dt>
          <dd>{velocity.priorCount}</dd>
        </div>
        <div>
          <dt>Earlier</dt>
          <dd>{velocity.olderCount}</dd>
        </div>
        <div>
          <dt>Sources</dt>
          <dd>{velocity.uniqueRecentSources}</dd>
        </div>
      </dl>

      <p className="fine">
        Windows end {formatUtc(velocity.now)}. Recent is the {velocity.recentHours} hours through that clock. Prior is
        the {velocity.priorHours} hours before it. A signal exactly on a boundary counts toward the older side.
      </p>

      <div className="meters">
        <Meter
          label="Adjusted heat"
          value={velocity.heatAdjusted}
          hint={`Heat ${velocity.heat.toFixed(2)} is the recent share of the ${velocity.recentCount + velocity.priorCount} in-window signals. Momentum ${formatSigned(velocity.momentum)}. Support ${velocity.support.toFixed(2)} pulls thin samples toward 0.50.`}
        />
        <Meter
          label="Volume"
          value={velocity.volume}
          hint={`${velocity.recentCount} recent signals, divided by ${VELOCITY.volumeCap} and capped at 1.`}
        />
        <Meter
          label="Breadth"
          value={velocity.breadth}
          hint={`${velocity.uniqueRecentSources} distinct sources in the recent window, divided by ${VELOCITY.breadthCap} and capped at 1.`}
        />
        <Meter
          label="Support"
          value={velocity.support}
          hint={`${velocity.recentCount + velocity.priorCount} signals sit in the two scoring windows. Support reaches 1 at ${VELOCITY.supportCap}.`}
        />
      </div>

      <p className="equation" data-testid="score-equation">
        {formatScoreMath(velocity)}
      </p>

      <div className="detail-block">
        <h3>Signals by day</h3>
        <Sparkline counts={counts} peak={Math.max(...counts, 1)} />
        <p className="sr-only">{dayText}</p>
        <p className="fine">
          {days.length > 0 ? `${formatDay(days[0])} to ${formatDay(days[days.length - 1])}` : "No dated signals"} · UTC
          days from the bundled file. The line is scaled to this topic.
        </p>
      </div>

      {topic.sharedTerms.length > 0 ? (
        <div className="detail-block">
          <h3>Shared title terms</h3>
          <ul className="chips">
            {topic.sharedTerms.map((term) => (
              <li key={term}>{term}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="detail-block">
        <h3>Clustered sample signals</h3>
        <ol className="signal-list">
          {newest.map((signal) => (
            <li key={signal.id}>
              <div className="signal-top">
                <span className={`source-pill source-${signal.source}`}>{SOURCE_META[signal.source].short}</span>
                <time dateTime={signal.publishedAt}>{formatUtc(signal.publishedAt)}</time>
                <span className="signal-id">{signal.id}</span>
              </div>
              <p className="signal-title">{signal.title}</p>
              <p className="signal-summary">{signal.summary}</p>
              <p className="fine">
                {signal.author} · {signal.engagement.count} sample {signal.engagement.kind} ·{" "}
                <a href={signal.sampleLocator} rel="noreferrer">
                  Sample locator
                </a>
              </p>
            </li>
          ))}
        </ol>
      </div>

      <BriefPanel markdown={markdown} filename={briefFilename(topic)} />
    </section>
  );
}

function Meter({ label, value, hint }: { label: string; value: number; hint: string }) {
  const width = `${Math.max(0, Math.min(100, Math.round(value * 100)))}%`;
  return (
    <div className="meter">
      <div className="meter-top">
        <span>{label}</span>
        <span className="mono">{value.toFixed(2)}</span>
      </div>
      <div className="meter-track" aria-hidden="true">
        <span style={{ width }} />
      </div>
      <p>{hint}</p>
    </div>
  );
}

function BriefPanel({ markdown, filename }: { markdown: string; filename: string }) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  }

  return (
    <div className="detail-block brief-block">
      <div className="brief-bar">
        <h3>Research brief</h3>
        <div className="button-row">
          <button type="button" className="button" onClick={() => downloadMarkdown(filename, markdown)}>
            Download Markdown
          </button>
          <button type="button" className="ghost" onClick={() => void copy()}>
            {copyState === "copied" ? "Copied" : copyState === "failed" ? "Copy failed" : "Copy brief"}
          </button>
        </div>
      </div>
      <pre id="research-brief" data-testid="research-brief" tabIndex={0}>
        {markdown}
      </pre>
    </div>
  );
}

function downloadMarkdown(filename: string, markdown: string) {
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
