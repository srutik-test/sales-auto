import { modelById, SALES_FUNCTIONS, SCAN_STEP_LABEL } from '../config/catalog';
import type {
  Insight,
  PipelineStep,
  Run,
  Site,
} from '../types';
import { prettyNameFromUrl } from '../utils/url';
import { uid } from '../utils/id';
import { createRng } from './random';

/**
 * ──────────────────────────────────────────────────────────────────────────
 *  MOCK API — everything in this file is a *simulation*.
 *
 *  No network calls are made. The insight generator produces plausible,
 *  deterministic-looking sales data from the site URL so the whole app is
 *  runnable offline. To go live later, replace `generateInsight` with a
 *  `fetch()` to your real backend and keep the same Insight shape.
 * ──────────────────────────────────────────────────────────────────────────
 */

const INDUSTRIES = [
  'SaaS & Cloud Software',
  'E-commerce & Retail',
  'Financial Services',
  'Healthcare Technology',
  'Manufacturing & Logistics',
  'Marketing & Media',
  'Real Estate & PropTech',
  'Education & EdTech',
  'Professional Services',
  'Hospitality & Travel',
];

const COMPANY_SIZES = ['1–10 employees', '11–50 employees', '51–200 employees', '201–500 employees', '501–2,000 employees'];

const HEADQUARTERS = ['Austin, TX', 'New York, NY', 'San Francisco, CA', 'London, UK', 'Berlin, Germany', 'Toronto, Canada', 'Sydney, Australia', 'Amsterdam, Netherlands'];

const COMPETITOR_POOL = [
  'Northbeam',
  'Vantico',
  'Pipelinx',
  'DealForge',
  'KiteMetrics',
  'Sellstream',
  'QuotaJet',
  'Closewise',
  'BrightFunnel',
  'Terraserve',
] as const;

const FIRST_NAMES = ['Alex', 'Jordan', 'Priya', 'Marcus', 'Sofia', 'Daniel', 'Elena', 'Tom', 'Nadia', 'Chris'] as const;
const LAST_NAMES = ['Reyes', 'Kowalski', 'Sharma', 'Nguyen', 'Miller', 'Okafor', 'Larsen', 'Dubois', 'Kim', 'Silva'] as const;
const ROLES = ['VP of Sales', 'Head of Revenue', 'RevOps Lead', 'Procurement Manager', 'Chief Technology Officer', 'Director of Growth'] as const;

const ACTIVITY_TEMPLATES = [
  'Announced a new funding round to accelerate growth',
  'Hiring across the sales and engineering teams',
  'Launched a new product line last month',
  'Expanded into a new regional market',
  'Published enterprise case studies — moving upmarket',
  'Listed on a "fastest-growing companies" ranking',
  'Opened a second office — headcount is climbing',
] as const;

/** Build the (queued) pipeline plan for a site: Website Scan + chosen functions. */
export function buildPipeline(site: Site): { steps: PipelineStep[]; durationsMs: number[] } {
  const plan: { key: string; label: string }[] = [{ key: 'scan', label: SCAN_STEP_LABEL }];
  for (const fn of SALES_FUNCTIONS) {
    if (site.functions.includes(fn.key)) plan.push({ key: fn.key, label: fn.label });
  }

  const model = modelById(site.llmProfile.model);
  const jitterRng = createRng(`durations|${site.url}|${Date.now()}`);
  const durationsMs = plan.map(
    () => Math.round(model.secondsPerStep * 1000 * jitterRng.int(85, 125) / 100) + 400,
  );

  const steps: PipelineStep[] = plan.map((p) => ({
    key: p.key,
    label: p.label,
    status: 'queued',
    progress: 0,
    startedAt: null,
    completedAt: null,
  }));
  return { steps, durationsMs };
}

