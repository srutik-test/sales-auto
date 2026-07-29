import { useMemo, useState } from 'react';
import { MAX_SITES } from '../config/catalog';
import { useApp } from '../state/store';
import { sampleSites } from '../services/samples';
import type { Site } from '../types';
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

type GradeFilter = 'all' | 'A' | 'B' | 'C' | 'D' | 'unscored';
type StatusFilter = 'all' | 'completed' | 'in-progress' | 'queued' | 'failed' | 'not-run';
type SortKey = 'recent' | 'score' | 'name' | 'followup';

const GRADE_CHIPS: { key: GradeFilter; label: string }[] = [
  { key: 'all', label: 'All grades' },
  { key: 'A', label: 'A' },
  { key: 'B', label: 'B' },
  { key: 'C', label: 'C' },
  { key: 'D', label: 'D' },
  { key: 'unscored', label: 'Unscored' },
];

const STATUS_CHIPS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'All statuses' },
  { key: 'completed', label: '✅ Completed' },
  { key: 'in-progress', label: '⏳ In Progress' },
  { key: 'queued', label: '🕓 Queued' },
  { key: 'failed', label: '⚠ Failed' },
  { key: 'not-run', label: 'Never analyzed' },
];

/** View 1 · the dashboard grid: one card per site + add/import/run actions. */
export function Dashboard({ onOpenSite, onAddSite, onOpenSettings }: Props) {
  const { sites, runs, latestRun, isBusy, queueRun, deleteSite, addSite } = useApp();
  const toast = useToast();
  const [bulkOpen, setBulkOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<GradeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sort, setSort] = useState<SortKey>('recent');

  /** Latest completed run's grade — 'unscored' if no run completed yet. */
  const gradeOf = (site: Site): string => {
    const run = runs[site.id]?.find((r) => r.status === 'completed' && r.insight);
    return run?.insight?.grade ?? 'unscored';
  };

  /** Newest run's status — 'not-run' when the site was never analyzed. */
  const statusOf = (site: Site): StatusFilter => {
    const top = runs[site.id]?.[0];
    return top ? top.status : 'not-run';
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = sites;
    if (q) list = list.filter((s) => s.name.toLowerCase().includes(q) || s.url.toLowerCase().includes(q));
    if (gradeFilter !== 'all') list = list.filter((s) => gradeOf(s) === gradeFilter);
    if (statusFilter !== 'all') list = list.filter((s) => statusOf(s) === statusFilter);
    const followRank = (s: Site): number => {
      const fu = runs[s.id]?.find((r) => r.status === 'completed')?.insight?.followUp;
      const rank = fu?.state === 'overdue' ? 0 : fu?.state === 'due-today' ? 1 : 2;
      const when = fu?.dueDate ?? '9999';
      return rank * 10_000_000_000 + Date.parse(when);
    };
    const lastActivity = (s: Site): number => {
      const top = runs[s.id]?.[0];
      return Date.parse(top?.completedAt ?? top?.queuedAt ?? s.createdAt) || 0;
    };
    const sorted = [...list].sort((a, b) => {
      switch (sort) {
        case 'score': {
          const sa = runs[a.id]?.find((r) => r.status === 'completed')?.insight?.score ?? -1;
          const sb = runs[b.id]?.find((r) => r.status === 'completed')?.insight?.score ?? -1;
          if (sb !== sa) return sb - sa;
          return lastActivity(b) - lastActivity(a);
        }
        case 'name':
          return a.name.localeCompare(b.name);
        case 'followup':
          return followRank(a) - followRank(b);
        default:
          return lastActivity(b) - lastActivity(a);
      }
    });
    return sorted;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sites, runs, query, gradeFilter, statusFilter, sort]);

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

      {/* Filter bar: search + grade filter + status filter + sort */}
      <div className="filter-bar" role="region" aria-label="Filter and sort sites">
        <input
          type="search"
          className="search-input"
          placeholder="🔍 Search name or website…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search sites by name or address"
        />
        <div className="chip-row" role="group" aria-label="Filter by status">
          {STATUS_CHIPS.map((chip) => (
            <button
              key={chip.key}
              type="button"
              className={`filter-chip ${statusFilter === chip.key ? 'is-active' : ''}`}
              onClick={() => setStatusFilter(chip.key)}
              aria-pressed={statusFilter === chip.key}
            >
              {chip.label}
            </button>
          ))}
        </div>
        <div className="chip-row" role="group" aria-label="Filter by grade">
          {GRADE_CHIPS.map((chip) => (
            <button
              key={chip.key}
              type="button"
              className={`filter-chip ${gradeFilter === chip.key ? 'is-active' : ''} ${chip.key !== 'all' && chip.key !== 'unscored' ? `grade-${chip.key}` : ''}`}
              onClick={() => setGradeFilter(chip.key)}
              aria-pressed={gradeFilter === chip.key}
            >
              {chip.label}
            </button>
          ))}
        </div>
        <label className="sort-label">
          Sort by{' '}
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sort sites by">
            <option value="recent">Recent activity</option>
            <option value="score">Score (high → low)</option>
            <option value="followup">Follow-up urgency</option>
            <option value="name">Name (A → Z)</option>
          </select>
        </label>
      </div>

      {sites.length >= MAX_SITES && (
        <p className="limit-note" role="note">
          You've reached the {MAX_SITES}-site limit. Remove a site to add a new one.
        </p>
      )}

      {filtered.length === 0 ? (
        <p className="detail-empty">
          No sites match the current filters.{' '}
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setQuery('');
              setGradeFilter('all');
              setStatusFilter('all');
            }}
          >
            Clear filters
          </button>
        </p>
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
