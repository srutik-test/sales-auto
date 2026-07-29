import { DEFAULT_PROFILE, LLM_PRESETS } from '../config/catalog';
import type { Site } from '../types';
import { uid } from '../utils/id';

/**
 * Three fictional sample sites used by the "Try with sample sites" button —
 * an instant, zero-effort way for a first-time user to see the app working.
 */
export function sampleSites(): Site[] {
  const balanced = LLM_PRESETS.find((p) => p.label === 'Balanced Analyst')?.profile ?? DEFAULT_PROFILE;
  const deep = LLM_PRESETS.find((p) => p.label === 'Deep Researcher')?.profile ?? DEFAULT_PROFILE;
  const quick = LLM_PRESETS.find((p) => p.label === 'Quick Scanner')?.profile ?? DEFAULT_PROFILE;

  return [
    {
      id: uid(),
      name: 'Acme',
      url: 'https://acme.com',
      functions: ['lead-scoring', 'follow-up', 'competitor-check', 'contact-discovery', 'news-monitoring'],
      llmProfile: { ...deep },
      createdAt: new Date().toISOString(),
    },
    {
      id: uid(),
      name: 'Globex',
      url: 'https://globex.io',
      functions: ['lead-scoring', 'follow-up', 'news-monitoring'],
      llmProfile: { ...balanced },
      createdAt: new Date().toISOString(),
    },
    {
      id: uid(),
      name: 'Initech',
      url: 'https://initech.co',
      functions: ['lead-scoring', 'follow-up'],
      llmProfile: { ...quick },
      createdAt: new Date().toISOString(),
    },
  ];
}