/** Create a brand-new queued run for a site. */
export function createRun(site: Site): Run {
  const { steps, durationsMs } = buildPipeline(site);
  return {
    id: uid(),
    siteId: site.id,
    status: 'queued',
    overallProgress: 0,
    steps,
    stepDurationsMs: durationsMs,
    insight: null,
    queuedAt: new Date().toISOString(),
    startedAt: null,
    completedAt: null,
  };
}

/** Produce the simulated insight shown when a run completes. */
export function generateInsight(site: Site, run: Run): Insight {
  // Seeded per run → re-running a site yields fresh but plausible numbers.
  const rng = createRng(`${site.url}|${run.id}`);
  const company = prettyNameFromUrl(site.url) || hostnameFallback(site.url);
  const model = modelById(site.llmProfile.model);
  const richer = model.richness > 1.1;

  const industry = rng.pick(INDUSTRIES);
  const insight: Insight = { details: [], competitors: [], contacts: [], activities: [] };

  // ── Website Scan (always) → key details ──────────────────────────────
  insight.details = [
    { label: 'Company', value: company },
    { label: 'Industry', value: industry },
    { label: 'Company size', value: rng.pick(COMPANY_SIZES) },
    { label: 'Headquarters', value: rng.pick(HEADQUARTERS) },
  ];
  if (richer) {
    insight.details.push({ label: 'Web traffic trend', value: rng.pick(['Rising', 'Steady', 'Accelerating']) });
  }

  // ── Lead Scoring ─────────────────────────────────────────────────────
  if (site.functions.includes('lead-scoring')) {
    const bonus = richer ? 4 : 0;
    const score = Math.min(97, rng.int(38, 90) + bonus);
    const grade = score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : 'D';
    const angle =
      grade === 'A'
        ? `${company} is a strong match — engage now with a tailored pitch.`
        : grade === 'B'
          ? `${company} looks promising; a short discovery call should confirm fit.`
          : grade === 'C'
            ? `${company} is a partial fit — nurture with relevant content first.`
            : `${company} looks like a weak fit today; deprioritize unless signals change.`;
    insight.score = score;
    insight.grade = grade;
    insight.summary = `${angle} Notable signals in the ${industry.toLowerCase()} space support this view.`;
  }

  // ── Follow-up Planner ────────────────────────────────────────────────
  if (site.functions.includes('follow-up')) {
    const offsetDays = rng.int(-2, 5); // negative = overdue
    const due = new Date();
    due.setDate(due.getDate() + offsetDays);
    const dueDate = due.toISOString().slice(0, 10);
    const state = offsetDays < 0 ? 'overdue' : offsetDays === 0 ? 'due-today' : 'scheduled';
    const hooks = [
      `reference their recent momentum in ${industry.toLowerCase()}`,
      'lead with a quick-win case study',
      'propose a 15-minute discovery call',
      'share a short before/after ROI snapshot',
    ];
    insight.followUp = {
      state,
      dueDate,
      recommendation:
        state === 'overdue'
          ? `Reach out today — this lead is going cold. Best angle: ${rng.pick(hooks)}.`
          : `When you reach out, ${rng.pick(hooks)}.`,
    };
  }

  // ── Competitor Check ─────────────────────────────────────────────────
  if (site.functions.includes('competitor-check')) {
    insight.competitors = rng.sample(COMPETITOR_POOL, rng.int(2, richer ? 4 : 3));
  }

  // ── Contact Discovery ────────────────────────────────────────────────
  if (site.functions.includes('contact-discovery')) {
    const count = rng.int(2, richer ? 4 : 3);
    insight.contacts = Array.from({ length: count }, () => ({
      name: `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`,
      role: rng.pick(ROLES),
    }));
  }

  // ── Recent Activity ──────────────────────────────────────────────────
  if (site.functions.includes('news-monitoring')) {
    const count = rng.int(1, richer ? 3 : 2);
    insight.activities = rng
      .sample(ACTIVITY_TEMPLATES, count)
      .map((text) => `${text} · ${rng.int(2, 27)} days ago`);
  }

  return insight;
}

function hostnameFallback(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
