import type { Insight, Run, Site } from '../types';
import { relativeDay } from '../utils/format';

/**
 * Serialize an Insight into a Markdown report mirroring the classic
 * prospect-analysis format (used by "Copy as Markdown" in the detail view).
 */
export function buildReportMarkdown(site: Site, run: Run, insight: Insight): string {
  const L: string[] = [];
  const date = (run.completedAt ?? run.queuedAt).slice(0, 10);
  const scoreText = insight.score !== undefined ? `${insight.score}/100 (Grade: ${insight.grade})` : 'n/a';

  L.push(`# Prospect Analysis: ${site.name}`, '');
  L.push(`**URL:** ${site.url}  `);
  L.push(`**Date:** ${date}  `);
  L.push(`**Prospect Score:** ${scoreText}  `);
  if (insight.confidence) L.push(`**Confidence:** ${cap(insight.confidence)}  `);
  L.push(`**Mode:** ${run.mode === 'demo' ? 'Simulated demo data (offline)' : 'Live, website-grounded analysis'}  `);
  if (insight.evidenceNote) L.push('', `> ${insight.evidenceNote}`);

  if (insight.unverified && insight.unverified.length > 0) {
    L.push('', `> ⚠ **Not stated on the website (unverified — confirm before outreach):** ${insight.unverified.join(', ')}`);
  }

  if (insight.executiveSummary) L.push('', '---', '', '## Executive Summary', '', insight.executiveSummary);

  if (insight.snapshot && insight.snapshot.length > 0) {
    L.push('', '---', '', '## Prospect Snapshot', '', '| Dimension | Value |', '|-----------|-------|');
    for (const row of insight.snapshot) L.push(`| **${row.label}** | ${row.value} |`);
  }

  if (insight.scoreBreakdown && insight.scoreBreakdown.length > 0) {
    L.push('', '---', '', '## Score Breakdown', '', '| Category | Score | Weight | Weighted | Key Finding |', '|----------|-------|--------|----------|-------------|');
    let total = 0;
    for (const row of insight.scoreBreakdown) {
      const weighted = (row.score * row.weight).toFixed(1);
      total += row.score * row.weight;
      L.push(`| ${row.category} | ${row.score}/100 | ${Math.round(row.weight * 100)}% | ${weighted} | ${row.finding} |`);
    }
    L.push(`| **TOTAL** | | **100%** | **${Math.round(total)}/100** | |`);
  }

  if (insight.companyProfile) L.push('', '---', '', '## Company Profile', '', insight.companyProfile);

  if (insight.contactHints && insight.contactHints.length > 0) {
    L.push('', '### Contact Hints (found on the website — deterministic)');
    for (const h of insight.contactHints) L.push(`- ${h}`);
  }

  if (insight.decisionMakers && insight.decisionMakers.length > 0) {
    L.push('', '---', '', '## Decision Maker Map', '', '| Name | Title | Buying Role | Personalization Anchor | Approach Strategy |', '|------|-------|-------------|------------------------|-------------------|');
    for (const d of insight.decisionMakers) L.push(`| ${d.name} | ${d.title} | ${d.buyingRole} | ${d.anchor} | ${d.strategy} |`);
  }

  if (insight.bant && insight.bant.length > 0) {
    L.push('', '---', '', '## Opportunity Assessment — BANT', '', '| Dimension | Score | Evidence | Confidence |', '|-----------|-------|----------|------------|');
    let total = 0;
    for (const b of insight.bant) {
      total += b.score;
      L.push(`| ${b.dimension} | ${b.score}/25 | ${b.evidence} | ${b.confidence} |`);
    }
    L.push(`| **Total** | **${total}/100** | | |`);
  }

  if (insight.meddic && insight.meddic.length > 0) {
    L.push('', '### MEDDIC', '', '| Element | Finding | Confidence |', '|---------|---------|------------|');
    for (const m of insight.meddic) L.push(`| ${m.element} | ${m.finding} | ${m.confidence} |`);
  }

  if (insight.buyingSignals && insight.buyingSignals.length > 0) {
    L.push('', '### Buying Signals');
    for (const s of insight.buyingSignals) L.push(`- ${s}`);
  }

  if (insight.redFlags && insight.redFlags.length > 0) {
    L.push('', '### Red Flags');
    for (const s of insight.redFlags) L.push(`- ${s}`);
  }

  const angles = insight.competitiveAngles ?? [];
  if (insight.competitors.length > 0 || angles.length > 0) {
    L.push('', '---', '', '## Competitive Landscape');
    if (insight.competitors.length > 0) L.push('', '**Competitors spotted:** ' + insight.competitors.join(', '));
    if (angles.length > 0) {
      L.push('', '**Positioning angles:**');
      for (const a of angles) L.push(`- ${a}`);
    }
  }

  if (insight.activities.length > 0) {
    L.push('', '### Recent Activity');
    for (const a of insight.activities) L.push(`- ${a}`);
  }

  if (insight.outreach) {
    const o = insight.outreach;
    L.push('', '---', '', '## Recommended Outreach Strategy', '', `**Framework:** ${o.framework}  `, `**Channels:** ${o.channels}`);
    if (o.objections.length > 0) {
      L.push('', '### Objection Preparation');
      for (const ob of o.objections) L.push('', `1. **${ob.objection}**`, `   → ${ob.response}`);
    }
    if (o.firstEmail.body) {
      L.push('', '---', '', '## Ready-to-Send First Email', '', `**Subject A:** ${o.firstEmail.subjectA}  `, `**Subject B:** ${o.firstEmail.subjectB}`, '', '```', o.firstEmail.body, '```', '', `**CTA:** ${o.firstEmail.cta}`);
    }
  }

  if (insight.followUp) {
    L.push('', '## Follow-up', '', `**Due:** ${insight.followUp.dueDate ? relativeDay(insight.followUp.dueDate) : 'not scheduled'} (${insight.followUp.state})  `, `**Recommendation:** ${insight.followUp.recommendation}`);
  }

  if (insight.actionPlan) {
    const p = insight.actionPlan;
    L.push('', '---', '', '## Prioritized Action Plan', '', '### Immediate (next 24–48 hours)');
    p.immediate.forEach((a) => L.push(`- ${a}`));
    L.push('', '### Short-term (1–2 weeks)');
    p.shortTerm.forEach((a) => L.push(`- ${a}`));
    L.push('', '### Long-term (1–3 months)');
    p.longTerm.forEach((a) => L.push(`- ${a}`));
  }

  if (insight.analyzedPages && insight.analyzedPages.length > 0) {
    L.push('', '### Pages analyzed');
    for (const p of insight.analyzedPages) L.push(`- ${p.url} (${p.chars.toLocaleString()} chars)`);
  }

  L.push('', '---', '', `*Generated by Sales Insights Hub — ${run.mode === 'demo' ? 'demo simulation' : `${site.llmProfile.provider} · ${site.llmProfile.model}`}*`);
  return L.join('\n');
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
