import { useMemo, useState } from 'react';
import { MAX_SITES } from '../config/catalog';
import { useApp } from '../state/store';
import { sampleSites } from '../services/samples';
import { BulkImportModal } from './BulkImportModal';
import { useToast } from './Toasts';
import { EmptyState } from './EmptyState';
import { InfoTip } from './InfoTip';
import { SiteCard } from './SiteCard';

interface Props {
  onOpenSite(siteId: string): void;
  onAddSite(): void;
  onOpenSettings(): void;
}

/** View 1 · the dashboard grid: one card per site + add/import/run actions. */
export function Dashboard({ onOpenSite, onAddSite, onOpenSettings }: Props) {
  const { sites, latestRun, isBusy, queueRun, deleteSite, addSite } = useApp();
  const toast = useToast();
  const [bulkOpen, setBulkOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sites;
    return sites.filter((s) => s.name.toLowerCase().includes(q) || s.url.toLowerCase().includes(q));
  }, [sites, query]);

  const idleCount = sites.filter((s) => !isBusy(s.id)).length;

  const handleDelete = (siteId: string, name: string) => {
    if (window.confirm(`Remove "${name}" and all of its insights? This can't be undone.`)) {
      deleteSite(siteId);
      toast(`Removed ${name}.`, 'info');
    }
  };

  const handleSamples = () => {
    for (const site of sampleSites().slice(0, MAX_SITES - sites.length)) {
      if (addSite(site)) queueRun(site);
    }
    toast('Sample sites added — analyses are starting now. ✨', 'success');
  };

  const handleRunAll = () => {
    const liveCount = sites.filter((s) => s.llmProfile.provider !== 'demo' && !isBusy(s.id)).length;
    const costNote =
      liveCount > 0
        ? `\n\n⚠ ${liveCount} of these use a LIVE provider — real API calls to your configured provider(s) will incur cost.`
        : '';
    if (!window.confirm(`Run a fresh analysis for all ${idleCount} idle site${idleCount === 1 ? '' : 's'}?${costNote}\n\nThe queue processes a few at a time.`)) {
      return;
    }
    let queued = 0;
    for (const site of sites) {
      if (!isBusy(site.id)) {
        queueRun(site);
        queued++;
      }
    }
    toast(`${queued} analyses queued — running in parallel. 🚀`, 'success');
  };

  if (sites.length === 0) {
    return (
      <>
        <EmptyState onAddSite={onAddSite} onLoadSamples={handleSamples} />
        <div className="empty-bulk">
          <span className="empty-hint">Have a spreadsheet of prospect websites?</span>
          <button type="button" className="btn btn-ghost btn-lg" onClick={() => setBulkOpen(true)} data-tour="bulk">
            ⇪ Import a whole list
          </button>
        </div>
        <BulkImportModal open={bulkOpen} onClose={() => setBulkOpen(false)} onOpenSettings={onOpenSettings} />
      </>
    );
  }

  return (
    <section aria-labelledby="dashboard-title">
      <div className="toolbar">
        <div className="toolbar-title">
          <h2 id="dashboard-title">
            Your Sites{' '}
            <span className="count-badge">
              {sites.length}/{MAX_SITES}
            </span>
          </h2>
          <InfoTip label="Sites">
            A Site is a web property you track. The app analyzes each one and keeps its latest score, follow-up
            date and report here.
          </InfoTip>
        </div>
        <div className="toolbar-actions">
          {sites.length > 5 && (
            <input
              type="search"
              className="search-input"
              placeholder="Filter sites…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Filter sites by name or address"
            />
          )}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleRunAll}
            disabled={idleCount === 0}
            title="Queue a fresh analysis for every idle site (a few run in parallel)"
          >
            ▶ Run all ({idleCount})
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setBulkOpen(true)} data-tour="bulk">
            ⇪ Import list
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onAddSite}
            disabled={sites.length >= MAX_SITES}
            data-tour="add-site"
            title={sites.length >= MAX_SITES ? `You've reached the ${MAX_SITES}-site limit` : 'Track a new website'}
          >
            ＋ Add Site
          </button>
        </div>
      </div>

      {sites.length >= MAX_SITES && (
        <p className="limit-note" role="note">
          You've reached the {MAX_SITES}-site limit. Remove a site to add a new one.
        </p>
      )}

      {filtered.length === 0 ? (
        <p className="detail-empty">No sites match “{query}”.</p>
      ) : (
        <div className="card-grid">
          {filtered.map((site) => (
            <SiteCard
              key={site.id}
              site={site}
              latestRun={latestRun(site.id)}
              busy={isBusy(site.id)}
              onRun={() => queueRun(site)}
              onOpen={() => onOpenSite(site.id)}
              onDelete={() => handleDelete(site.id, site.name)}
            />
          ))}
        </div>
      )}

      <BulkImportModal open={bulkOpen} onClose={() => setBulkOpen(false)} onOpenSettings={onOpenSettings} />
    </section>
  );
}
