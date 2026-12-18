import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { briefFilename, renderBrief } from "../core/brief";
import type { TopicCluster } from "../core/cluster";
import { countsByDay } from "../core/series";
import { VELOCITY, formatScoreMath } from "../core/velocity";
import { SOURCE_META } from "../sources";
import { engagementLabel, formatDay, formatSigned, formatUtc } from "./format";
import { ScoreRing } from "./ScoreRing";
import { Sparkline } from "./Sparkline";

interface TopicDetailProps {
  topic: TopicCluster | null;
  mode: "selected" | "missing" | "empty";
  topTopicId: string | null;
  days: string[];
  notice: string;
  kind: "sample" | "live";
  onReset: () => void;
}

export function TopicDetail({ topic, mode, topTopicId, days, notice, kind, onReset }: TopicDetailProps) {
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    panelRef.current?.scrollTo({ top: 0 });
  }, [topic?.id]);

  if (mode === "empty" || !topic) {
    return (
      <section className="detail" ref={panelRef} data-testid="topic-detail">
        <div className="empty-copy">
          <p className="kicker">话题</p>
          <h2>{mode === "missing" ? "当前视图里没有这个话题" : "没有信号"}</h2>
          <p>
            {mode === "missing"
              ? "所选话题在当前来源筛选和搜索条件下没有信号。"
              : "清空搜索，或重新打开一个数据来源。"}
          </p>
          <div className="button-row">
            <button type="button" className="ghost" onClick={onReset}>
              重置筛选
            </button>
            {mode === "missing" && topTopicId ? (
              <Link className="button" to={`/topics/${topTopicId}`}>
                打开热度最高的话题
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
  const markdown = renderBrief(topic, { notice, kind });
  const newest = [...topic.signals].reverse();
  const dayText = days.map((day, index) => `${formatDay(day)} ${counts[index] ?? 0}`).join(", ");

  return (
    <section className="detail" ref={panelRef} data-testid="topic-detail" aria-labelledby="topic-heading">
      <div className="detail-hero">
        <div className="score-block">
          <ScoreRing score={velocity.score} size={108} />
          <span>话题热度分</span>
        </div>
        <div>
          <p className="kicker">话题</p>
          <h2 id="topic-heading">{topic.label}</h2>
          <p className="representative">{representative?.title}</p>
        </div>
      </div>

      <dl className="window-counts">
        <div>
          <dt>近48小时</dt>
          <dd>{velocity.recentCount}</dd>
        </div>
        <div>
          <dt>前48小时</dt>
          <dd>{velocity.priorCount}</dd>
        </div>
        <div>
          <dt>更早</dt>
          <dd>{velocity.olderCount}</dd>
        </div>
        <div>
          <dt>来源数</dt>
          <dd>{velocity.uniqueRecentSources}</dd>
        </div>
      </dl>

      <p className="fine">
        统计窗口截止于 {formatUtc(velocity.now)}。近48小时指截止到该时刻的 {velocity.recentHours} 小时，前48小时指再往前的{" "}
        {velocity.priorHours} 小时。恰好落在边界上的信号算进较早的一边。
      </p>

      <div className="meters">
        <Meter
          label="调整后热度"
          value={velocity.heatAdjusted}
          hint={`热度 ${velocity.heat.toFixed(2)} 是两个窗口内 ${velocity.recentCount + velocity.priorCount} 条信号中近48小时所占的比例。动量 ${formatSigned(velocity.momentum)}。样本支撑 ${velocity.support.toFixed(2)} 会把样本太少的话题拉向中性值 0.50。`}
        />
        <Meter
          label="数量"
          value={velocity.volume}
          hint={`近48小时 ${velocity.recentCount} 条信号，除以 ${VELOCITY.volumeCap} 后封顶为 1。`}
        />
        <Meter
          label="来源广度"
          value={velocity.breadth}
          hint={`近48小时内来自 ${velocity.uniqueRecentSources} 个不同来源，除以 ${VELOCITY.breadthCap} 后封顶为 1。`}
        />
        <Meter
          label="样本支撑"
          value={velocity.support}
          hint={`两个计分窗口里共有 ${velocity.recentCount + velocity.priorCount} 条信号，达到 ${VELOCITY.supportCap} 条时样本支撑为 1。`}
        />
      </div>

      <p className="equation" data-testid="score-equation">
        {formatScoreMath(velocity)}
      </p>

      <div className="detail-block">
        <h3>每日信号量</h3>
        <Sparkline counts={counts} peak={Math.max(...counts, 1)} />
        <p className="sr-only">{dayText}</p>
        <p className="fine">
          {days.length > 0 ? `${formatDay(days[0])} 至 ${formatDay(days[days.length - 1])}` : "没有带日期的信号"} · 按 UTC
          日期统计。曲线按该话题自身的最大值缩放。
        </p>
      </div>

      {topic.sharedTerms.length > 0 ? (
        <div className="detail-block">
          <h3>标题共同词</h3>
          <ul className="chips">
            {topic.sharedTerms.map((term) => (
              <li key={term}>{term}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="detail-block">
        <h3>聚类信号</h3>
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
                {signal.author} · {engagementLabel(signal.engagement.kind)} {signal.engagement.count} ·{" "}
                <a href={signal.sampleLocator} rel="noreferrer">
                  原文链接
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
        <h3>研究简报</h3>
        <div className="button-row">
          <button type="button" className="button" onClick={() => downloadMarkdown(filename, markdown)}>
            下载 Markdown
          </button>
          <button type="button" className="ghost" onClick={() => void copy()}>
            {copyState === "copied" ? "已复制" : copyState === "failed" ? "复制失败" : "复制简报"}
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
