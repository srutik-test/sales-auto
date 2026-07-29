import { tierById, SALES_FUNCTIONS, SCAN_STEP_LABEL } from '../config/catalog';
import type { Insight, PipelineStep, Run, Site } from '../types';
import { hostnameFrom, prettyNameFromUrl } from '../utils/url';
import { uid } from '../utils/id';
import { createRng } from './random';

/**
 * ──────────────────────────────────────────────────────────────────────────
 *  DEMO MODE — everything in this file is *simulated sample data*, clearly
 *  labelled as such wherever it appears. No network calls, no cost.
 *
 *  Live mode (a real provider in the site's LLM Profile) uses
 *  services/llm/realAnalysis.ts instead — same Insight shape.
 * ──────────────────────────────────────────────────────────────────────────
 */

const INDUSTRIES = [
  'SaaS & Cloud Software', 'E-commerce & Retail', 'Financial Services', 'Healthcare Technology',
  'Manufacturing & Logistics', 'Marketing & Media', 'Real Estate & PropTech', 'Education & EdTech',
];
const COMPANY_TYPES = ['SaaS/Software', 'Professional Services', 'Agency', 'Product Company'];
const SIZES = ['11–50 employees', '51–200 employees', '201–500 employees'];
const FUNDINGS = ['Not publicly disclosed (appears bootstrapped)', 'Seed stage (undisclosed)', 'Self-funded / profitable'];
const TOPICS = ['AI-driven automation', 'Customer retention analytics', 'Modern data pipelines', 'Team productivity', 'Compliance-ready security'];
const COMPETITOR_POOL = ['Northbeam', 'Vantico', 'Pipelinx', 'DealForge', 'KiteMetrics', 'Sellstream', 'QuotaJet', 'Closewise'] as const;
const FIRST_NAMES = ['Alex', 'Jordan', 'Priya', 'Marcus', 'Sofia', 'Daniel', 'Elena', 'Nadia'] as const;
const LAST_NAMES = ['Reyes', 'Kowalski', 'Sharma', 'Nguyen', 'Miller', 'Okafor', 'Larsen', 'Kim'] as const;
const TITLES = ['Founder & CEO', 'VP of Technology', 'Head of Revenue', 'Director of Operations', 'Head of Growth'] as const;
const BUYING_ROLES = ['Economic Buyer', 'Technical Buyer', 'Champion', 'Operational Buyer'] as const;
const ACTIVITY_TEMPLATES = [
  'Announced a new product launch', 'Hiring across sales and engineering', 'Published an industry insights report',
  'Expanded into a new regional market', 'Showcased customer success metrics on-site',
] as const;
const RED_FLAG_POOL = [
  'No visible pricing on the website', 'Limited named leadership visible on-site', 'Few third-party reviews referenced',
  'Blog/news section appears stale', 'No clear enterprise contact path',
] as const;

const SCORE_CATEGORIES: { category: string; weight: number }[] = [
  { category: 'Company Fit', weight: 0.25 },
  { category: 'Contact Access', weight: 0.2 },
  { category: 'Opportunity Quality', weight: 0.2 },
  { category: 'Competitive Position', weight: 0.15 },
  { category: 'Outreach Readiness', weight: 0.2 },
];

// ── Pipeline plan ───────────────────────────────────────────────────────────

export function buildPipeline(site: Site): { steps: PipelineStep[]; durationsMs: number[] } {
  const plan = [{ key: 'scan', label: SCAN_STEP_LABEL }];
  for (const fn of SALES_FUNCTIONS) {
    if (site.functions.includes(fn.key)) plan.push({ key: fn.key, label: fn.label });
  }
  const tier = tierById(site.llmProfile.demoTier);
  const jitter = createRng(`durations|${site.url}|${Date.now()}`);
  const durationsMs = plan.map(
    () => Math.round(tier.secondsPerStep * 1000 * (jitter.int(85, 125) / 100)) + 400,
  );
  const steps: PipelineStep[] = plan.map((p) => ({
    key: p.key, label: p.label, status: 'queued', progress: 0, startedAt: null, completedAt: null,
  }));
  return { steps, durationsMs };
}

