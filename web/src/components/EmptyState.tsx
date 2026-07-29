interface Props {
  onAddSite(): void;
  onLoadSamples(): void;
}

/** Friendly first-run screen: what the app does, in three plain steps. */
export function EmptyState({ onAddSite, onLoadSamples }: Props) {
  return (
    <section className="empty-state" aria-labelledby="empty-title">
      <div className="empty-icon" aria-hidden="true">
        🧭
      </div>
      <h2 id="empty-title">Start by adding your first Site</h2>
      <p className="empty-lead">
        A <strong>Site</strong> is any web property you want to keep an eye on — usually a prospect's homepage.
        The app analyzes each one and gives you a clear <strong>Insight</strong>: a score, a follow-up date and
        the key company details.
      </p>

      <ol className="empty-steps">
        <li>
          <span className="empty-step-num" aria-hidden="true">1</span>
          <div><strong>Add a Site</strong> — paste a web address, pick your sales functions.</div>
        </li>
        <li>
          <span className="empty-step-num" aria-hidden="true">2</span>
          <div><strong>Give it an LLM Profile</strong> — choose the brain behind the analysis (presets included).</div>
        </li>
        <li>
          <span className="empty-step-num" aria-hidden="true">3</span>
          <div><strong>Run Insights</strong> — watch the status move Queued → In Progress → Completed.</div>
        </li>
      </ol>

      <div className="empty-actions">
        <button type="button" className="btn btn-primary btn-lg" onClick={onAddSite} data-tour="add-site">
          ＋ Add your first Site
        </button>
        <button type="button" className="btn btn-ghost btn-lg" onClick={onLoadSamples}>
          ✨ Explore with 3 sample sites
        </button>
      </div>
      <p className="empty-hint">Everything runs locally in your browser — no account, no setup.</p>
    </section>
  );
}
