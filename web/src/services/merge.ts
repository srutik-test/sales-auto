import { MAX_RUNS_PER_SITE, MAX_SITES } from '../config/catalog';
import type { Run, Site } from '../types';
import { uid } from '../utils/id';
import type { ParsedImport } from './storage';

export interface MergeResult {
  sites: Site[];
  runs: Record<string, Run[]>;
  stats: { added: number; updated: number; skipped: number };
}

/**
 * Merge an imported bundle into the current state.
 *
 * • Same URL as an existing site → update that site's settings, keep its id
 *   (so existing history stays attached) and merge its completed runs.
 * • New URL → add it, until MAX_SITES is reached; extras are skipped.
 */
export function mergeImport(
  currentSites: Site[],
  currentRuns: Record<string, Run[]>,
  parsed: ParsedImport,
): MergeResult {
  const sites = [...currentSites];
  const runs: Record<string, Run[]> = { ...currentRuns };
  const stats = { added: 0, updated: 0, skipped: 0 };

  for (const incoming of parsed.sites) {
    const existing = sites.find((s) => s.url === incoming.url);
    if (existing) {
      // Update settings in place; reuse the existing id for stability.
      Object.assign(existing, { ...incoming, id: existing.id, createdAt: existing.createdAt });
      const importedRuns = (parsed.runs[incoming.id] ?? []).map((r) => ({
        ...r,
        id: uid(), // regenerate ids so imports can never collide
        siteId: existing.id,
      }));
      runs[existing.id] = mergeRunLists(runs[existing.id] ?? [], importedRuns);
      stats.updated++;
    } else if (sites.length < MAX_SITES) {
      const id = sites.some((s) => s.id === incoming.id) ? uid() : incoming.id;
      sites.push({ ...incoming, id });
      const importedRuns = (parsed.runs[incoming.id] ?? []).map((r) => ({ ...r, id: uid(), siteId: id }));
      if (importedRuns.length > 0) runs[id] = mergeRunLists(runs[id] ?? [], importedRuns);
      stats.added++;
    } else {
      stats.skipped++;
    }
  }

  return { sites, runs, stats };
}

function mergeRunLists(current: Run[], incoming: Run[]): Run[] {
  const seen = new Set(current.map((r) => `${r.completedAt}|${r.overallProgress}`));
  const fresh = incoming.filter((r) => !seen.has(`${r.completedAt}|${r.overallProgress}`));
  return [...current, ...fresh]
    .sort((a, b) => (b.completedAt ?? b.queuedAt).localeCompare(a.completedAt ?? a.queuedAt))
    .slice(0, MAX_RUNS_PER_SITE);
}
