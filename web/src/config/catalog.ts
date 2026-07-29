import type { DemoTier, LLMProfile, ProviderId, SalesFunctionKey } from '../types';

/**
 * Static catalog data — the knobs you most likely want to tweak live here.
 *
 * • MAX_SITES        → hard cap on tracked sites
 * • SALES_FUNCTIONS  → the sales functions offered per site
 * • PROVIDERS        → every "brain" the app supports (cloud + local + custom)
 * • DEMO_TIERS       → speed/depth tiers for the offline demo mode
 * • LLM_PRESETS      → ready-made brains for non-technical users
 */

export const MAX_SITES = 50;

/** How many pipelines may run at once; the rest stay Queued. */
export const MAX_CONCURRENT_RUNS = 3;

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

// ── AI providers ("brains") ─────────────────────────────────────────────────

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  blurb: string;
  /** True → no API key needed (demo simulates, ollama runs locally). */
  noKeyNeeded: boolean;
  needsBaseUrl: boolean;
  defaultBaseUrl?: string;
  defaultModel: string;
  modelSuggestions: string[];
  /** Where a user can create an API key / learn more. */
  docsUrl?: string;
  note?: string;
}

export const PROVIDERS: ProviderInfo[] = [
  {
    id: 'demo',
    label: 'Demo · Simulated (offline)',
    blurb: 'No key, no cost. Produces clearly-labelled sample insights — perfect for exploring the app.',
    noKeyNeeded: true,
    needsBaseUrl: false,
    defaultModel: 'simulated',
    modelSuggestions: [],
  },
  {
    id: 'openai',
    label: 'OpenAI (GPT)',
    blurb: 'gpt-4o-mini is a great, cheap default for structured analysis.',
    noKeyNeeded: false,
    needsBaseUrl: false,
    defaultModel: 'gpt-4o-mini',
    modelSuggestions: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1-nano'],
    docsUrl: 'https://platform.openai.com/api-keys',
  },
  {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    blurb: 'Careful, well-grounded writer — great for factual extraction.',
    noKeyNeeded: false,
    needsBaseUrl: false,
    defaultModel: 'claude-3-5-haiku-latest',
    modelSuggestions: ['claude-3-5-haiku-latest', 'claude-3-5-sonnet-latest', 'claude-3-7-sonnet-latest'],
    docsUrl: 'https://console.anthropic.com/settings/keys',
  },
  {
    id: 'gemini',
    label: 'Google (Gemini)',
    blurb: 'Fast and generous free tier — good for bulk lists of sites.',
    noKeyNeeded: false,
    needsBaseUrl: false,
    defaultModel: 'gemini-2.0-flash',
    modelSuggestions: ['gemini-2.0-flash', 'gemini-2.5-flash', 'gemini-2.5-pro'],
    docsUrl: 'https://aistudio.google.com/app/apikey',
  },
  {
    id: 'groq',
    label: 'Groq (ultra-fast)',
    blurb: 'Blazing fast open models (Llama) — ideal when importing many sites.',
    noKeyNeeded: false,
    needsBaseUrl: false,
    defaultModel: 'llama-3.3-70b-versatile',
    modelSuggestions: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
    docsUrl: 'https://console.groq.com/keys',
  },
  {
    id: 'mistral',
    label: 'Mistral AI',
    blurb: 'Strong European provider with affordable small models.',
    noKeyNeeded: false,
    needsBaseUrl: false,
    defaultModel: 'mistral-small-latest',
    modelSuggestions: ['mistral-small-latest', 'mistral-large-latest', 'ministral-8b-latest'],
    docsUrl: 'https://console.mistral.ai/api-keys',
  },
  {
    id: 'ollama',
    label: 'Ollama (local)',
    blurb: 'Run models on your own machine — private and free. Requires the Ollama app running locally.',
    noKeyNeeded: true,
    needsBaseUrl: true,
    defaultBaseUrl: 'http://localhost:11434',
    defaultModel: 'llama3.1:8b',
    modelSuggestions: ['llama3.1:8b', 'qwen2.5:7b', 'mistral:7b', 'phi4:14b'],
    docsUrl: 'https://ollama.com',
    note: 'Start Ollama, then run e.g. `ollama pull llama3.1:8b`. If the browser is blocked, launch Ollama with OLLAMA_ORIGINS="*" .',
  },
  {
    id: 'custom',
    label: 'Custom endpoint (OpenAI-compatible)',
    blurb: 'Any server that speaks the OpenAI chat API — LM Studio, vLLM, LiteLLM, Azure proxies…',
    noKeyNeeded: false,
    needsBaseUrl: true,
    defaultBaseUrl: 'http://localhost:1234/v1',
    defaultModel: 'local-model',
    modelSuggestions: [],
  },
];

