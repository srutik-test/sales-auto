import { scoreColor } from './ScoreRing';
import type { Run, Site } from '../types';
import { relativeDay } from '../utils/format';

interface Props {
  site: Site;
  run: Run;
  onCopyEmail(text: string): void;
}

/**
 * Renders a completed run's full report. Every section renders only when
 * data exists — missing facts are shown as flagged/unverified, never faked.
 */
export function ReportView({ site, run, onCopyEmail }: Props) {
  const insight = run.insight;
  if (!insight) return null;

  return (
    <div className="report" aria-label="Analysis report">
      {/* ── Provenance header ─────────────────────────────────────────── */}
      <div className={`provenance ${run.mode === 'demo' ? 'provenance-demo' : 'provenance-live'}`}>
        <div className="provenance-top">
          <span className={`pill ${run.mode === 'demo' ? 'pill-warn' : 'pill-ok'}`}>
            {run.mode === 'demo' ? '⚠ Simulated demo data' : '✓ Live website-grounded analysis'}
          </span>
          {insight.confidence && (
            <span className={`pill confidence-${insight.confidence}`}>Confidence: {insight.confidence}</span>
          )}
          <span className="pill">
            {site.llmProfile.provider === 'demo' ? 'offline simulator' : `${site.llmProfile.provider} · ${site.llmProfile.model}`}
          </span>
        </div>
        {insight.evidenceNote && <p className="provenance-note">{insight.evidenceNote}</p>}
        {insight.analyzedPages && insight.analyzedPages.length > 0 && (
          <details className="pages-analyzed">
            <summary>
              📚 {insight.analyzedPages.length} page{insight.analyzedPages.length === 1 ? '' : 's'} analyzed
            </summary>
            <ul>
              {insight.analyzedPages.map((p) => (
                <li key={p.url}>
                  <span className="page-url">{p.url}</span>
                  <span className="page-chars">{p.chars.toLocaleString()} chars</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        {insight.unverified && insight.unverified.length > 0 && (
          <p className="unverified">
            🔎 Not stated on the website — <strong>verify before outreach</strong>:{' '}
            {insight.unverified.map((u) => (
              <span key={u} className="pill pill-warn">
                {u}
              </span>
            ))}
          </p>
        )}
      </div>

      {/* ── Executive summary ─────────────────────────────────────────── */}
      {(insight.executiveSummary || insight.summary) && (
        <div className="panel">
          <h3>Executive Summary</h3>
          <p className="insight-summary exec">{insight.executiveSummary ?? insight.summary}</p>
          {insight.executiveSummary && insight.summary && <p className="insight-summary">{insight.summary}</p>}
        </div>
      )}

      {/* ── Snapshot + score ──────────────────────────────────────────── */}
      <div className="insight-grid">
        {insight.snapshot && insight.snapshot.length > 0 && (
          <div className="panel">
            <h3>Prospect Snapshot</h3>
            <dl className="detail-list">
              {insight.snapshot.map((d) => (
                <div key={d.label} className="detail-list-row">
                  <dt>{d.label}</dt>
                  <dd>{d.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {insight.score !== undefined && (
          <div className="panel">
            <h3>Lead Score</h3>
            <div className="score-hero">
              <div className="score-big" style={{ color: scoreColor(insight.score) }}>
                {insight.score}
                <span className="score-big-max">/100</span>
              </div>
              {insight.grade && (
                <span className="grade-chip" style={{ background: scoreColor(insight.score) }}>
                  Grade {insight.grade}
                </span>
              )}
            </div>
            {insight.scoreBreakdown && insight.scoreBreakdown.length > 0 && (
              <table className="table">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Score</th>
                    <th>Weight</th>
                  </tr>
                </thead>
                <tbody>
                  {insight.scoreBreakdown.map((row) => (
                    <tr key={row.category}>
                      <td>
                        <strong>{row.category}</strong>
                        <span className="cell-sub">{row.finding}</span>
                      </td>
                      <td>{row.score}/100</td>
                      <td>{Math.round(row.weight * 100)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {insight.companyProfile && (
        <div className="panel">
          <h3>Company Profile</h3>
          <p className="insight-summary">{insight.companyProfile}</p>
        </div>
      )}

      {/* ── Contact hints scraped deterministically from the site ─────── */}
      {insight.contactHints && insight.contactHints.length > 0 && (
        <div className="panel">
          <h3>
            Contact Hints{' '}
            <span className="h3-note">(found on the website itself — deterministic, not AI-guessed)</span>
          </h3>
          <div className="chip-cloud">
            {insight.contactHints.map((h) => (
              <span key={h} className="pill pill-contact">
                {h}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ── Decision makers ───────────────────────────────────────────── */}
      {insight.decisionMakers && insight.decisionMakers.length > 0 && (
        <div className="panel">
          <h3>Decision Maker Map</h3>
          <table className="table">
            <thead>
              <tr>
                <th>Person</th>
                <th>Buying role</th>
                <th>Personalization anchor</th>
                <th>Approach</th>
              </tr>
            </thead>
            <tbody>
              {insight.decisionMakers.map((d) => (
                <tr key={`${d.name}-${d.title}`}>
                  <td>
                    <strong>{d.name}</strong>
                    <span className="cell-sub">{d.title}</span>
                  </td>
                  <td>{d.buyingRole}</td>
                  <td>{d.anchor}</td>
                  <td>{d.strategy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(!insight.decisionMakers || insight.decisionMakers.length === 0) && insight.contacts.length > 0 && (
        <div className="panel">
          <h3>Likely Contacts</h3>
          <ul className="contact-list contact-grid">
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

      {/* ── Qualification frameworks ──────────────────────────────────── */}
      <div className="insight-grid">
        {insight.bant && insight.bant.length > 0 && (
          <div className="panel">
            <h3>BANT Scorecard</h3>
            <table className="table">
              <tbody>
                {insight.bant.map((b) => (
                  <tr key={b.dimension}>
                    <td>
                      <strong>{b.dimension}</strong>
                      <span className="cell-sub">{b.evidence}</span>
                    </td>
                    <td>{b.score}/25</td>
                    <td>
                      <span className="pill">{b.confidence}</span>
                    </td>
                  </tr>
                ))}
                <tr className="row-total">
                  <td>Total</td>
                  <td colSpan={2}>{insight.bant.reduce((s, b) => s + b.score, 0)}/100</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {insight.meddic && insight.meddic.length > 0 && (
          <div className="panel">
            <h3>MEDDIC</h3>
            <table className="table">
              <tbody>
                {insight.meddic.map((m) => (
                  <tr key={m.element}>
                    <td>
                      <strong>{m.element}</strong>
                      <span className="cell-sub">{m.finding}</span>
                    </td>
                    <td>
                      <span className="pill">{m.confidence}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Signals & risks ───────────────────────────────────────────── */}
      {(insight.buyingSignals?.length || insight.redFlags?.length) && (
        <div className="insight-grid">
          {insight.buyingSignals && insight.buyingSignals.length > 0 && (
            <div className="panel">
              <h3>Buying Signals</h3>
              <ul className="bullet-list list-ok">
                {insight.buyingSignals.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          {insight.redFlags && insight.redFlags.length > 0 && (
            <div className="panel">
              <h3>Red Flags</h3>
              <ul className="bullet-list list-risk">
                {insight.redFlags.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* ── Market context ────────────────────────────────────────────── */}
      <div className="insight-grid">
        {(insight.competitors.length > 0 || (insight.competitiveAngles && insight.competitiveAngles.length > 0)) && (
          <div className="panel">
            <h3>Competitive Landscape</h3>
            {insight.competitors.length > 0 && (
              <div className="chip-cloud">
                {insight.competitors.map((c, i) => (
                  <span key={c} className="pill pill-competitor">
                    #{i + 1} {c}
                  </span>
                ))}
              </div>
            )}
            {insight.competitiveAngles && insight.competitiveAngles.length > 0 && (
              <ul className="bullet-list">
                {insight.competitiveAngles.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            )}
          </div>
        )}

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

        {insight.activities.length === 0 && insight.details.length > 0 && (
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
        )}
      </div>

      {/* ── Outreach ──────────────────────────────────────────────────── */}
      {(insight.followUp || insight.outreach) && (
        <div className="panel">
          <h3>Follow-up &amp; Outreach</h3>
          {insight.followUp && (
            <div className="followup-block">
              {insight.followUp.dueDate && (
                <span className={`chip chip-${insight.followUp.state} chip-lg`}>
                  {insight.followUp.state === 'overdue' ? '⚠ Overdue · ' : ''}
                  {relativeDay(insight.followUp.dueDate)}
                </span>
              )}
              <p className="insight-summary">{insight.followUp.recommendation}</p>
            </div>
          )}
          {insight.outreach && (
            <>
              <p className="insight-summary">
                <strong>{insight.outreach.framework}</strong> · {insight.outreach.channels}
              </p>
              {insight.outreach.objections.length > 0 && (
                <div className="objections">
                  <h4>Objection prep</h4>
                  {insight.outreach.objections.map((ob) => (
                    <details key={ob.objection} className="objection">
                      <summary>{ob.objection}</summary>
                      <p>{ob.response}</p>
                    </details>
                  ))}
                </div>
              )}
              {insight.outreach.firstEmail.body && (
                <div className="email-card">
                  <div className="email-head">
                    <h4>✉ Ready-to-send first email</h4>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => onCopyEmail(`Subject: ${insight.outreach!.firstEmail.subjectA}\n\n${insight.outreach!.firstEmail.body}`)}
                    >
                      ⧉ Copy email
                    </button>
                  </div>
                  <p className="email-subject">
                    <strong>Subject A:</strong> {insight.outreach.firstEmail.subjectA}
                  </p>
                  <p className="email-subject">
                    <strong>Subject B:</strong> {insight.outreach.firstEmail.subjectB}
                  </p>
                  <pre className="email-body">{insight.outreach.firstEmail.body}</pre>
                  <p className="field-hint">CTA: {insight.outreach.firstEmail.cta}</p>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ── Action plan ───────────────────────────────────────────────── */}
      {insight.actionPlan && (
        <div className="panel">
          <h3>Prioritized Action Plan</h3>
          <div className="plan-grid">
            <div>
              <h4>Now (24–48 h)</h4>
              <ol className="bullet-list">
                {insight.actionPlan.immediate.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ol>
            </div>
            <div>
              <h4>1–2 weeks</h4>
              <ol className="bullet-list">
                {insight.actionPlan.shortTerm.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ol>
            </div>
            <div>
              <h4>1–3 months</h4>
              <ol className="bullet-list">
                {insight.actionPlan.longTerm.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
