import { useState } from 'react';
import { providerById } from '../config/catalog';
import { buildReportMarkdown } from '../services/reportMarkdown';
import { useApp } from '../state/store';
import type { Run } from '../types';
import { fmtDateTime, fmtDuration, fmtTime, relativeDay } from '../utils/format';
import { hostnameFrom } from '../utils/url';
import { InfoTip } from './InfoTip';
import { ProgressBar } from './ProgressBar';
import { ReportView } from './ReportView';
import { SiteModal } from './SiteModal';
import { StatusBadge } from './StatusBadge';
import { useToast } from './Toasts';

interface Props {
  siteId: string;
  onBack(): void;
  onOpenSettings(): void;
}

/** View 2 · site detail: live pipeline steps, timestamps and the full report. */
export function SiteDetail({ siteId, onBack, onOpenSettings }: Props) {
  const { sites, runs, queueRun, isBusy, deleteSite } = useApp();
  const toast = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [viewedRunId, setViewedRunId] = useState<string | null>(null);

  const site = sites.find((s) => s.id === siteId);
  if (!site) {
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
  const viewedRun = viewedRunId ? history.find((h) => h.id === viewedRunId) ?? null : null;
  const run = viewedRun ?? history[0] ?? null; // pipeline + report show THIS run
  const busy = isBusy(site.id);
  const provider = providerById(site.llmProfile.provider);
  const isLive = site.llmProfile.provider !== 'demo';

  const handleDelete = () => {
    if (window.confirm(`Remove "${site.name}" and all of its insights? This can't be undone.`)) {
      deleteSite(site.id);
      toast(`Removed ${site.name}.`, 'info');
      onBack();
    }
  };

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${label} copied to clipboard. ⧉`, 'success');
    } catch {
      toast('Clipboard blocked by the browser — select the text and copy manually.', 'error');
    }
  };

  const copyMarkdown = () => {
    if (run?.insight) void copy(buildReportMarkdown(site, run, run.insight), 'Report (Markdown)');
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
            {busy ? 'Analyzing…' : history.length > 0 ? '↻ Re-run Insights' : '▶ Run Insights'}
          </button>
          {run?.status === 'completed' && run.insight && (
            <button type="button" className="btn btn-ghost" onClick={copyMarkdown}>
              ⧉ Copy report (Markdown)
            </button>
          )}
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
            <InfoTip label="LLM Profile">The brain used for this site's analysis.</InfoTip>
          </span>
          <strong>{site.llmProfile.name}</strong>
          <span className={`pill ${isLive ? 'pill-ok' : ''}`}>
            {isLive ? `🌐 ${provider.label} · ${site.llmProfile.model}` : '✨ Demo (simulated)'}
          </span>
        </div>
        <p className="profile-card-prompt">“{site.llmProfile.prompt}”</p>
      </div>

      {/* Banner shown while inspecting a historical run */}
      {viewedRun && (
        <div className="viewing-banner" role="note">
          📜 Viewing the run from <strong>{fmtDateTime(viewedRun.completedAt ?? viewedRun.queuedAt)}</strong>
          {viewedRun.insight?.score !== undefined && <> · Score {viewedRun.insight.score}</>}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setViewedRunId(null)}>
            ← Back to latest run
          </button>
        </div>
      )}

      {!run && (
        <div className="detail-empty">
          <p>
            <strong>No insights yet.</strong> Press <em>Run Insights</em> and watch the pipeline work through each
            step below, live.{' '}
            {isLive
              ? 'This site uses a live provider, so it will read the real website.'
              : 'This site is in Demo mode — switch its LLM Profile to a live provider for real website data.'}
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
                  Every analysis moves through these steps: Queued → In Progress → Completed (or Failed, with a
                  clear reason). Timestamps show exactly when each step ran.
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
              {run.completedAt && ` · ${run.status === 'failed' ? 'Failed' : 'Completed'} ${fmtTime(run.completedAt)}`}
              {run.mode === 'live' && run.status !== 'failed' && ' · Live mode: reading the real website'}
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
                      <ProgressBar value={step.progress} status={step.status === 'failed' ? 'failed' : step.status} label={step.label} slim />
                    )}
                  </div>
                </li>
              ))}
            </ol>

            {run.status === 'failed' && (
              <div className="panel panel-inset error-panel" role="alert">
                <h4>⚠ Analysis failed</h4>
                <p>{run.error ?? 'Something went wrong.'}</p>
                <details className="error-tips">
                  <summary>Common fixes</summary>
                  <ul className="bullet-list">
                    <li>Check that the website address is correct and publicly reachable.</li>
                    <li>Verify the API key / endpoint in ⚙ Settings (use “Test connection”).</li>
                    <li>Confirm the exact model name in this site's LLM Profile.</li>
                    <li>
                      Some networks block direct browser calls — try Ollama (local) or a different provider.
                    </li>
                  </ul>
                </details>
                <div className="error-actions">
                  <button type="button" className="btn btn-primary" onClick={() => queueRun(site)}>
                    ↻ Retry analysis
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={onOpenSettings}>
                    ⚙ Open Settings
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ── Full report ───────────────────────────────────────────── */}
          {run.status === 'completed' && run.insight && <ReportView site={site} run={run} onCopyEmail={(t) => void copy(t, 'Email')} />}
        </>
      )}

      {/* ── Run history: outcome + log for every past run ─────────────── */}
      {history.length > 1 && (
        <div className="history panel">
          <h3>
            Run history <span className="count-badge">{history.length}</span>{' '}
            <InfoTip label="Run history">
              Every run with its outcome and step log. Open an entry to inspect it, or view its full report in
              place above.
            </InfoTip>
          </h3>
          <ol className="history-list">
            {history.map((h: Run) => {
              const ins = h.insight;
              const outcomeCounts = ins
                ? [
                    ins.decisionMakers?.length ? `${ins.decisionMakers.length} decision makers` : null,
                    ins.competitors.length ? `${ins.competitors.length} competitors` : null,
                    ins.buyingSignals?.length ? `${ins.buyingSignals.length} signals` : null,
                  ].filter(Boolean)
                : [];
              const isViewed = viewedRun?.id === h.id;
              const isLatest = history[0]?.id === h.id;
              return (
                <li key={h.id}>
                  <details className={`history-entry ${isViewed ? 'is-viewed' : ''}`} open={isViewed}>
                    <summary>
                      <StatusBadge status={h.status} />
                      <span className="history-date">
                        {fmtDateTime(h.completedAt ?? h.queuedAt)}
                        {isLatest && <span className="pill pill-ok">latest</span>}
                      </span>
                      <span className="pill">{h.mode === 'live' ? '🌐 live' : '✨ demo'}</span>
                      {ins?.score !== undefined && (
                        <span className="pill">
                          Score {ins.score} · {ins.grade}
                        </span>
                      )}
                      {ins?.followUp?.dueDate && <span className={`chip chip-${ins.followUp.state}`}>{relativeDay(ins.followUp.dueDate)}</span>}
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm history-view-btn"
                        disabled={!ins}
                        title={ins ? 'Load this run’s full report above' : 'This run produced no report'}
                        onClick={(e) => {
                          e.preventDefault();
                          setViewedRunId(h.id);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        📄 View report
                      </button>
                    </summary>

                    {/* Outcome summary */}
                    {ins ? (
                      <div className="history-outcome">
                        {ins.confidence && <span className={`pill confidence-${ins.confidence}`}>Confidence: {ins.confidence}</span>}
                        {outcomeCounts.map((c) => (
                          <span key={c} className="pill">
                            {c}
                          </span>
                        ))}
                        {ins.unverified && ins.unverified.length > 0 && (
                          <span className="pill pill-warn">⚠ {ins.unverified.length} unverified fields</span>
                        )}
                        {(ins.summary || ins.executiveSummary) && (
                          <p className="history-verdict">{ins.summary ?? ins.executiveSummary}</p>
                        )}
                      </div>
                    ) : h.status === 'failed' ? (
                      <p className="history-verdict test-error">✕ {h.error ?? 'Run failed.'}</p>
                    ) : (
                      <p className="history-verdict">This run did not complete — no outcome recorded.</p>
                    )}

                    {/* Step log */}
                    <ul className="run-log">
                      {h.steps.map((s) => (
                        <li key={s.key}>
                          <span className="run-log-time">
                            {s.startedAt && s.completedAt
                              ? `${fmtTime(s.startedAt)} → ${fmtTime(s.completedAt)} (${fmtDuration(s.startedAt, s.completedAt)})`
                              : '—'}
                          </span>
                          <span className="run-log-name">
                            {s.status === 'completed' ? '✓' : s.status} {s.label}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <SiteModal open={editOpen} onClose={() => setEditOpen(false)} editing={site} onOpenSettings={onOpenSettings} />
    </section>
  );
}
