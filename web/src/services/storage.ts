import { DEFAULT_PROFILE, MAX_SITES, PROVIDERS, SALES_FUNCTIONS } from '../config/catalog';
import type { ExportBundle, LLMProfile, ProviderSettings, Run, SalesFunctionKey, Site } from '../types';
import { normalizeUrl, prettyNameFromUrl } from '../utils/url';
import { uid } from '../utils/id';

/**
 * Persistence layer: everything is stored in the browser's localStorage,
 * which keeps the app fully frontend-only. Keys are versioned so format
 * changes can migrate safely.
 *
 *   sih.sites.v1    → sites (their LLMProfile is migrated v1 → v2 on load)
 *   sih.runs.v1     → run history
 *   sih.settings.v1 → provider connections (API keys, base URLs)
 *   sih.tour.v1     → onboarding tour flag
 */

const SITES_KEY = 'sih.sites.v1';
const RUNS_KEY = 'sih.runs.v1';
const SETTINGS_KEY = 'sih.settings.v1';
const TOUR_KEY = 'sih.tour.v1';

// ── Load ────────────────────────────────────────────────────────────────────

export interface PersistedState {
  sites: Site[];
  runs: Record<string, Run[]>;
  settings: ProviderSettings;
}

export function loadPersisted(): PersistedState {
  try {
    const sites = coerceSites(JSON.parse(localStorage.getItem(SITES_KEY) ?? 'null'));
    const runs = coerceRuns(JSON.parse(localStorage.getItem(RUNS_KEY) ?? 'null'), sites);
    const settings = coerceSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null'));
    return { sites, runs, settings };
  } catch {
    return { sites: [], runs: {}, settings: {} };
  }
}

// ── Save ────────────────────────────────────────────────────────────────────

export function savePersisted(state: PersistedState): void {
  try {
    localStorage.setItem(SITES_KEY, JSON.stringify(state.sites));
    localStorage.setItem(RUNS_KEY, JSON.stringify(state.runs));
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
  } catch {
    // Storage full or unavailable — the app keeps working in memory.
  }
}

// ── Onboarding tour flag ────────────────────────────────────────────────────

export function loadTourSeen(): boolean {
  return localStorage.getItem(TOUR_KEY) === 'yes';
}

export function saveTourSeen(): void {
  try {
    localStorage.setItem(TOUR_KEY, 'yes');
  } catch {
    /* non-fatal */
  }
}

// ── Export ──────────────────────────────────────────────────────────────────

export function buildExportJson(state: PersistedState): string {
  // NOTE: provider settings (API keys!) are deliberately NOT exported.
  const bundle: ExportBundle = {
    app: 'sales-insights-hub',
    version: 2,
    exportedAt: new Date().toISOString(),
    sites: state.sites,
    runs: onlyCompletedRuns(state.runs),
  };
  return JSON.stringify(bundle, null, 2);
}

// ── Import ──────────────────────────────────────────────────────────────────

export interface ParsedImport {
  sites: Site[];
  runs: Record<string, Run[]>;
}

/**
 * Parse + validate an exported JSON file. Throws an Error with a
 * human-friendly message the UI can show directly.
 */
export function parseImportJson(text: string): ParsedImport {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("That file isn't valid JSON. Please pick a file exported from Sales Insights Hub.");
  }
  if (typeof raw !== 'object' || raw === null || !Array.isArray((raw as { sites?: unknown }).sites)) {
    throw new Error("This doesn't look like a Sales Insights Hub export (no sites found inside).");
  }
  const partial = raw as Partial<ExportBundle>;
  const sites = coerceSites(partial.sites ?? null);
  if (sites.length === 0) {
    throw new Error('The file loaded, but no valid sites were found in it.');
  }
  const runs = onlyCompletedRuns(coerceRuns(partial.runs ?? null, sites));
  return { sites, runs };
}

// ── Validation / coercion helpers ───────────────────────────────────────────

const KNOWN_FUNCTIONS = new Set<string>(SALES_FUNCTIONS.map((f) => f.key));
const KNOWN_PROVIDERS = new Set<string>(PROVIDERS.map((p) => p.id));

function coerceProfile(raw: unknown): LLMProfile {
  const p = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const provider = typeof p.provider === 'string' && KNOWN_PROVIDERS.has(p.provider) ? (p.provider as LLMProfile['provider']) : 'demo';
  // Migration from v1 profiles: {model: 'fast'|'balanced'|'thorough'} → demo tiers.
  const legacyTier = p.model === 'fast' || p.model === 'balanced' || p.model === 'thorough' ? p.model : null;
  const demoTier =
    p.demoTier === 'fast' || p.demoTier === 'balanced' || p.demoTier === 'thorough'
      ? p.demoTier
      : (legacyTier as LLMProfile['demoTier']) ?? DEFAULT_PROFILE.demoTier;
  return {
    name: typeof p.name === 'string' && p.name.trim() ? p.name : DEFAULT_PROFILE.name,
    provider,
    model: typeof p.model === 'string' && !legacyTier ? p.model : provider === 'demo' ? 'simulated' : '',
    demoTier,
    context: typeof p.context === 'string' ? p.context : DEFAULT_PROFILE.context,
    prompt: typeof p.prompt === 'string' ? p.prompt : DEFAULT_PROFILE.prompt,
    creativity: typeof p.creativity === 'number' && p.creativity >= 0 && p.creativity <= 1 ? p.creativity : DEFAULT_PROFILE.creativity,
  };
}

