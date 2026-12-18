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
        <span>搜索信号</span>
        <input
          id="signal-search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="标题、摘要、作者"
          autoComplete="off"
        />
      </label>

      <label className="field" htmlFor="topic-sort">
        <span>话题排序</span>
        <select id="topic-sort" value={sort} onChange={(event) => onSort(event.target.value as TopicSort)}>
          <option value="velocity">话题热度分</option>
          <option value="signals">信号数量</option>
          <option value="latest">最新信号</option>
        </select>
      </label>

      <fieldset className="source-fieldset">
        <legend>数据来源</legend>
        <p className="fine">
          正在显示 {showing} / {total} 条信号。筛选在聚类之前执行。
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
        重置筛选
      </button>

      <section className="method">
        <h2>话题热度分怎么算</h2>
        <p>标题平均重合度达到 0.50 就归为同一话题。比较最近 48 小时和再往前 48 小时的信号量。点开话题能看到完整算式。</p>
      </section>

      <section className="live-list">
        <h2>实时数据源</h2>
        <ul>
          {liveLoaders.map((loader) => (
            <li key={loader.id}>
              <span>{loader.label}</span>
              <strong>{loader.status === "ready" ? "已连接" : "未连接"}</strong>
              <p>{loader.detail}</p>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}
