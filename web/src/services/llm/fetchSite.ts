import type { SiteContent } from '../../types';

/**
 * Website content extraction — the factual grounding for live analyses.
 *
 * Browsers block direct cross-site fetching (CORS), so we try, in order:
 *   1. a direct fetch (works for the rare site with open CORS),
 *   2. public CORS proxies (allorigins, corsproxy.io).
 *
 * NOTE: route (2) sends the page HTML through a third party. Fine for public
 * marketing pages; see README "Privacy" — or use Ollama/local models plus the
 * roadmap note for a self-hosted proxy.
 */

const MAX_CHARS_TOTAL = 16_000;
const MAX_CHARS_PER_PAGE = 9_000;
const SUBPAGE_PATTERNS = /about|team|leadership|company|contact|services|who-we-are|why-us/i;
const MAX_SUBPAGES = 3;

export class FetchSiteError extends Error {}

export async function fetchSiteContent(url: string): Promise<SiteContent> {
  const homepage = await fetchTextWithFallback(url);
  const extracted = extractFromHtml(homepage, url);

  // Follow obvious subpage links (About / Team / Contact…) for richer facts.
  const subpages: { url: string; chars: number }[] = [{ url, chars: extracted.text.length }];
  const chunks: string[] = [pageBlock(url, extracted)];

  let budget = MAX_CHARS_TOTAL - extracted.text.length;
  for (const link of extracted.candidateSubpages.slice(0, MAX_SUBPAGES)) {
    if (budget <= 500) break;
    try {
      const html = await fetchTextWithFallback(link);
      const sub = extractFromHtml(html, link);
      const trimmed = sub.text.slice(0, Math.min(MAX_CHARS_PER_PAGE, budget));
      chunks.push(pageBlock(link, { title: sub.title, headings: sub.headings, text: trimmed }));
      subpages.push({ url: link, chars: trimmed.length });
      budget -= trimmed.length;
    } catch {
      // A subpage failing is fine — the homepage alone is still useful.
    }
  }

  return {
    finalUrl: url,
    title: extracted.title,
    description: extracted.description,
    text: chunks.join('\n\n'),
    pagesFetched: subpages,
  };
}

interface Extracted {
  title: string;
  description: string;
  headings: string[];
  text: string;
  candidateSubpages: string[];
}

function extractFromHtml(html: string, pageUrl: string): Extracted {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  // Strip noise so the model sees only meaningful text.
  doc.querySelectorAll('script, style, noscript, svg, footer, nav, form, iframe').forEach((el) => el.remove());

  const title = doc.querySelector('title')?.textContent?.trim() ?? '';
  const description =
    doc.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() ??
    doc.querySelector('meta[property="og:description"]')?.getAttribute('content')?.trim() ??
    '';
  const headings = Array.from(doc.querySelectorAll('h1, h2'))
    .map((h) => h.textContent?.trim() ?? '')
    .filter((h) => h.length > 2)
    .slice(0, 25);

  const base = new URL(pageUrl);
  const candidateSubpages: string[] = [];
  for (const a of Array.from(doc.querySelectorAll('a[href]'))) {
    try {
      const href = new URL(a.getAttribute('href') ?? '', base);
      if (href.origin !== base.origin) continue;
      const hay = `${a.textContent ?? ''} ${href.pathname}`;
      if (!SUBPAGE_PATTERNS.test(hay)) continue;
      const clean = `${href.origin}${href.pathname}`;
      if (clean !== pageUrl && !candidateSubpages.includes(clean)) candidateSubpages.push(clean);
    } catch {
      /* ignore bad links */
    }
  }

  const raw = (doc.body?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const text = raw.slice(0, MAX_CHARS_PER_PAGE);

  return { title, description, headings, text, candidateSubpages };
}

function pageBlock(url: string, page: { title: string; headings: string[]; text: string }): string {
  return [
    `--- PAGE: ${url} ---`,
    page.title ? `Title: ${page.title}` : '',
    page.headings.length ? `Headings: ${page.headings.join(' | ')}` : '',
    `Content: ${page.text}`,
  ]
    .filter(Boolean)
    .join('\n');
}

// ── Fetch with CORS fallbacks ───────────────────────────────────────────────

const RAW_PROXIES = [
  (u: string) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
  (u: string) => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
];

async function fetchTextWithFallback(url: string): Promise<string> {
  // 1) direct — succeeds only for CORS-open sites
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (res.ok) {
      const html = await res.text();
      if (looksLikeHtml(html)) return html;
    }
  } catch {
    /* expected for most sites; fall through */
  }

  // 2) public proxies
  const errors: string[] = [];
  for (const wrap of RAW_PROXIES) {
    try {
      const res = await fetch(wrap(url), { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) {
        errors.push(`proxy returned HTTP ${res.status}`);
        continue;
      }
      const html = await res.text();
      if (!looksLikeHtml(html)) {
        errors.push('proxy returned no HTML');
        continue;
      }
      return html;
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  throw new FetchSiteError(
    `Couldn't read this website — the site and the public CORS proxies all refused (${errors[0] ?? 'blocked'}). ` +
      'Check the address, confirm the site is publicly reachable, or try again in a moment. (Details: most websites block direct browser reads, so we fetch through a relay.)',
  );
}

function looksLikeHtml(text: string): boolean {
  const probe = text.slice(0, 2000).toLowerCase();
  return probe.includes('<html') || probe.includes('<!doctype') || probe.includes('<body') || probe.includes('<title');
}
