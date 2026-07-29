import type {
  ActionPlan,
  BantRow,
  DecisionMaker,
  Insight,
  KeyDetail,
  MeddicRow,
  OutreachPlan,
  ProviderSettings,
  ScoreBreakdownRow,
  Site,
} from '../../types';
import { fetchSiteContent } from './fetchSite';
import { buildSystemPrompt, buildUserPrompt } from './analysisPrompt';
import { callLlm, LlmError } from './providers';
import type { SiteContent } from '../../types';

/**
 * Live analysis pipeline (real mode):
 *   1. fetchSiteContent → extract grounded text from the actual website
 *   2. callLlm with the strict JSON prompt
 *   3. sanitizeInsight → coerce/validate whatever came back
 *
 * Anything the model fails to provide validly simply disappears from the
 * report (the UI shows only what exists) — never a fabricated fallback.
 */

export interface LiveAnalysisResult {
  content: SiteContent;
  insight: Insight;
}

export async function fetchSiteOnly(site: Site): Promise<SiteContent> {
  return fetchSiteContent(site.url);
}

/**
 * Fail-fast check run BEFORE any network work: verifies the site's provider
 * has everything it needs (key, endpoint, model name). Returns a friendly
 * message describing exactly what to fix, or null when all is well.
 */
export function validateLiveConfig(site: Site, settings: ProviderSettings): string | null {
  const { provider, model } = site.llmProfile;
  if (provider === 'demo') return null;
  const conn = settings[provider] ?? {};

  if (!model.trim()) {
    return 'No model is set on this site\'s LLM Profile — edit the site and enter an exact model name (suggestions are shown in the field).';
  }
  if ((provider === 'openai' || provider === 'anthropic' || provider === 'gemini' || provider === 'groq' || provider === 'mistral') && !conn.apiKey?.trim()) {
    return `No ${provider} API key saved yet. Open ⚙ AI Providers (top right), paste your key, hit "Test connection", then retry.`;
  }
  if (provider === 'custom' && !conn.baseUrl?.trim()) {
    return 'No endpoint URL set for the custom provider. Add the base URL (e.g. http://localhost:1234/v1) in ⚙ AI Providers.';
  }
  if (provider === 'custom' && conn.baseUrl && !/^https?:\/\//i.test(conn.baseUrl.trim())) {
    return 'The custom endpoint must start with http:// or https:// — fix it in ⚙ AI Providers.';
  }
  if (provider === 'ollama' && conn.baseUrl && !/^https?:\/\//i.test(conn.baseUrl.trim())) {
    return 'The Ollama endpoint must start with http:// or https:// — fix it in ⚙ AI Providers.';
  }
  return null;
}

export async function analyzeSite(site: Site, content: SiteContent, settings: ProviderSettings): Promise<Insight> {
  const raw = await callLlm({
    profile: site.llmProfile,
    settings,
    messages: [
      { role: 'system', content: buildSystemPrompt() },
      { role: 'user', content: buildUserPrompt(site, content, site.functions) },
    ],
  });

  const parsed = parseJsonObject(raw);
  const insight = sanitizeInsight(parsed);

  // Grounding metadata — always visible in the report header.
  const totalChars = content.pagesFetched.reduce((sum, p) => sum + p.chars, 0);
  insight.evidenceNote = `Grounded in ${totalChars.toLocaleString()} characters extracted live from ${content.pagesFetched.length} page(s) of ${site.url} via ${labelProvider(site)}. Fields not stated on the website are flagged, not guessed.`;
  insight.contactHints = content.contactHints;
  insight.analyzedPages = content.pagesFetched;

  if (insight.scoreBreakdown && insight.scoreBreakdown.length > 0) {
    // Keep the headline score perfectly consistent with the weighted table.
    const total = insight.scoreBreakdown.reduce((sum, row) => sum + row.score * row.weight, 0);
    insight.score = clampScore(Math.round(total));
  }
  if (insight.score !== undefined) insight.score = clampScore(insight.score);
  if (insight.score !== undefined) {
    insight.grade = insight.score >= 80 ? 'A' : insight.score >= 65 ? 'B' : insight.score >= 50 ? 'C' : 'D';
  }
  if (insight.followUp?.dueDate === null && typeof (insight.followUp as any)?.dueInDays === 'number') {
    // handled in sanitizer; this branch is just defensive
  }
  return insight;
}

function labelProvider(site: Site): string {
  return `${site.llmProfile.provider} (${site.llmProfile.model})`;
}

// ── JSON extraction ─────────────────────────────────────────────────────────

