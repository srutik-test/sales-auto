/**
 * Core domain vocabulary used across the whole app.
 *
 *   Site        → a web property you want sales insights about
 *   LLM Profile → per-site "brain settings" (model, context, prompt, creativity)
 *   Run         → one analysis of a site, step by step (the pipeline)
 *   Insight     → the results a run produces (score, follow-up, key details)
 *   Status      → queued → in-progress → completed
 */

export type Status = 'queued' | 'in-progress' | 'completed';

/** The sales functions a user can enable per site. */
export type SalesFunctionKey =
  | 'lead-scoring'
  | 'follow-up'
  | 'competitor-check'
  | 'contact-discovery'
  | 'news-monitoring';

/** Simulated model tiers for an LLM profile. */
export type ModelId = 'fast' | 'balanced' | 'thorough';

export interface LLMProfile {
  /** Friendly name, e.g. "Balanced Analyst". */
  name: string;
  /** Which simulated model tier to use. */
  model: ModelId;
  /** What YOU sell / your ideal customer — used as grounding context. */
  context: string;
  /** Focus instructions the analysis should pay attention to. */
  prompt: string;
  /** 0 = focused & predictable, 1 = creative & exploratory. */
  creativity: number;
}

export interface Site {
  id: string;
  /** Friendly label (auto-derived from the URL if left blank). */
  name: string;
  /** Normalized URL, always including https:// */
  url: string;
  functions: SalesFunctionKey[];
  llmProfile: LLMProfile;
  createdAt: string; // ISO timestamp
}

/** One step inside a pipeline run. */
export interface PipelineStep {
  key: string; // 'scan' or a SalesFunctionKey
  label: string;
  status: Status;
  progress: number; // 0–100
  startedAt: string | null; // ISO timestamps, filled while running
  completedAt: string | null;
}

export interface KeyDetail {
  label: string;
  value: string;
}

export type FollowUpState = 'overdue' | 'due-today' | 'scheduled' | 'none';

export interface FollowUpInfo {
  state: FollowUpState;
  dueDate: string | null; // ISO date (yyyy-mm-dd)
  recommendation: string;
}

export interface Contact {
  name: string;
  role: string;
}

/**
 * Results of a run. Every section is optional because the enabled
 * sales functions decide what gets produced.
 */
export interface Insight {
  score?: number; // 0–100, produced by Lead Scoring
  grade?: 'A' | 'B' | 'C' | 'D';
  summary?: string;
  followUp?: FollowUpInfo; // produced by Follow-up Planner
  details: KeyDetail[]; // always produced by the Website Scan
  competitors: string[]; // produced by Competitor Check
  contacts: Contact[]; // produced by Contact Discovery
  activities: string[]; // produced by Recent Activity
}

export interface Run {
  id: string;
  siteId: string;
  status: Status;
  overallProgress: number; // 0–100 across all steps
  steps: PipelineStep[];
  /** Pre-computed per-step durations (ms) so progress is smooth & resumable. */
  stepDurationsMs: number[];
  insight: Insight | null;
  queuedAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

/** Shape of the JSON file used by Export / Import. */
export interface ExportBundle {
  app: 'sales-insights-hub';
  version: 1;
  exportedAt: string;
  sites: Site[];
  runs: Record<string, Run[]>;
}
