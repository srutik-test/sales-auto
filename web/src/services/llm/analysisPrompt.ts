import type { SalesFunctionKey, Site, SiteContent } from '../../types';

/**
 * Prompt construction for live analyses. The system prompt is the
 * anti-hallucination contract: the model must ground EVERY claim in the
 * extracted website text, return null for anything unstated, and list those
 * unknowns in `unverified`. The UI renders nulls as "Not stated on website".
 */

export function buildSystemPrompt(): string {
  return [
    'You are a meticulous B2B sales analyst producing a prospect report as STRICT JSON.',
    '',
    'GROUND TRUTH RULES — follow them above all else:',
    '1. Base every factual claim ONLY on the WEBSITE CONTENT provided below. Never use outside knowledge about the company.',
    '2. If a fact (revenue, founder, pricing, employee count, addresses beyond what is written…) is not explicitly stated in the content, return null for it AND add the field name to "unverified". Do not guess.',
    '3. Clearly-derived judgements (scores, strategies, objection responses, email drafts, action plans) ARE your job — but factual anchors inside them must come from the content.',
    '4. Any estimated number must have " (estimate, unverified)" appended to its value string.',
    '5. Quote or reference specific on-page evidence (headlines, metrics, names) inside "finding"/"evidence" fields.',
    '6. Output ONLY the JSON object — no markdown, no commentary, no code fences.',
    '7. Keep it compact: short strings, plain ASCII where possible.',
  ].join('\n');
}

export function buildUserPrompt(
  site: Site,
  content: SiteContent,
  functions: SalesFunctionKey[],
): string {
  const wants = new Set(functions);
  const schema: string[] = [
    '{',
    '  "score": number 0-100 (overall lead score for the buyer described in CONTEXT),',
    '  "grade": "A"|"B"|"C"|"D" (A>=80, B>=65, C>=50),',
    '  "confidence": "high"|"medium"|"low" (how much on-page evidence you found),',
    '  "unverified": string[] (fields the website does not state — e.g. "Founder name", "Pricing"),',
    '  "executiveSummary": string (1 paragraph, 3-5 sentences, reference real on-page facts),',
    '  "snapshot": [{ "label": string, "value": string }] (Company, Website, Industry, Company Type, Founded, Employees, Funding, Revenue (estimate only if not stated), HQ, Key Decision Maker — null allowed, use "Not stated on website" style only inside unverified, NOT in values; omit rows you cannot fill)',
    '  "details": [{ "label": string, "value": string }] (3-6 concrete facts: Industry, Size, HQ, Focus…),',
    '  "companyProfile": string (1 paragraph),',
  ];
  if (wants.has('lead-scoring')) {
    schema.push(
      '  "scoreBreakdown": [{ "category": "Company Fit"|"Contact Access"|"Opportunity Quality"|"Competitive Position"|"Outreach Readiness", "score": 0-100, "weight": decimal summing to 1, "finding": string with on-page evidence }],',
    );
  }
  if (wants.has('contact-discovery')) {
    schema.push(
      '  "decisionMakers": [{ "name": string, "title": string, "buyingRole": string, "anchor": string (personalization hook from the site), "strategy": string }] (only people actually named on the site; empty array if none),',
      '  "contacts": [{ "name": string, "role": string }] (same named people, compact),',
    );
  }
  schema.push(
    '  "bant": [{ "dimension": "Budget"|"Authority"|"Need"|"Timeline", "score": 0-25, "evidence": string, "confidence": "High"|"Medium"|"Low" }],',
    '  "meddic": [{ "element": "Metrics"|"Economic Buyer"|"Decision Criteria"|"Decision Process"|"Identify Pain"|"Champion", "finding": string, "confidence": "High"|"Medium"|"Low" }],',
  );
  if (wants.has('news-monitoring')) {
    schema.push(
      '  "buyingSignals": string[] (2-5, only signals visible on the site),',
      '  "activities": string[] (recent posts/news actually on the site, empty if none),',
    );
  }
  schema.push('  "redFlags": string[] (1-4 honest gaps/risks noticed on the site),');
  if (wants.has('competitor-check')) {
    schema.push(
      '  "competitors": string[] (competitor names visible on the site or "Nobody named on site — research needed"; never invent specific companies as fact),',
      '  "competitiveAngles": string[] (2-3 positioning angles referencing their stated strengths/weaknesses),',
    );
  }
  if (wants.has('follow-up')) {
    schema.push(
      '  "followUp": { "dueInDays": number (-2..7), "recommendation": string },',
      '  "outreach": { "framework": string, "channels": string,',
      '    "objections": [{ "objection": string, "response": string }] (exactly 3),',
      '    "firstEmail": { "subjectA": string, "subjectB": string, "body": string (<=120 words, references a specific on-page fact), "cta": string } },',
    );
  }
  schema.push('  "actionPlan": { "immediate": string[] (3-4), "shortTerm": string[] (3-4), "longTerm": string[] (2-3) }', '}');

  const extractedFacts = [
    content.companyName ? `Detected company name: ${content.companyName}` : '',
    ...content.facts,
    ...content.contactHints,
  ].filter(Boolean);

  return [
    `CONTEXT (what the seller cares about): ${site.llmProfile.context || 'not provided'}`,
    `FOCUS (extra instructions from the user): ${site.llmProfile.prompt || 'none'}`,
    `SALES FUNCTIONS REQUESTED: ${functions.join(', ')}`,
    '',
    'Return a JSON object matching EXACTLY this shape (keys with null or [] when data is unavailable):',
    ...schema,
    '',
    extractedFacts.length > 0
      ? [
          '=== EXTRACTED FACTS (scraped from page metadata/links — deterministic; prefer these over inference) ===',
          ...extractedFacts,
          '=== END EXTRACTED FACTS ===',
          '',
        ].join('\n')
      : '',
    '=== WEBSITE CONTENT START ===',
    `Target URL: ${content.finalUrl}`,
    `Site title: ${content.title}`,
    `Meta description: ${content.description}`,
    content.text,
    '=== WEBSITE CONTENT END ===',
  ]
    .filter((part) => part !== '')
    .join('\n');
}
