import { useState } from 'react';
import { MODELS } from '../config/catalog';
import { useApp } from '../state/store';
import type { Run } from '../types';
import { fmtDateTime, fmtDuration, fmtTime, relativeDay } from '../utils/format';
import { hostnameFrom } from '../utils/url';
import { InfoTip } from './InfoTip';
import { ProgressBar } from './ProgressBar';
import { ScoreRing, scoreColor } from './ScoreRing';
import { SiteModal } from './SiteModal';
import { StatusBadge } from './StatusBadge';
import { useToast } from './Toasts';

interface Props {
  siteId: string;
  onBack(): void;
}

/** View 2 · site detail: live pipeline steps, timestamps and full insights. */
export function SiteDetail({ siteId, onBack }: Props) {
  const { sites, runs, queueRun, isBusy, deleteSite } = useApp();
  const toast = useToast();
  const [editOpen, setEditOpen] = useState(false);

  const site = sites.find((s) => s.id === siteId);
  if (!site) {
    // Site was deleted while the detail view was open.
    return (
      <section className="detail">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          ← All sites
        </button>
        <p className="detail-missing">This site has been removed.</p>
      </section>
    );
  }

  const history = runs[site.id] ?? [];
  const run = history[0] ?? null;
  const busy = isBusy(site.id);
  const insight = run?.status === 'completed' ? run.insight : null;
  const model = MODELS.find((m) => m.id === site.llmProfile.model);

  const handleDelete = () => {
    if (window.confirm(`Remove "${site.name}" and all of its insights? This can't be undone.`)) {
      deleteSite(site.id);
      toast(`Removed ${site.name}.`, 'info');
      onBack();
    }
  };

  return (
    <section className="detail" aria-labelledby="detail-title">
      <button type="button" className="btn btn-ghost back-btn" onClick={onBack}>
        ← All sites
      </button>

      <div className="detail-head">
        <div className="site-avatar site-avatar-lg" aria-hidden="true">
          {site.name.charAt(0).toUpperCase()}
        </div>
        <div className="detail-titles">
          <h2 id="detail-title">{site.name}</h2>
          <a className="site-url" href={site.url} target="_blank" rel="noreferrer">
            {hostnameFrom(site.url)} ↗
          </a>
        </div>
        <div className="detail-actions">
          <button type="button" className="btn btn-primary" onClick={() => queueRun(site)} disabled={busy}>
            {busy ? 'Analyzing…' : run ? '↻ Re-run Insights' : '▶ Run Insights'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setEditOpen(true)}>
            ✎ Edit
          </button>
          <button type="button" className="btn btn-danger-soft" onClick={handleDelete}>
            🗑 Remove
          </button>
        </div>
      </div>

      {/* ── LLM Profile mini-card ─────────────────────────────────────── */}
      <div className="profile-card">
        <div>
          <span className="profile-card-label">
            LLM Profile{' '}
            <InfoTip label="LLM Profile">The brain settings used for this site's analysis.</InfoTip>
          </span>
          <strong>{site.llmProfile.name}</strong>
          <span className="pill">{model?.label} model</span>
        </div>
        <p className="profile-card-prompt">“{site.llmProfile.prompt}”</p>
      </div>

      {!run && (
        <div className="detail-empty">
          <p>
            <strong>No insights yet.</strong> Press <em>Run Insights</em> and watch the pipeline work through each
            step below, live.
          </p>
        </div>
      )}

      {run && (
        <>
          {/* ── Pipeline / status panel ───────────────────────────────── */}
          <div className="panel" aria-labelledby="pipeline-title">
            <div className="panel-head">
              <h3 id="pipeline-title">
                Pipeline{' '}
                <InfoTip label="Pipeline">
                  Every analysis moves through these steps. Status is always one of: Queued, In Progress,
                  Completed — with timestamps so you can see exactly when things happened.
                </InfoTip>
              </h3>
              <StatusBadge status={run.status} />
            </div>

            <div className="overall-progress">
              <ProgressBar value={run.overallProgress} status={run.status} label={`Overall progress for ${site.name}`} />
              <span className="overall-pct" aria-hidden="true">
                {run.overallProgress}%
              </span>
            </div>

            <p className="run-meta" aria-live="polite">
              Queued {fmtTime(run.queuedAt)}
              {run.startedAt && ` · Started ${fmtTime(run.startedAt)}`}
              {run.completedAt && ` · Completed ${fmtTime(run.completedAt)}`}
            </p>

            <ol className="step-list">
              {run.steps.map((step) => (
                <li key={step.key} className={`step step-${step.status}`}>
                  <span className="step-icon" aria-hidden="true">
                    {step.status === 'completed' ? '✓' : step.status === 'in-progress' ? <span className="spinner-dot" /> : '◷'}
                  </span>
                  <div className="step-body">
                    <div className="step-row">
                      <strong>{step.label}</strong>
                      <span className="step-times">
                        {step.startedAt && step.completedAt
                          ? `${fmtTime(step.startedAt)} → ${fmtTime(step.completedAt)} (${fmtDuration(step.startedAt, step.completedAt)})`
                          : step.startedAt
                            ? `started ${fmtTime(step.startedAt)}`
                            : 'waiting…'}
                      </span>
                    </div>
                    {step.status !== 'queued' && (
                      <ProgressBar value={step.progress} status={step.status} label={step.label} slim />
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* ── Insight panels ────────────────────────────────────────── */}
          {insight && (
            <div className="insight-grid" aria-label="Insights">
              {insight.score !== undefined && (
                <div className="panel insight-score">
                  <h3>Lead Score</h3>
                  <div className="score-hero">
                    <ScoreRing score={insight.score} size={110} strokeWidth={10} />
                    {insight.grade && (
                      <span className="grade-chip" style={{ background: scoreColor(insight.score) }}>
                        Grade {insight.grade}
                      </span>
                    )}
                  </div>
                  {insight.summary && <p className="insight-summary">{insight.summary}</p>}
                </div>
              )}

              {insight.followUp && (
                <div className="panel">
                  <h3>Follow-up</h3>
                  {insight.followUp.dueDate && (
                    <p className={`chip chip-${insight.followUp.state} chip-lg`}>
                      {insight.followUp.state === 'overdue' ? '⚠ Overdue · ' : ''}
                      {relativeDay(insight.followUp.dueDate)}
                    </p>
                  )}
                  <p className="insight-summary">{insight.followUp.recommendation}</p>
                </div>
              )}

              <div className="panel">
                <h3>Key Details</h3>
                <dl className="detail-list">
                  {insight.details.map((d) => (
                    <div key={d.label} className="detail-list-row">
                      <dt>{d.label}</dt>
                      <dd>{d.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              {insight.activities.length > 0 && (
                <div className="panel">
                  <h3>Recent Activity</h3>
                  <ul className="bullet-list">
                    {insight.activities.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                </div>
              )}

              {insight.contacts.length > 0 && (
                <div className="panel">
                  <h3>Likely Contacts</h3>
                  <ul className="contact-list">
                    {insight.contacts.map((c) => (
                      <li key={`${c.name}-${c.role}`}>
                        <span className="contact-avatar" aria-hidden="true">
                          {c.name.charAt(0)}
                        </span>
                        <span>
                          <strong>{c.name}</strong>
                          <span className="contact-role">{c.role}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {insight.competitors.length > 0 && (
                <div className="panel">
                  <h3>Competitors Spotted</h3>
                  <div className="chip-cloud">
                    {insight.competitors.map((c, i) => (
                      <span key={c} className="pill pill-competitor">
                        #{i + 1} {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ── Run history ───────────────────────────────────────────────── */}
      {history.length > 1 && (
        <details className="history">
          <summary>
            Run history <span className="count-badge">{history.length}</span>
          </summary>
          <ol>
            {history.map((h: Run) => (
              <li key={h.id}>
                <StatusBadge status={h.status} />
                <span className="history-date">{fmtDateTime(h.completedAt ?? h.queuedAt)}</span>
                {h.insight?.score !== undefined && <span className="pill">Score {h.insight.score}</span>}
              </li>
            ))}
          </ol>
        </details>
      )}

      <SiteModal open={editOpen} onClose={() => setEditOpen(false)} editing={site} />
    </section>
  );
}