export function providerById(id: ProviderId): ProviderInfo {
  return PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0];
}

// ── Demo-mode speed tiers ───────────────────────────────────────────────────

export interface DemoTierInfo {
  id: DemoTier;
  label: string;
  blurb: string;
  secondsPerStep: number;
  richness: number;
}

export const DEMO_TIERS: DemoTierInfo[] = [
  { id: 'fast', label: 'Quick', blurb: 'Fastest sample results, lighter detail.', secondsPerStep: 1.1, richness: 0.7 },
  { id: 'balanced', label: 'Balanced', blurb: 'A good mix of speed and depth.', secondsPerStep: 1.9, richness: 1 },
  { id: 'thorough', label: 'Thorough', blurb: 'Slowest, richest sample detail.', secondsPerStep: 2.9, richness: 1.4 },
];

export function tierById(id: DemoTier): DemoTierInfo {
  return DEMO_TIERS.find((t) => t.id === id) ?? DEMO_TIERS[1];
}

// ── Profiles & presets ──────────────────────────────────────────────────────

const DEFAULT_CONTEXT = 'We sell B2B software that helps revenue teams automate prospect research.';
const DEFAULT_PROMPT = 'Focus on buying signals: growth, hiring, new funding, and budget hints.';

export const DEFAULT_PROFILE: LLMProfile = {
  name: 'Demo · Balanced Analyst',
  provider: 'demo',
  model: 'simulated',
  demoTier: 'balanced',
  context: DEFAULT_CONTEXT,
  prompt: DEFAULT_PROMPT,
  creativity: 0.4,
};

export interface ProfilePreset {
  label: string;
  description: string;
  profile: LLMProfile;
}

const base = { context: DEFAULT_CONTEXT, prompt: DEFAULT_PROMPT };

export const LLM_PRESETS: ProfilePreset[] = [
  {
    label: 'Demo · Quick Scanner',
    description: 'Offline sample data, fastest.',
    profile: { name: 'Demo · Quick Scanner', provider: 'demo', model: 'simulated', demoTier: 'fast', ...base, creativity: 0.2 },
  },
  {
    label: 'Demo · Deep Researcher',
    description: 'Offline sample data, richest.',
    profile: { name: 'Demo · Deep Researcher', provider: 'demo', model: 'simulated', demoTier: 'thorough', prompt: 'Dig deep: buying committee, competitive pressures, timing signals, and likely objections.', context: DEFAULT_CONTEXT, creativity: 0.6 },
  },
  {
    label: 'OpenAI · GPT-4o mini',
    description: 'Cheap, reliable live analysis.',
    profile: { name: 'OpenAI · GPT-4o mini', provider: 'openai', model: 'gpt-4o-mini', demoTier: 'balanced', ...base, creativity: 0.3 },
  },
  {
    label: 'Claude · Haiku',
    description: 'Careful, well-grounded facts.',
    profile: { name: 'Claude · Haiku', provider: 'anthropic', model: 'claude-3-5-haiku-latest', demoTier: 'balanced', ...base, creativity: 0.3 },
  },
  {
    label: 'Gemini · 2.0 Flash',
    description: 'Fast, free-tier friendly.',
    profile: { name: 'Gemini · 2.0 Flash', provider: 'gemini', model: 'gemini-2.0-flash', demoTier: 'balanced', ...base, creativity: 0.3 },
  },
  {
    label: 'Groq · Llama 3.3 70B',
    description: 'Ultra-fast for bulk imports.',
    profile: { name: 'Groq · Llama 3.3 70B', provider: 'groq', model: 'llama-3.3-70b-versatile', demoTier: 'balanced', ...base, creativity: 0.3 },
  },
  {
    label: 'Ollama · Llama 3.1 8B (local)',
    description: 'Private, on your own machine.',
    profile: { name: 'Ollama · Llama 3.1', provider: 'ollama', model: 'llama3.1:8b', demoTier: 'balanced', ...base, creativity: 0.3 },
  },
];
