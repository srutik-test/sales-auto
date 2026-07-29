interface Props {
  /** 0–100. Undefined renders a neutral "no score yet" ring. */
  score?: number;
  size?: number;
  strokeWidth?: number;
}

/** Color scale shared by the ring and the grade chips. */
export function scoreColor(score: number): string {
  if (score >= 80) return 'var(--ok)';
  if (score >= 65) return 'var(--info)';
  if (score >= 50) return 'var(--warn)';
  return 'var(--danger)';
}

/** Circular lead-score gauge (pure SVG, no chart library). */
export function ScoreRing({ score, size = 72, strokeWidth = 7 }: Props) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = score === undefined ? 0 : Math.max(0, Math.min(100, score)) / 100;
  const color = score === undefined ? 'var(--border-strong)' : scoreColor(score);

  return (
    <div
      className="score-ring"
      style={{ width: size, height: size }}
      role="img"
      aria-label={score === undefined ? 'No score yet' : `Lead score ${score} out of 100`}
    >
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--track)" strokeWidth={strokeWidth} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - pct)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset 600ms ease, stroke 300ms ease' }}
        />
      </svg>
      <div className="score-ring-label" style={{ color: score === undefined ? 'var(--muted)' : color }}>
        <strong>{score === undefined ? '–' : score}</strong>
        <span>{score === undefined ? '' : '/100'}</span>
      </div>
    </div>
  );
}
