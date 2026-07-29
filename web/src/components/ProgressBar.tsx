import type { Status } from '../types';

interface Props {
  /** 0–100 */
  value: number;
  status?: Status;
  /** Visually-hidden label for screen readers. */
  label?: string;
  slim?: boolean;
}

/** Accessible progress bar used by cards and the detail pipeline. */
export function ProgressBar({ value, status = 'in-progress', label = 'Progress', slim = false }: Props) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      className={`progress ${slim ? 'progress-slim' : ''} progress-${status}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
    >
      <div className="progress-fill" style={{ width: `${clamped}%` }} />
    </div>
  );
}
