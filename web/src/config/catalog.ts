import type { LLMProfile, ModelId, SalesFunctionKey } from '../types';

/**
 * Static catalog data — the knobs you most likely want to tweak live here.
 *
 * • MAX_SITES        → hard cap on how many sites a user can track
 * • SALES_FUNCTIONS  → the sales functions offered per site
 * • MODELS           → simulated LLM tiers (speed vs. depth trade-off)
 * • LLM_PRESETS      → ready-made LLM profiles for non-technical users
 * • DEFAULT_PROFILE  → starting profile when adding a site
 */

export const MAX_SITES = 10;

/** How many pipelines may run at the same time; the rest stay Queued. */
export const MAX_CONCURRENT_RUNS = 2;

/** How many past runs we keep per site. */
export const MAX_RUNS_PER_SITE = 15;

export interface SalesFunctionInfo {
  key: SalesFunctionKey;
  label: string;
  /** One-line, plain-English explanation shown next to the checkbox. */
  short: string;
}

export const SCAN_STEP_LABEL = 'Website Scan';

export const SALES_FUNCTIONS: SalesFunctionInfo[] = [
  {
    key: 'lead-scoring',
    label: 'Lead Scoring',
    short: 'A 0–100 score showing how well this site matches your ideal customer.',
  },
  {
    key: 'follow-up',
    label: 'Follow-up Planner',
    short: 'When to reach out next, plus a suggested message angle.',
  },
  {
    key: 'competitor-check',
    label: 'Competitor Check',
    short: 'Which competitors are also circling this account.',
  },
  {
    key: 'contact-discovery',
    label: 'Contact Discovery',
    short: 'Likely decision-makers worth talking to.',
  },
  {
    key: 'news-monitoring',
    label: 'Recent Activity',
    short: 'Fresh buying signals: funding, hiring, launches, expansions.',
  },
];

export interface ModelInfo {
  id: ModelId;
  label: string;
  blurb: string;
  /** Base seconds each pipeline step takes — lower is faster. */
  secondsPerStep: number;
  /** How much extra detail the model surfaces (1 = normal). */
  richness: number;
}

export const MODELS: ModelInfo[] = [
  {
    id: 'fast',
    label: 'Quick',
    blurb: 'Fastest results, lighter detail. Great for first passes.',
    secondsPerStep: 1.1,
    richness: 0.7,
  },
  {
    id: 'balanced',
    label: 'Balanced',
    blurb: 'A good mix of speed and depth. The everyday choice.',
    secondsPerStep: 1.9,
    richness: 1,
  },
  {
    id: 'thorough',
    label: 'Thorough',
    blurb: 'Slowest, but digs up the richest insights.',
    secondsPerStep: 2.9,
    richness: 1.4,
  },
];

export function modelById(id: ModelId): ModelInfo {
  return MODELS.find((m) => m.id === id) ?? MODELS[1];
}

export const DEFAULT_PROFILE: LLMProfile = {
  name: 'Balanced Analyst',
  model: 'balanced',
  context: 'We sell B2B software that helps revenue teams automate prospect research.',
  prompt: 'Focus on buying signals: growth, hiring, new funding, and budget hints.',
  creativity: 0.4,
};

export interface ProfilePreset {
  label: string;
  description: string;
  profile: LLMProfile;
}

export const LLM_PRESETS: ProfilePreset[] = [
  {
    label: 'Quick Scanner',
    description: 'Rapid first-pass triage of many sites.',
    profile: {
      name: 'Quick Scanner',
      model: 'fast',
      context: DEFAULT_PROFILE.context,
      prompt: 'Give me the headline facts only — score, one-line summary, next action.',
      creativity: 0.2,
    },
  },
  {
    label: 'Balanced Analyst',
    description: 'The everyday default: solid detail, sensible speed.',
    profile: { ...DEFAULT_PROFILE },
  },
  {
    label: 'Deep Researcher',
    description: 'Maximum depth for high-value accounts.',
    profile: {
      name: 'Deep Researcher',
      model: 'thorough',
      context: DEFAULT_PROFILE.context,
      prompt:
        'Dig deep: buying committee, competitive pressures, timing signals, and likely objections.',
      creativity: 0.6,
    },
  },
];
