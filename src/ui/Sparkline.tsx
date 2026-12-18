interface SparklineProps {
  counts: number[];
  peak: number;
}

export function Sparkline({ counts, peak }: SparklineProps) {
  const width = 128;
  const height = 36;
  if (counts.length === 0) return null;
  const max = Math.max(peak, 1);
  const step = counts.length === 1 ? 0 : width / (counts.length - 1);
  const point = (count: number, index: number) => {
    const x = index * step;
    const y = height - 3 - (count / max) * (height - 8);
    return { x, y };
  };
  const points = counts.map((count, index) => {
    const next = point(count, index);
    return `${next.x.toFixed(1)},${next.y.toFixed(1)}`;
  });
  const last = point(counts[counts.length - 1] ?? 0, counts.length - 1);
  return (
    <svg className="spark" viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true">
      <polyline points={points.join(" ")} />
      <circle cx={last.x} cy={last.y} r="2.4" />
    </svg>
  );
}
