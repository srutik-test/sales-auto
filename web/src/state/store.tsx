import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from 'react';
import { MAX_RUNS_PER_SITE, MAX_SITES } from '../config/catalog';
import { createRun } from '../services/mockApi';
import { mergeImport, type MergeResult } from '../services/merge';
import { loadPersisted, savePersisted, type ParsedImport } from '../services/storage';
import type { ProviderConnection, ProviderId, ProviderSettings, Run, Site } from '../types';

/**
 * Global app state, kept in a single Context + reducer (no external libs).
 *
 *   state.sites    → the tracked sites (max MAX_SITES)
 *   state.runs     → siteId → list of runs, newest first
 *   state.settings → provider connections (API keys, base URLs)
 */

export interface AppState {
  sites: Site[];
  runs: Record<string, Run[]>;
  settings: ProviderSettings;
}

export type Action =
  | { type: 'site/add'; site: Site }
  | { type: 'site/update'; site: Site }
  | { type: 'site/delete'; siteId: string }
  | { type: 'run/queue'; run: Run }
  | { type: 'run/patch'; siteId: string; runId: string; patch: Partial<Run> }
  | { type: 'settings/update'; provider: ProviderId; connection: ProviderConnection | null }
  | { type: 'state/replace-all'; sites: Site[]; runs: Record<string, Run[]> };

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'site/add': {
      if (state.sites.length >= MAX_SITES) return state;
      if (state.sites.some((s) => s.url === action.site.url)) return state;
      return { ...state, sites: [...state.sites, action.site] };
    }
    case 'site/update': {
      return {
        ...state,
        sites: state.sites.map((s) => (s.id === action.site.id ? action.site : s)),
      };
    }
    case 'site/delete': {
      const runs = { ...state.runs };
      delete runs[action.siteId];
      return { ...state, sites: state.sites.filter((s) => s.id !== action.siteId), runs };
    }
    case 'run/queue': {
      const list = [action.run, ...(state.runs[action.run.siteId] ?? [])];
      return { ...state, runs: { ...state.runs, [action.run.siteId]: list.slice(0, MAX_RUNS_PER_SITE) } };
    }
    case 'run/patch': {
      const list = state.runs[action.siteId];
      if (!list) return state;
      return {
        ...state,
        runs: {
          ...state.runs,
          [action.siteId]: list.map((r) => (r.id === action.runId ? { ...r, ...action.patch } : r)),
        },
      };
    }
    case 'settings/update': {
      const settings = { ...state.settings };
      if (action.connection === null) delete settings[action.provider];
      else settings[action.provider] = action.connection;
      return { ...state, settings };
    }
    case 'state/replace-all': {
      return { ...state, sites: action.sites, runs: action.runs };
    }
    default:
      return state;
  }
}

/** Runs that were mid-flight when the tab closed become queued again;
 *  completed (and failed) runs stay exactly as they were. */
function requeueInterrupted(runs: Record<string, Run[]>): Record<string, Run[]> {
  const out: Record<string, Run[]> = {};
  for (const [siteId, list] of Object.entries(runs)) {
    out[siteId] = list.map((run) =>
      run.status === 'completed' || run.status === 'failed'
        ? run
        : {
            ...run,
            status: 'queued',
            overallProgress: 0,
            insight: null,
            startedAt: null,
            completedAt: null,
            steps: run.steps.map((s) => ({ ...s, status: 'queued', progress: 0, startedAt: null, completedAt: null })),
          },
    );
  }
  return out;
}

export interface AppApi {
  state: AppState;
  sites: Site[];
  runs: Record<string, Run[]>;
  /** Raw typed dispatch — used by the pipeline engine; UI code should prefer the helpers below. */
  dispatch: React.Dispatch<Action>;
  /** Look up the newest run for a site (or null if never run). */
  latestRun(siteId: string): Run | null;
  /** True while a site has a run in flight or waiting. */
  isBusy(siteId: string): boolean;
  addSite(site: Site): boolean;
  updateSite(site: Site): void;
  deleteSite(siteId: string): void;
  queueRun(site: Site): void;
  updateSettings(provider: ProviderId, connection: ProviderConnection | null): void;
  importData(parsed: ParsedImport): MergeResult['stats'];
}

const AppContext = createContext<AppApi | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, (): AppState => {
    const persisted = loadPersisted();
    return { sites: persisted.sites, runs: requeueInterrupted(persisted.runs), settings: persisted.settings };
  });

  // Persist on every change (data is tiny, so this is cheap).
  useEffect(() => {
    savePersisted(state);
  }, [state]);

  const latestRun = useCallback(
    (siteId: string): Run | null => state.runs[siteId]?.[0] ?? null,
    [state.runs],
  );

  const isBusy = useCallback(
    (siteId: string): boolean => {
      const run = state.runs[siteId]?.[0];
      return run?.status === 'queued' || run?.status === 'in-progress';
    },
    [state.runs],
  );

  const addSite = useCallback(
    (site: Site): boolean => {
      if (state.sites.length >= MAX_SITES || state.sites.some((s) => s.url === site.url)) return false;
      dispatch({ type: 'site/add', site });
      return true;
    },
    [state.sites],
  );

  const updateSite = useCallback((site: Site) => dispatch({ type: 'site/update', site }), []);

  const deleteSite = useCallback((siteId: string) => dispatch({ type: 'site/delete', siteId }), []);

  const queueRun = useCallback((site: Site) => dispatch({ type: 'run/queue', run: createRun(site) }), []);

  const updateSettings = useCallback(
    (provider: ProviderId, connection: ProviderConnection | null) =>
      dispatch({ type: 'settings/update', provider, connection }),
    [],
  );

  const importData = useCallback(
    (parsed: ParsedImport): MergeResult['stats'] => {
      const merged = mergeImport(state.sites, state.runs, parsed);
      dispatch({ type: 'state/replace-all', sites: merged.sites, runs: merged.runs });
      return merged.stats;
    },
    [state],
  );

  const api = useMemo<AppApi>(
    () => ({
      state,
      sites: state.sites,
      runs: state.runs,
      dispatch,
      latestRun,
      isBusy,
      addSite,
      updateSite,
      deleteSite,
      queueRun,
      updateSettings,
      importData,
    }),
    [state, latestRun, isBusy, addSite, updateSite, deleteSite, queueRun, updateSettings, importData],
  );

  return <AppContext.Provider value={api}>{children}</AppContext.Provider>;
}

export function useApp(): AppApi {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}
