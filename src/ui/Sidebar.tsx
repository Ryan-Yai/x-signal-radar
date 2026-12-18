import type { TopicSort } from "../core/present";
import { liveLoaders } from "../adapters/loaders";
import { SOURCE_META, SOURCE_ORDER } from "../sources";
import type { SourceId } from "../types";

interface SidebarProps {
  query: string;
  sort: TopicSort;
  sources: readonly SourceId[];
  sourceTotals: Record<SourceId, number>;
  showing: number;
  total: number;
  onQuery: (value: string) => void;
  onSort: (value: TopicSort) => void;
  onToggleSource: (source: SourceId) => void;
  onReset: () => void;
}

export function Sidebar({
  query,
  sort,
  sources,
  sourceTotals,
  showing,
  total,
  onQuery,
  onSort,
  onToggleSource,
  onReset,
}: SidebarProps) {
  return (
    <aside className="sidebar">
      <label className="field" htmlFor="signal-search">
        <span>Search signals</span>
        <input
          id="signal-search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="Title, summary, author"
          autoComplete="off"
        />
      </label>

      <label className="field" htmlFor="topic-sort">
        <span>Sort topics</span>
        <select id="topic-sort" value={sort} onChange={(event) => onSort(event.target.value as TopicSort)}>
          <option value="velocity">Velocity score</option>
          <option value="signals">Signal count</option>
          <option value="latest">Latest signal</option>
        </select>
      </label>

      <fieldset className="source-fieldset">
        <legend>Sources</legend>
        <p className="fine">
          Showing {showing} of {total} signals. Filters run before clustering.
        </p>
        {SOURCE_ORDER.map((source) => (
          <label key={source} className={`check source-${source}`}>
            <input
              type="checkbox"
              checked={sources.includes(source)}
              onChange={() => onToggleSource(source)}
            />
            <span>{SOURCE_META[source].label}</span>
            <span className="count">{sourceTotals[source]}</span>
          </label>
        ))}
      </fieldset>

      <button type="button" className="ghost" onClick={onReset}>
        Reset filters
      </button>

      <section className="method">
        <h2>How a topic is scored</h2>
        <p>Group titles at or above 0.50 average overlap. Compare the latest 48 hours with the 48 hours before that. The open topic shows the arithmetic.</p>
      </section>

      <section className="live-list">
        <h2>Live adapters</h2>
        <ul>
          {liveLoaders.map((loader) => (
            <li key={loader.id}>
              <span>{loader.label}</span>
              <strong>{loader.status === "ready" ? "Live" : "Not configured"}</strong>
              <p>{loader.detail}</p>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}
