import { SALES_FUNCTIONS } from '../config/catalog';
import type { Run, Site } from '../types';
import { hostnameFrom } from '../utils/url';
import { relativeDay, timeAgo } from '../utils/format';
import { ProgressBar } from './ProgressBar';
import { ScoreRing } from './ScoreRing';
import { StatusBadge } from './StatusBadge';

interface Props {
  site: Site;
  latestRun: Run | null;
  busy: boolean;
  onRun(): void;
  onOpen(): void;
  onDelete(): void;
}

/** One site on the dashboard: status, score, follow-up and quick actions. */
export function SiteCard({ site, latestRun, busy, onRun, onOpen, onDelete }: Props) {
  const insight = latestRun?.status === 'completed' ? latestRun.insight : null;
  const followUp = insight?.followUp;

  const statusText =
    latestRun?.status === 'queued'
      ? 'Waiting for a free analysis slot.'
      : latestRun?.status === 'in-progress'
        ? 'Analysis running now.'
        : latestRun?.status === 'completed'
          ? `Updated ${timeAgo(latestRun.completedAt ?? latestRun.queuedAt)}.`
          : 'Not analyzed yet.';

  return (
    <article className="site-card">
      <div className="site-card-top">
        <div className="site-avatar" aria-hidden="true">
          {site.name.charAt(0).toUpperCase()}
        </div>
        <div className="site-titles">
          <h3 className="site-name">{site.name}</h3>
          <a className="site-url" href={site.url} target="_blank" rel="noreferrer" title={`Open ${site.url} in a new tab`}>
            {hostnameFrom(site.url)} ↗
          </a>
        </div>
        <StatusBadge status={latestRun?.status ?? 'idle'} />
      </div>

      <div className="site-card-body">
        <ScoreRing score={insight?.score} size={66} />
        <div className="site-card-facts">
          {latestRun?.status === 'in-progress' || latestRun?.status === 'queued' ? (
            <>
              <ProgressBar value={latestRun.overallProgress} status={latestRun.status} label={`Analyzing ${site.name}`} slim />
              <p className="site-card-note">
                {latestRun.status === 'queued' ? 'Queued — starts shortly…' : `Working · ${latestRun.overallProgress}%`}
              </p>
            </>
          ) : followUp && followUp.dueDate ? (
            <span className={`chip chip-${followUp.state}`}>
              {followUp.state === 'overdue' ? '⚠ ' : followUp.state === 'due-today' ? '● ' : '✓ '}
              Follow up: {relativeDay(followUp.dueDate)}
            </span>
          ) : insight ? (
            <span className="chip chip-neutral">Scan complete — no follow-up planned</span>
          ) : (
            <p className="site-card-note">Run an analysis to get a score, follow-up date and key details.</p>
          )}
          {insight?.grade && (
            <p className="site-card-note">
              Grade <strong className={`grade grade-${insight.grade}`}>{insight.grade}</strong>
              {insight.summary ? ` · ${insight.summary}` : ''}
            </p>
          )}
        </div>
      </div>

      <div className="site-card-tags" aria-label="Enabled sales functions">
        {site.functions.slice(0, 3).map((key) => (
          <span key={key} className="pill">
            {SALES_FUNCTIONS.find((f) => f.key === key)?.label ?? key}
          </span>
        ))}
        {site.functions.length > 3 && <span className="pill pill-more">+{site.functions.length - 3} more</span>}
      </div>

      <div className="site-card-actions">
        <button type="button" className="btn btn-primary" onClick={onRun} disabled={busy}>
          {busy ? 'Analyzing…' : latestRun ? '↻ Re-run Insights' : '▶ Run Insights'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onOpen}>
          Details →
        </button>
        <button
          type="button"
          className="btn btn-danger-soft btn-icon"
          aria-label={`Remove ${site.name}`}
          title={`Remove ${site.name}`}
          onClick={onDelete}
        >
          🗑
        </button>
      </div>

      {/* Screen-reader-only live announcement of status changes. */}
      <p className="sr-only" aria-live="polite">
        {site.name}: {statusText}
      </p>
    </article>
  );
}