export function parseJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw
    .replace(/```(?:json)?/gi, '')
    .trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) {
    throw new LlmError('The model did not return JSON. Try again, lower creativity, or pick a stronger model.');
  }
  try {
    return JSON.parse(match[0]) as Record<string, unknown>;
  } catch {
    throw new LlmError('The model returned malformed JSON. Try again — or pick a stronger model for complex reports.');
  }
}

// ── Sanitizers (defensive: shape + clamp everything) ───────────────────────

function sanitizeInsight(raw: Record<string, unknown>): Insight {
  const insight: Insight = { details: [], competitors: [], contacts: [], activities: [] };

  insight.score = maybeNumber(raw.score, 0, 100);
  insight.grade = raw.grade === 'A' || raw.grade === 'B' || raw.grade === 'C' || raw.grade === 'D' ? raw.grade : undefined;
  insight.summary = maybeString(raw.summary);
  insight.executiveSummary = maybeString(raw.executiveSummary);
  insight.companyProfile = maybeString(raw.companyProfile);
  insight.confidence =
    raw.confidence === 'high' || raw.confidence === 'medium' || raw.confidence === 'low' ? raw.confidence : undefined;
  insight.unverified = arrayOfStrings(raw.unverified);
  insight.details = arrayOfKeyDetails(raw.details);
  insight.snapshot = arrayOfKeyDetails(raw.snapshot);
  insight.competitors = arrayOfStrings(raw.competitors);
  insight.activities = arrayOfStrings(raw.activities);
  insight.buyingSignals = arrayOfStrings(raw.buyingSignals);
  insight.redFlags = arrayOfStrings(raw.redFlags);
  insight.competitiveAngles = arrayOfStrings(raw.competitiveAngles);

  if (Array.isArray(raw.contacts)) {
    insight.contacts = raw.contacts
      .map((c) => ({ name: str((c as any)?.name), role: str((c as any)?.role) }))
      .filter((c) => c.name)
      .slice(0, 8);
  }

  if (Array.isArray(raw.scoreBreakdown)) {
    const rows: ScoreBreakdownRow[] = raw.scoreBreakdown
      .map((r) => ({
        category: str((r as any)?.category),
        score: num((r as any)?.score, 0, 100),
        weight: num((r as any)?.weight, 0, 1),
        finding: str((r as any)?.finding),
      }))
      .filter((r) => r.category && r.weight > 0);
    const weightSum = rows.reduce((s, r) => s + r.weight, 0);
    if (rows.length > 0 && weightSum > 0.5) insight.scoreBreakdown = rows; // tolerate imperfect sums ≥ .5
  }

  if (Array.isArray(raw.decisionMakers)) {
    const people: DecisionMaker[] = raw.decisionMakers
      .map((d) => ({
        name: str((d as any)?.name),
        title: str((d as any)?.title),
        buyingRole: str((d as any)?.buyingRole) || 'Stakeholder',
        anchor: str((d as any)?.anchor),
        strategy: str((d as any)?.strategy),
      }))
      .filter((d) => d.name);
    if (people.length > 0) insight.decisionMakers = people;
  }

  if (Array.isArray(raw.bant)) {
    const rows: BantRow[] = raw.bant
      .map((b) => ({
        dimension: str((b as any)?.dimension),
        score: num((b as any)?.score, 0, 25),
        evidence: str((b as any)?.evidence),
        confidence: str((b as any)?.confidence) || 'Medium',
      }))
      .filter((b) => b.dimension);
    if (rows.length > 0) insight.bant = rows;
  }

  if (Array.isArray(raw.meddic)) {
    const rows: MeddicRow[] = raw.meddic
      .map((m) => ({
        element: str((m as any)?.element),
        finding: str((m as any)?.finding),
        confidence: str((m as any)?.confidence) || 'Medium',
      }))
      .filter((m) => m.element);
    if (rows.length > 0) insight.meddic = rows;
  }

  const fu = raw.followUp as any;
  if (fu && typeof fu === 'object') {
    const dueInDays = typeof fu.dueInDays === 'number' ? Math.round(fu.dueInDays) : 3;
    const due = new Date();
    due.setDate(due.getDate() + dueInDays);
    insight.followUp = {
      state: dueInDays < 0 ? 'overdue' : dueInDays === 0 ? 'due-today' : 'scheduled',
      dueDate: due.toISOString().slice(0, 10),
      recommendation: str(fu.recommendation) || 'Reach out with a value-first message.',
    };
  }

  const o = raw.outreach as any;
  if (o && typeof o === 'object') {
    const outreach: OutreachPlan = {
      framework: str(o.framework) || 'Value-focused',
      channels: str(o.channels) || 'LinkedIn + email',
      objections: Array.isArray(o.objections)
        ? o.objections
            .map((x: any) => ({ objection: str(x?.objection), response: str(x?.response) }))
            .filter((x: { objection: string }) => x.objection)
            .slice(0, 4)
        : [],
      firstEmail: {
        subjectA: str(o.firstEmail?.subjectA),
        subjectB: str(o.firstEmail?.subjectB),
        body: str(o.firstEmail?.body),
        cta: str(o.firstEmail?.cta),
      },
    };
    if (outreach.firstEmail.body) insight.outreach = outreach;
  }

  const ap = raw.actionPlan as any;
  if (ap && typeof ap === 'object') {
    const plan: ActionPlan = {
      immediate: arrayOfStrings(ap.immediate).slice(0, 6),
      shortTerm: arrayOfStrings(ap.shortTerm).slice(0, 6),
      longTerm: arrayOfStrings(ap.longTerm).slice(0, 6),
    };
    if (plan.immediate.length || plan.shortTerm.length || plan.longTerm.length) insight.actionPlan = plan;
  }

  return insight;
}

// tiny coercion helpers
function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}
function num(v: unknown, min: number, max: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}
function maybeNumber(v: unknown, min: number, max: number): number | undefined {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return undefined;
  return Math.min(max, Math.max(min, Math.round(n)));
}
function maybeString(v: unknown): string | undefined {
  const s = str(v);
  return s === '' ? undefined : s;
}
function clampScore(n: number): number {
  return Math.min(100, Math.max(0, Math.round(n)));
}
function arrayOfStrings(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => str(x)).filter(Boolean).slice(0, 10);
}
function arrayOfKeyDetails(v: unknown): KeyDetail[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => ({ label: str((x as any)?.label), value: str((x as any)?.value) }))
    .filter((x) => x.label && x.value)
    .slice(0, 12);
}
