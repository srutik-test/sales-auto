import { MAX_SITES } from '../config/catalog';
import { useApp } from '../state/store';
import { sampleSites } from '../services/samples';
import { useToast } from './Toasts';
import { EmptyState } from './EmptyState';
import { InfoTip } from './InfoTip';
import { SiteCard } from './SiteCard';

interface Props {
  onOpenSite(siteId: string): void;
  onAddSite(): void;
}

/** View 1 · the dashboard grid: one card per site + the "Add Site" action. */
export function Dashboard({ onOpenSite, onAddSite }: Props) {
  const { sites, latestRun, isBusy, queueRun, deleteSite, addSite } = useApp();
  const toast = useToast();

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

  if (sites.length === 0) {
    return <EmptyState onAddSite={onAddSite} onLoadSamples={handleSamples} />;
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
            date and key details here. You can track up to {MAX_SITES}.
          </InfoTip>
        </div>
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

      {sites.length >= MAX_SITES && (
        <p className="limit-note" role="note">
          You've reached the {MAX_SITES}-site limit. Remove a site to add a new one.
        </p>
      )}

      <div className="card-grid">
        {sites.map((site) => (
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
    </section>
  );
}