export function createRun(site: Site): Run {
  const { steps, durationsMs } = buildPipeline(site);
  return {
    id: uid(),
    siteId: site.id,
    status: 'queued',
    mode: site.llmProfile.provider === 'demo' ? 'demo' : 'live',
    overallProgress: 0,
    steps,
    stepDurationsMs: durationsMs,
    insight: null,
    error: null,
    queuedAt: new Date().toISOString(),
    startedAt: null,
    completedAt: null,
  };
}

// ── Simulated insight generator (DEMO data only!) ───────────────────────────

export function generateInsight(site: Site, run: Run): Insight {
  const rng = createRng(`${site.url}|${run.id}`);
  const company = prettyNameFromUrl(site.url) || hostnameFallback(site.url);
  const host = hostnameFrom(site.url);
  const richer = tierById(site.llmProfile.demoTier).richness > 1.1;

  const industry = rng.pick(INDUSTRIES);
  const topic = rng.pick(TOPICS);
  const year = new Date().getFullYear();
  const people = Array.from({ length: richer ? 4 : 3 }, (_, i) => ({
    name: `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`,
    title: TITLES[i % TITLES.length],
    role: BUYING_ROLES[i % BUYING_ROLES.length],
  }));
  const metrics = rng.sample(
    ['44% attrition reduction', '$500K+ annual savings', '68% faster decisions', '99.9% uptime', '35% cost cut', '90%+ client retention'],
    rng.int(2, richer ? 4 : 3),
  );

  const insight: Insight = { details: [], competitors: [], contacts: [], activities: [] };

  // Website Scan → key details
  const detailsPairs: [string, string][] = [
    ['Industry', industry],
    ['Company size', rng.pick(SIZES)],
    ['Focus', topic],
  ];
  if (richer) detailsPairs.push(['Web presence', rng.pick(['Rising traffic trend', 'Active content marketing', 'Strong service pages'])]);
  insight.details = detailsPairs.map(([label, value]) => ({ label, value }));

  // Lead Scoring → weighted breakdown + headline score
  if (site.functions.includes('lead-scoring')) {
    const bonus = richer ? 4 : 0;
    insight.scoreBreakdown = SCORE_CATEGORIES.map(({ category, weight }) => ({
      category,
      weight,
      score: Math.min(97, rng.int(45, 88) + bonus),
      finding: `Sample finding for ${category.toLowerCase()} at ${company}.`,
    }));
    const total = insight.scoreBreakdown.reduce((s, r) => s + r.score * r.weight, 0);
    insight.score = Math.round(total);
    insight.grade = insight.score >= 80 ? 'A' : insight.score >= 65 ? 'B' : insight.score >= 50 ? 'C' : 'D';
    insight.summary =
      insight.grade === 'A'
        ? `${company} is a strong match — engage now with a tailored pitch.`
        : insight.grade === 'B'
          ? `${company} looks promising; a short discovery call should confirm fit.`
          : insight.grade === 'C'
            ? `${company} is a partial fit — nurture with relevant content first.`
            : `${company} looks like a weak fit today; deprioritize unless signals change.`;
    insight.executiveSummary =
      `${company} presents a ${insight.grade}-grade opportunity in the ${industry.toLowerCase()} space. ` +
      `Site messaging leans into ${topic.toLowerCase()} with proof points like ${metrics[0].toLowerCase()} and ${metrics[1].toLowerCase()}. ` +
      `Recommended approach: open with ${people[0].name} (${people[0].title}) using a value-first angle referencing their recent ${topic.toLowerCase()} content, then qualify budget and timeline in a 15-minute discovery call.`;
  }

  // Follow-up Planner
  if (site.functions.includes('follow-up')) {
    const offset = rng.int(-2, 5);
    const due = new Date();
    due.setDate(due.getDate() + offset);
    insight.followUp = {
      state: offset < 0 ? 'overdue' : offset === 0 ? 'due-today' : 'scheduled',
      dueDate: due.toISOString().slice(0, 10),
      recommendation:
        offset < 0
          ? `Reach out today — this lead is going cold. Best angle: reference their recent ${topic.toLowerCase()} work.`
          : `When you reach out, lead with a quick-win idea around ${topic.toLowerCase()}.`,
    };
    insight.outreach = {
      framework: 'Value-Focused Framework',
      channels: 'Primary: LinkedIn · Secondary: email · 3-touch sequence over 2 weeks',
      objections: [
        {
          objection: '“We already handle this in-house.”',
          response: 'Makes sense — most teams we work with did too. We complement in-house work by removing the repetitive lift, so your experts stay on the high-value part.',
        },
        {
          objection: '“Now isn’t a good time.”',
          response: `Totally fair. Most clients found that starting small before their next ${topic.toLowerCase()} push saved them real ramp-up time later.`,
        },
        {
          objection: '“How is this different from tools we’ve tried?”',
          response: 'Great question — happy to show a 10-minute side-by-side on the exact workflow, and you can judge with your own numbers.',
        },
      ],
      firstEmail: {
        subjectA: `Question about ${company}'s ${topic.toLowerCase()} work`,
        subjectB: `Quick idea for ${company}`,
        body:
          `Hi ${people[0].name.split(' ')[0]},\n\n` +
          `I came across ${company} while researching ${industry.toLowerCase()} teams, and your focus on ${topic.toLowerCase()} stood out — especially the results you highlight (${metrics[0].toLowerCase()}).\n\n` +
          `We help teams like yours get similar outcomes faster, and I have two specific ideas that map to what you publish on ${host}.\n\n` +
          `Open to a 15-minute call next week to compare notes?`,
        cta: '15-minute discovery call',
      },
    };
  }

  // Competitor Check
  if (site.functions.includes('competitor-check')) {
    insight.competitors = rng.sample(COMPETITOR_POOL, rng.int(2, richer ? 4 : 3));
    insight.competitiveAngles = [
      `Specialized ${topic.toLowerCase()} focus vs. broad generalist vendors`,
      'Outcome-based engagement vs. time-and-materials delivery',
      'Faster onboarding and a single accountable team',
    ].slice(0, richer ? 3 : 2);
  }

  // Contact Discovery
  if (site.functions.includes('contact-discovery')) {
    insight.contacts = people.map((p) => ({ name: p.name, role: p.title }));
    insight.decisionMakers = people.map((p) => ({
      name: p.name,
      title: p.title,
      buyingRole: p.role,
      anchor: `Engaged with the company's recent ${topic.toLowerCase()} content (sample)`,
      strategy:
        p.role === 'Economic Buyer'
          ? 'Lead with ROI and strategic differentiation.'
          : p.role === 'Technical Buyer'
            ? 'Go deep on integration and scalability.'
            : p.role === 'Champion'
              ? 'Arm them with internal-selling material and quick wins.'
              : 'Focus on delivery predictability and process fit.',
    }));
  }

  // Recent Activity
  if (site.functions.includes('news-monitoring')) {
    insight.activities = rng
      .sample(ACTIVITY_TEMPLATES, rng.int(1, richer ? 3 : 2))
      .map((a) => `${a} · ${rng.int(2, 27)} days ago`);
    insight.buyingSignals = rng.sample(
      [
        `Active investment in ${topic.toLowerCase()}`, 'Visible growth messaging on key pages',
        'Recent content cadence suggests budgeted initiatives', 'Multiple open roles advertised',
        'Case studies emphasize measurable ROI',
      ],
      rng.int(2, 4),
    );
  }

  // Qualification frameworks
  const budget = rng.int(13, 22), authority = rng.int(13, 22), need = rng.int(13, 22), timeline = rng.int(10, 20);
  insight.bant = [
    { dimension: 'Budget', score: budget, evidence: `Company size and ${industry.toLowerCase()} norms suggest capacity (sample).`, confidence: 'Medium' },
    { dimension: 'Authority', score: authority, evidence: `${people[0].title} identified as decision route (sample).`, confidence: 'Medium' },
    { dimension: 'Need', score: need, evidence: `Messaging centers on ${topic.toLowerCase()} outcomes (sample).`, confidence: 'High' },
    { dimension: 'Timeline', score: timeline, evidence: 'Recent activity suggests active initiatives (sample).', confidence: 'Low' },
  ];
  insight.meddic = [
    { element: 'Metrics', finding: `On-page proof points mention ${metrics.join('; ').toLowerCase()} (sample).`, confidence: 'Medium' },
    { element: 'Economic Buyer', finding: `${people[0].name}, ${people[0].title} (sample).`, confidence: 'Medium' },
    { element: 'Decision Criteria', finding: `ROI proof and fit with ${topic.toLowerCase()} roadmap (sample).`, confidence: 'Medium' },
    { element: 'Decision Process', finding: 'Referral-led buying with short evaluation cycles (sample).', confidence: 'Low' },
    { element: 'Identify Pain', finding: `Differentiation pressure in ${industry.toLowerCase()} (sample).`, confidence: 'Medium' },
    { element: 'Champion', finding: `${people[Math.min(1, people.length - 1)].name} looks like a natural champion (sample).`, confidence: 'Low' },
  ];

  insight.snapshot = [
    { label: 'Company', value: company },
    { label: 'Website', value: site.url },
    { label: 'Industry', value: industry },
    { label: 'Company Type', value: rng.pick(COMPANY_TYPES) },
    { label: 'Employees', value: rng.pick(SIZES) },
    { label: 'Funding', value: rng.pick(FUNDINGS) },
    { label: 'Key Decision Maker', value: `${people[0].name}, ${people[0].title}` },
    { label: 'Prospect Score', value: insight.score !== undefined ? `${insight.score}/100 (${insight.grade})` : 'n/a' },
    { label: 'Analyzed', value: `${year} (demo run)` },
  ];

  insight.companyProfile =
    `${company} positions itself in the ${industry.toLowerCase()} market with a strong ${topic.toLowerCase()} narrative, ` +
    `backed by proof points such as ${metrics.join(', ').toLowerCase()} (all sample data). ` +
    `Their site emphasizes measurable outcomes and an experienced team, which suggests a buyer that responds to concrete value stories over feature lists.`;

  insight.redFlags = rng.sample(RED_FLAG_POOL, rng.int(2, 3)).map((f) => `${f} (sample)`);

  insight.actionPlan = {
    immediate: [
      `Connect with ${people[0].name} referencing the ${topic.toLowerCase()} content`,
      `Pull 2–3 proof points from ${host} for a tailored one-pager`,
      'Draft the first touch with the value-focused framework',
    ],
    shortTerm: [
      'Run the 3-touch outreach sequence (LinkedIn → email → engagement)',
      'Comment thoughtfully on their latest post to build familiarity',
      'Prepare a mini case study with comparable results',
    ],
    longTerm: [
      'Explore a partner/integration angle if conversations warm up',
      'Set a quarterly value check-in cadence',
    ],
  };

  insight.confidence = richer ? 'medium' : 'low';
  insight.unverified = ['Exact revenue', 'Direct email addresses', 'Pricing', 'Funding status'];
  insight.evidenceNote =
    `SIMULATED DEMO DATA — generated offline for ${host}, not read from the real website. ` +
    `Switch this site's LLM Profile to a live provider (OpenAI, Claude, Gemini, Groq, Mistral or Ollama) for authentic, website-grounded results.`;

  return insight;
}

function hostnameFallback(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
