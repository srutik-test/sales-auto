import { DEFAULT_PROFILE } from '../config/catalog';
import type { Site } from '../types';
import { uid } from '../utils/id';

/**
 * Three fictional sample sites used by the "Try with sample sites" button —
 * an instant, zero-effort way for a first-time user to see the app working
 * (all in free offline Demo mode).
 */
export function sampleSites(): Site[] {
  const deep = { ...DEFAULT_PROFILE, name: 'Demo · Deep Researcher', demoTier: 'thorough' as const, prompt: 'Dig deep: buying committee, competitive pressures, timing signals, and likely objections.', creativity: 0.6 };
  const balanced = { ...DEFAULT_PROFILE, name: 'Demo · Balanced Analyst' };
  const quick = { ...DEFAULT_PROFILE, name: 'Demo · Quick Scanner', demoTier: 'fast' as const, prompt: 'Give me the headline facts only — score, one-line summary, next action.', creativity: 0.2 };

  return [
    {
      id: uid(),
      name: 'Acme',
      url: 'https://acme.com',
      functions: ['lead-scoring', 'follow-up', 'competitor-check', 'contact-discovery', 'news-monitoring'],
      llmProfile: deep,
      createdAt: new Date().toISOString(),
    },
    {
      id: uid(),
      name: 'Globex',
      url: 'https://globex.io',
      functions: ['lead-scoring', 'follow-up', 'news-monitoring'],
      llmProfile: balanced,
      createdAt: new Date().toISOString(),
    },
    {
      id: uid(),
      name: 'Initech',
      url: 'https://initech.co',
      functions: ['lead-scoring', 'follow-up'],
      llmProfile: quick,
      createdAt: new Date().toISOString(),
    },
  ];
}