function coerceSite(raw: unknown): Site | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const s = raw as Partial<Site>;
  if (typeof s.url !== 'string') return null;
  const url = normalizeUrl(s.url);
  if (!url) return null;
  const functions = (Array.isArray(s.functions) ? s.functions : []).filter(
    (f): f is SalesFunctionKey => typeof f === 'string' && KNOWN_FUNCTIONS.has(f),
  );
  return {
    id: typeof s.id === 'string' && s.id ? s.id : uid(),
    name: typeof s.name === 'string' && s.name.trim() ? s.name : prettyNameFromUrl(url),
    url,
    functions: functions.length > 0 ? functions : SALES_FUNCTIONS.map((f) => f.key),
    llmProfile: coerceProfile(s.llmProfile),
    createdAt: typeof s.createdAt === 'string' ? s.createdAt : new Date().toISOString(),
  };
}

function coerceSites(raw: unknown): Site[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Site[] = [];
  for (const item of raw) {
    const site = coerceSite(item);
    if (!site || seen.has(site.url) || out.length >= MAX_SITES) continue;
    seen.add(site.url);
    out.push(site);
  }
  return out;
}

const VALID_STATUS = new Set(['queued', 'in-progress', 'completed', 'failed']);

function coerceRun(raw: unknown, siteId: string): Run | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Partial<Run>;
  if (!VALID_STATUS.has(String(r.status))) return null;
  const steps = Array.isArray(r.steps)
    ? r.steps
        .filter((s): s is Run['steps'][number] => typeof s === 'object' && s !== null && typeof (s as { label?: unknown }).label === 'string')
        .map((s) => ({
          key: String(s.key ?? 'step'),
          label: s.label,
          status: VALID_STATUS.has(String(s.status)) ? s.status : 'queued',
          progress: typeof s.progress === 'number' ? Math.min(100, Math.max(0, s.progress)) : 0,
          startedAt: typeof s.startedAt === 'string' ? s.startedAt : null,
          completedAt: typeof s.completedAt === 'string' ? s.completedAt : null,
        }))
    : [];
  return {
    id: typeof r.id === 'string' && r.id ? r.id : uid(),
    siteId,
    status: r.status as Run['status'],
    mode: r.mode === 'live' ? 'live' : 'demo',
    overallProgress: typeof r.overallProgress === 'number' ? Math.min(100, Math.max(0, r.overallProgress)) : 0,
    steps,
    stepDurationsMs: Array.isArray(r.stepDurationsMs) ? r.stepDurationsMs : steps.map(() => 2000),
    insight: (r.insight as Run['insight']) ?? null,
    error: typeof r.error === 'string' ? r.error : null,
    queuedAt: typeof r.queuedAt === 'string' ? r.queuedAt : new Date().toISOString(),
    startedAt: typeof r.startedAt === 'string' ? r.startedAt : null,
    completedAt: typeof r.completedAt === 'string' ? r.completedAt : null,
  };
}

function coerceRuns(raw: unknown, sites: Site[]): Record<string, Run[]> {
  const out: Record<string, Run[]> = {};
  if (typeof raw !== 'object' || raw === null) return out;
  const siteIds = new Set(sites.map((s) => s.id));
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!siteIds.has(key) || !Array.isArray(value)) continue;
    const runs = value.map((r) => coerceRun(r, key)).filter((r): r is Run => r !== null);
    if (runs.length > 0) out[key] = runs;
  }
  return out;
}

function coerceSettings(raw: unknown): ProviderSettings {
  if (typeof raw !== 'object' || raw === null) return {};
  const out: ProviderSettings = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!KNOWN_PROVIDERS.has(key) || key === 'demo') continue;
    if (typeof value !== 'object' || value === null) continue;
    const conn = value as { apiKey?: unknown; baseUrl?: unknown };
    out[key as keyof ProviderSettings] = {
      apiKey: typeof conn.apiKey === 'string' ? conn.apiKey : undefined,
      baseUrl: typeof conn.baseUrl === 'string' ? conn.baseUrl : undefined,
    };
  }
  return out;
}

/**
 * Only completed runs are ever exported/imported. Queued or in-progress
 * runs are tied to live timers/API calls, so carrying them across sessions
 * would resurrect pipelines that can't finish.
 */
export function onlyCompletedRuns(runs: Record<string, Run[]>): Record<string, Run[]> {
  const out: Record<string, Run[]> = {};
  for (const [siteId, list] of Object.entries(runs)) {
    const done = list.filter((r) => r.status === 'completed');
    if (done.length > 0) out[siteId] = done;
  }
  return out;
}
