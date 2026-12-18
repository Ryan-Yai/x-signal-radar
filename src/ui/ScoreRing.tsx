interface ScoreRingProps {
  score: number;
  size?: number;
}

export function ScoreRing({ score, size = 72 }: ScoreRingProps) {
  const stroke = size >= 100 ? 7 : 5;
  const radius = (size - stroke) / 2 - 1;
  const circumference = 2 * Math.PI * radius;
  const bounded = Math.max(0, Math.min(100, score));
  const dash = circumference * (bounded / 100);
  const center = size / 2;
  const tone = bounded >= 70 ? "hot" : bounded >= 45 ? "mid" : "cool";
  return (
    <svg
      className={`score-ring tone-${tone}`}
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`Velocity score ${score} out of 100`}
    >
      <circle className="score-track" cx={center} cy={center} r={radius} strokeWidth={stroke} />
      <circle
        className="score-value"
        cx={center}
        cy={center}
        r={radius}
        strokeWidth={stroke}
        strokeDasharray={`${dash} ${circumference - dash}`}
        strokeLinecap="round"
        transform={`rotate(-90 ${center} ${center})`}
      />
      <text x={center} y={center} textAnchor="middle" dominantBaseline="central" fontSize={size >= 100 ? 32 : 18}>
        {score}
      </text>
    </svg>
  );
}
