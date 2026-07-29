/**
 * Core domain vocabulary used across the whole app.
 *
 *   Site        → a web property you want sales insights about
 *   LLM Profile → per-site "brain" (which provider + model, context, prompt)
 *   Run         → one analysis of a site, step by step (the pipeline)
 *   Insight     → the results a run produces (score, follow-up, full report)
 *   Status      → queued → in-progress → completed | failed
 */

export type Status = 'queued' | 'in-progress' | 'completed' | 'failed';

export type SalesFunctionKey =
  | 'lead-scoring'
  | 'follow-up'
  | 'competitor-check'
  | 'contact-discovery'
  | 'news-monitoring';

/** Every "brain" the app can use. 'demo' = offline simulation, no key needed. */
export type ProviderId =
  | 'demo'
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'groq'
  | 'mistral'
  | 'ollama'
  | 'custom';

/** Speed tiers used by the offline demo mode. */
export type DemoTier = 'fast' | 'balanced' | 'thorough';

export interface LLMProfile {
  /** Friendly name, e.g. "GPT-4o-mini Analyst". */
  name: string;
  /** Which brain powers this site's analysis. */
  provider: ProviderId;
  /** Model id, e.g. "gpt-4o-mini", "claude-3-5-haiku-latest", "llama3.1:8b". */
  model: string;
  /** Demo mode only: how quick/deep the simulation runs. */
  demoTier: DemoTier;
  /** What YOU sell / your ideal customer — used as grounding context. */
  context: string;
  /** Focus instructions the analysis should pay attention to. */
  prompt: string;
  /** 0 = focused & predictable, 1 = creative & exploratory (= temperature). */
  creativity: number;
}

/** Connection details for one provider (keys live here, NOT in site profiles). */
export interface ProviderConnection {
  apiKey?: string;
  baseUrl?: string;
}

/** Settings panel state, keyed by provider ('demo' has no connection). */
export type ProviderSettings = Partial<Record<ProviderId, ProviderConnection>>;

export interface Site {
  id: string;
  name: string;
  url: string; // normalized, always including https://
  functions: SalesFunctionKey[];
  llmProfile: LLMProfile;
  createdAt: string; // ISO
}

export interface PipelineStep {
  key: string; // 'scan' or a SalesFunctionKey
  label: string;
  status: Status;
  progress: number; // 0–100
  startedAt: string | null;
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

// ── Rich report sections (mirroring the prospect-analysis sample) ───────────

export interface ScoreBreakdownRow {
  category: string;
  score: number; // 0–100
  weight: number; // 0–1, sums to 1
  finding: string;
}

export interface DecisionMaker {
  name: string;
  title: string;
  buyingRole: string; // Economic Buyer / Champion / …
  anchor: string; // personalization anchor
  strategy: string; // approach strategy
}

export interface BantRow {
  dimension: string; // Budget / Authority / Need / Timeline
  score: number; // 0–25
  evidence: string;
  confidence: string;
}

export interface MeddicRow {
  element: string;
  finding: string;
  confidence: string;
}

export interface ObjectionPrep {
  objection: string;
  response: string;
}

export interface FirstEmail {
  subjectA: string;
  subjectB: string;
  body: string;
  cta: string;
}

export interface OutreachPlan {
  framework: string;
  channels: string;
  objections: ObjectionPrep[];
  firstEmail: FirstEmail;
}

export interface ActionPlan {
  immediate: string[]; // next 24–48 h
  shortTerm: string[]; // 1–2 weeks
  longTerm: string[]; // 1–3 months
}

/**
 * Results of a run. Sections are optional: the enabled sales functions and
 * the provider decide what gets produced. Anything the website did not state
 * stays undefined / is listed in `unverified` — never invented.
 */
export interface Insight {
  // ── Core (always present in demo & live modes when functions enabled) ──
  score?: number; // 0–100
  grade?: 'A' | 'B' | 'C' | 'D';
  summary?: string; // one-line verdict shown on cards
  followUp?: FollowUpInfo;
  details: KeyDetail[]; // produced by the Website Scan
  competitors: string[];
  contacts: Contact[];
  activities: string[];

  // ── Rich report sections ──
  executiveSummary?: string;
  snapshot?: KeyDetail[];
  scoreBreakdown?: ScoreBreakdownRow[];
  companyProfile?: string;
  decisionMakers?: DecisionMaker[];
  bant?: BantRow[];
  meddic?: MeddicRow[];
  buyingSignals?: string[];
  redFlags?: string[];
  competitiveAngles?: string[];
  outreach?: OutreachPlan;
  actionPlan?: ActionPlan;

  // ── Honesty / anti-hallucination metadata ──
  confidence?: 'high' | 'medium' | 'low';
  /** Fields the website did NOT state (rendered instead of guessing). */
  unverified?: string[];
  /** Where the analysis came from ("simulated demo" or "N chars from M pages"). */
  evidenceNote?: string;
  /** Deterministic contact hints scraped from the site (emails, phones, socials). */
  contactHints?: string[];
  /** Pages that were actually read for this analysis. */
  analyzedPages?: { url: string; chars: number }[];
}

export interface Run {
  id: string;
  siteId: string;
  status: Status;
  /** Whether this run used the offline simulator or a live LLM provider. */
  mode: 'demo' | 'live';
  overallProgress: number; // 0–100
  steps: PipelineStep[];
  stepDurationsMs: number[]; // demo-mode pacing; live mode caps progress instead
  insight: Insight | null;
  error: string | null; // user-friendly failure message when status === 'failed'
  queuedAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface ExportBundle {
  app: 'sales-insights-hub';
  version: 2;
  exportedAt: string;
  sites: Site[];
  runs: Record<string, Run[]>;
}

/** Website text + deterministic facts extracted before a live analysis. */
export interface SiteContent {
  finalUrl: string;
  title: string;
  description: string;
  /** Best-effort company name from structured metadata (not LLM). */
  companyName: string | null;
  /** Trustworthy facts from Schema.org JSON-LD / meta tags. */
  facts: string[];
  /** Emails, phones, social profiles found as links on the site. */
  contactHints: string[];
  /** Combined, truncated plain text from homepage + key subpages. */
  text: string;
  pagesFetched: { url: string; chars: number }[];
}
