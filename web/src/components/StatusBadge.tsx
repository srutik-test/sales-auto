import type { Status } from '../types';

interface Props {
  /** 'idle' means the site has never been analyzed. */
  status: Status | 'idle';
}

const COPY: Record<Status | 'idle', { label: string; className: string; icon: string }> = {
  queued: { label: 'Queued', className: 'badge badge-queued', icon: '◷' },
  'in-progress': { label: 'In Progress', className: 'badge badge-progress', icon: '' },
  completed: { label: 'Completed', className: 'badge badge-completed', icon: '✓' },
  failed: { label: 'Failed', className: 'badge badge-failed', icon: '✕' },
  idle: { label: 'Not run yet', className: 'badge badge-idle', icon: '○' },
};

/** The app's one-word status vocabulary, shown everywhere consistently. */
export function StatusBadge({ status }: Props) {
  const copy = COPY[status];
  return (
    <span className={copy.className} data-status={status}>
      {status === 'in-progress' ? <span className="spinner-dot" aria-hidden="true" /> : <span aria-hidden="true">{copy.icon}</span>}
      <span>{copy.label}</span>
    </span>
  );
}
