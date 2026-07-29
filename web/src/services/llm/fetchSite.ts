import type { SiteContent } from '../../types';

/**
 * Website content extraction — the factual grounding for live analyses.
 *
 * This is the app's "sight": it does much more than read the homepage.
 * The crawl plan follows this repository's `sales-research` skill — its key
 * pages table (Home, About, Team, Pricing, Blog, Careers, Customers, Press,
 * Legal) is mirrored in RANK_RULES below.
 *   • Crawls up to MAX_SUBPAGES extra pages, PRIORITIZED for sales value:
 *     About/Team/Leadership/Contact → Services/Products/Pricing →
 *     Customers/Case-studies/Industries → Careers → Blog/News → Legal/FAQ.
 *   • If the navigation exposes too few valuable links (JS-heavy menus),
 *     it falls back to /sitemap.xml and picks the same ranked pages from it.
 *   • Parses Schema.org JSON-LD (Organization name, founding, size, address,
 *     social profiles) and meta tags (og:site_name, application-name).
 *   • Detects the company name deterministically and scrapes contact hints
 *     (emails, phones, social links) — facts, not model guesses.
 *
 * Fetching order: built-in local relay → direct fetch → public proxies (only
 * for statically-hosted builds). See vite.config.ts for the relay + SSRF guard.
 */

const MAX_CHARS_TOTAL = 28_000;
const MAX_CHARS_HOMEPAGE = 9_000;
const MAX_CHARS_SUBPAGE = 4_500;
const MAX_SUBPAGES = 8;

export class FetchSiteError extends Error {}

export async function fetchSiteContent(url: string): Promise<SiteContent> {
  const homepage = await fetchTextWithFallback(url);
  const extracted = extractFromHtml(homepage, url);

  // JS-heavy sites often hide their links from static HTML. When the homepage
  // yields too few ranked candidates, mine /sitemap.xml for the same pages.
  let candidates = extracted.candidateSubpages;
  if (candidates.length < 3) {
    try {
      const origin = new URL(url).origin;
      candidates = [...candidates, ...(await sitemapCandidates(origin, new Set(candidates)))];
    } catch {
      /* no sitemap or unreadable — link-based candidates are enough */
    }
  }

  const subpages: { url: string; chars: number }[] = [{ url, chars: extracted.text.length }];
  const chunks: string[] = [pageBlock(url, extracted)];

  let budget = MAX_CHARS_TOTAL - extracted.text.length;
  for (const link of candidates.slice(0, MAX_SUBPAGES)) {
    if (budget <= 800) break;
    try {
      const html = await fetchTextWithFallback(link);
      const sub = extractFromHtml(html, link);
      const trimmed = sub.text.slice(0, Math.min(MAX_CHARS_SUBPAGE, budget));
      chunks.push(pageBlock(link, { title: sub.title, headings: sub.headings, text: trimmed }));
      subpages.push({ url: link, chars: trimmed.length });
      budget -= trimmed.length;
      // Merge rare-but-valuable facts discovered on subpages.
      extracted.facts.push(...sub.facts.filter((f) => !extracted.facts.includes(f)));
      extracted.contactHints.push(...sub.contactHints.filter((h) => !extracted.contactHints.includes(h)));
    } catch {
      // A subpage failing is fine — the homepage alone is still useful.
    }
  }

  return {
    finalUrl: url,
    title: extracted.title,
    description: extracted.description,
    companyName: extracted.companyName,
    facts: extracted.facts.slice(0, 12),
    contactHints: extracted.contactHints.slice(0, 12),
    text: chunks.join('\n\n'),
    pagesFetched: subpages,
  };
}

// ── Extraction ──────────────────────────────────────────────────────────────

interface Extracted {
  title: string;
  description: string;
  companyName: string | null;
  facts: string[];
  contactHints: string[];
  headings: string[];
  text: string;
  candidateSubpages: string[];
}

const TITLE_NOISE = /^(home|homepage|welcome|index|official site)$/i;
const JUNK_LINK = /login|signin|sign-in|signup|sign-up|cart|checkout|wp-admin|wp-login|\.pdf|\.zip|mailto:|tel:|javascript:/i;
const SOCIAL_HOST = /linkedin\.com|twitter\.com|x\.com|facebook\.com|instagram\.com|youtube\.com|github\.com|crunchbase\.com/i;

function extractFromHtml(html: string, pageUrl: string): Extracted {
  const doc = new DOMParser().parseFromString(html, 'text/html');

  // ── Structured data first (before we strip anything) ────────────────────
  const facts: string[] = [];
  const jsonLd = findOrganization(parseJsonLd(doc));
  if (jsonLd) {
    for (const f of orgFacts(jsonLd)) facts.push(f);
  }
  const metaOg = doc.querySelector('meta[property="og:site_name"]')?.getAttribute('content')?.trim();
  const metaApp = doc.querySelector('meta[name="application-name"]')?.getAttribute('content')?.trim();
  const footerText = doc.querySelector('footer')?.textContent ?? '';

  // ── Contact & social hints (links live in body; collect before stripping) ─
  const contactHints: string[] = [];
  for (const a of Array.from(doc.querySelectorAll('a[href]'))) {
    const href = a.getAttribute('href') ?? '';
    if (href.startsWith('mailto:')) {
      const email = href.replace(/^mailto:/i, '').split('?')[0].trim();
      if (email && !/example\.|sentry|wixpress/i.test(email)) contactHints.push(`Email: ${email}`);
    } else if (href.startsWith('tel:')) {
      const phone = href.replace(/^tel:/i, '').trim();
      if (phone.replace(/\D/g, '').length >= 7) contactHints.push(`Phone: ${phone}`);
    } else if (SOCIAL_HOST.test(href)) {
      try {
        const host = new URL(href, pageUrl).hostname.replace(/^www\./, '');
        const label = host.replace(/\..*$/, '').replace(/^x$/, 'X (Twitter)').replace(/^(\w)/, (c) => c.toUpperCase());
        const clean = href.split('?')[0];
        if (!contactHints.some((h) => h.endsWith(clean))) contactHints.push(`${label}: ${clean}`);
      } catch {
        /* skip */
      }
    }
  }

  // Now strip noise so only meaningful text remains.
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

  const companyName =
    (jsonLd?.name as string | undefined) ??
    (jsonLd?.legalName as string | undefined) ??
    metaOg ??
    metaApp ??
    nameFromTitle(title) ??
    nameFromH1(headings) ??
    nameFromCopyright(footerText);

  const raw = (doc.body?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const isHome = pageUrl === pageUrl.split('/').slice(0, 3).join('/') || pageUrl.split('/').length <= 4;
  const text = raw.slice(0, isHome ? MAX_CHARS_HOMEPAGE : MAX_CHARS_SUBPAGE);

  // ── Subpage discovery, ranked for sales value ────────────────────────────
  const base = new URL(pageUrl);
  const seen = new Set<string>();
  const candidates: { url: string; score: number; order: number }[] = [];
  Array.from(doc.querySelectorAll('a[href]')).forEach((a, order) => {
    try {
      const href = new URL(a.getAttribute('href') ?? '', base);
      if (href.origin !== base.origin) return;
      const clean = `${href.origin}${href.pathname}`.replace(/\/+$/, '');
      const current = pageUrl.replace(/\/+$/, '');
      if (clean === current || clean === base.origin || seen.has(clean) || JUNK_LINK.test(href.href)) return;
      const score = scoreSubpage(href.pathname, a.textContent ?? '');
      if (score <= 0) return;
      seen.add(clean);
      candidates.push({ url: clean, score, order });
    } catch {
      /* ignore bad links */
    }
  });
  const candidateSubpages = candidates
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((c) => c.url);

  return { title, description, companyName, facts, contactHints, headings, text, candidateSubpages };
}

// ── Subpage ranking (pure, exported for tests) ──────────────────────────────

// Mirrors the "key pages" table in this repo's sales-research skill.
const RANK_RULES: { pattern: RegExp; score: number }[] = [
  { pattern: /about|team|leadership|management|company|contact|who-we-are|our-story|people/i, score: 100 },
  { pattern: /services|products?|solutions?|platform|pricing|plans|features?|what-we-do|offerings?/i, score: 85 },
  { pattern: /customers?|clients?|case-stud|testimonial|portfolio|industries|partners|success/i, score: 70 },
  { pattern: /careers?|jobs|join-us|hiring|work-with|open-positions/i, score: 55 },
  { pattern: /blog|news|insights?|resources?|press|articles|events|newsroom/i, score: 40 },
  { pattern: /privacy|terms|legal|imprint|impressum|faq|security|compliance/i, score: 35 },
];

/** Higher = more valuable for a sales analysis; 0 = skip the page. */
export function scoreSubpage(pathname: string, anchorText: string): number {
  const hay = `${pathname} ${anchorText}`;
  if (JUNK_LINK.test(hay)) return 0;
  for (const rule of RANK_RULES) {
    if (rule.pattern.test(hay)) return rule.score;
  }
  return 0;
}

/**
 * Sitemap fallback — used when the homepage's HTML exposes few ranked links
 * (JS-rendered menus). Reads /sitemap.xml and returns the same kind of
 * ranked candidates, best first. Pure parsing is regex-based: a sitemap is
 * machine-generated, so no full XML parser is needed.
 */
export function sitemapCandidates(origin: string, already: Set<string>, sitemapXml: string): string[];
export async function sitemapCandidates(origin: string, already: Set<string>): Promise<string[]>;
export function sitemapCandidates(
  origin: string,
  already: Set<string>,
  sitemapXml?: string,
): string[] | Promise<string[]> {
  const pick = (xml: string): string[] => {
    const scored = new Map<string, number>();
    for (const m of xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)) {
      try {
        const loc = new URL(
          m[1].trim().replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'),
        );
        if (loc.origin !== origin) continue;
        const clean = `${loc.origin}${loc.pathname}`.replace(/\/+$/, '');
        if (clean === origin || already.has(clean) || scored.has(clean)) continue;
        const score = scoreSubpage(loc.pathname, '');
        if (score > 0) scored.set(clean, score);
      } catch {
        /* a malformed <loc> is not worth stopping for */
      }
    }
    return [...scored.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([link]) => link)
      .slice(0, MAX_SUBPAGES);
  };

  if (sitemapXml !== undefined) return pick(sitemapXml); // sync/test path
  return (async () => {
    try {
      const xml = await fetchTextWithFallback(`${origin}/sitemap.xml`, (body) => body.includes('<loc>'));
      return pick(xml);
    } catch {
      return []; // no sitemap (or an HTML 404 page) — fine, links already tried
    }
  })();
}

// ── Company-name detection helpers ──────────────────────────────────────────

function nameFromTitle(title: string): string | null {
  const first = title.split(/\s[|—–·:•-]\s|\s-\s/)[0]?.trim();
  if (first && first.length >= 2 && first.length <= 60 && !TITLE_NOISE.test(first)) return first;
  return null;
}

function nameFromH1(headings: string[]): string | null {
  const h1 = headings[0]?.trim();
  if (h1 && h1.length >= 2 && h1.length <= 50 && h1.split(' ').length <= 5) return h1;
  return null;
}

function nameFromCopyright(footerText: string): string | null {
  const match = footerText.match(/(?:©|&copy;|copyright)\s*(?:\(c\))?\s*(?:\d{4}(?:\s*[-–]\s*\d{4})?)?\s*(?:by\s+)?([A-Z][\w&.,' -]{2,60}?)(?:\.|,|\s*(?:All rights|\||-|$))/i);
  const name = match?.[1]?.trim();
  if (name && name.length >= 3 && !TITLE_NOISE.test(name)) return name;
  return null;
}

// ── JSON-LD (Schema.org) parsing ────────────────────────────────────────────

type JsonLdNode = Record<string, unknown> & { '@type'?: string | string[]; name?: string };

function parseJsonLd(doc: Document): JsonLdNode[] {
  const nodes: JsonLdNode[] = [];
  for (const script of Array.from(doc.querySelectorAll('script[type="application/ld+json"]'))) {
    try {
      const parsed = JSON.parse(script.textContent ?? '');
      const queue: unknown[] = Array.isArray(parsed) ? [...parsed] : [parsed];
      while (queue.length > 0) {
        const item = queue.shift();
        if (typeof item !== 'object' || item === null) continue;
        const node = item as JsonLdNode;
        nodes.push(node);
        if (Array.isArray((node as { '@graph'?: unknown[] })['@graph'])) {
          queue.push(...((node as { '@graph': unknown[] })['@graph']));
        }
      }
    } catch {
      /* malformed JSON-LD is common; ignore */
    }
  }
  return nodes;
}

function findOrganization(nodes: JsonLdNode[]): JsonLdNode | null {
  const wanted = /organization|corporation|localbusiness|business/i;
  const org = nodes.find((n) => {
    const type = n['@type'];
    const types = Array.isArray(type) ? type : [type];
    return types.some((t) => typeof t === 'string' && wanted.test(t));
  });
  return org ?? nodes.find((n) => n['@type'] === 'WebSite' && typeof n.name === 'string') ?? null;
}

function orgFacts(org: JsonLdNode): string[] {
  const facts: string[] = [];
  const push = (label: string, value: unknown) => {
    if (typeof value === 'string' && value.trim()) facts.push(`${label}: ${value.trim()}`);
    else if (typeof value === 'number') facts.push(`${label}: ${value}`);
  };
  const addr = org.address as Record<string, unknown> | undefined;
  const employees = org.numberOfEmployees as Record<string, unknown> | number | undefined;

  push('Schema.org legal name', org.legalName ?? org.name);
  push('Schema.org description', typeof org.description === 'string' ? org.description.slice(0, 240) : undefined);
  push('Schema.org founded', org.foundingDate);
  push(
    'Schema.org employees',
    typeof employees === 'number' ? employees : employees && typeof employees.value === 'number' ? employees.value : undefined,
  );
  if (addr) {
    const where = [addr.addressLocality, addr.addressRegion, addr.addressCountry]
      .map((v) => (typeof v === 'string' ? v : (v as Record<string, unknown> | undefined)?.name))
      .filter(Boolean)
      .join(', ');
    push('Schema.org address', where);
  }
  if (Array.isArray(org.sameAs)) {
    for (const link of org.sameAs.slice(0, 6)) {
      if (typeof link === 'string') push('Schema.org social', link);
    }
  }
  push('Schema.org telephone', org.telephone);
  push('Schema.org email', org.email);
  return facts;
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

// ── Fetch with relay → direct → proxy fallbacks ────────────────────────────

const RAW_PROXIES = [
  (u: string) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
  (u: string) => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
];

// null = unknown yet, true/false = learned for this page-load
let relayAvailable: boolean | null = null;

async function fetchTextWithFallback(
  url: string,
  accept: (body: string) => boolean = looksLikeHtml,
): Promise<string> {
  // 1) Built-in local relay (present when served by `npm start` / `npm run preview`)
  if (relayAvailable !== false) {
    try {
      const res = await fetch(`/api/fetch-site?url=${encodeURIComponent(url)}`, {
        signal: AbortSignal.timeout(25_000),
      });
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        relayAvailable = false; // static hosting — no relay middleware
      } else {
        relayAvailable = true;
        const data = (await res.json()) as { html?: string; error?: string };
        if (res.ok && data.html && accept(data.html)) return data.html;
        // The relay IS the definitive fetcher — its error is the real answer
        // (DNS failure, target HTTP error, timeout), proxies won't do better.
        throw new FetchSiteError(data.error ?? `The relay could not read ${hostnameOf(url)}.`);
      }
    } catch (err) {
      if (err instanceof FetchSiteError) throw err;
      relayAvailable = false; // can't even reach the relay — act as if absent
    }
  }

  // 2) Direct fetch — succeeds only for CORS-open sites
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (res.ok) {
      const body = await res.text();
      if (accept(body)) return body;
    }
  } catch {
    /* expected for most sites; fall through */
  }

  // 3) Public proxies (flaky — last resort for statically-hosted builds)
  const errors: string[] = [];
  for (const wrap of RAW_PROXIES) {
    try {
      const res = await fetch(wrap(url), { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) {
        errors.push(`relay returned HTTP ${res.status}`);
        continue;
      }
      const body = await res.text();
      if (!accept(body)) {
        errors.push('relay returned no usable content');
        continue;
      }
      return body;
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  throw new FetchSiteError(
    `Couldn't read this website (${errors[0] ?? 'blocked'}). If you're running the app locally, make sure you started it with \`npm start\` — the built-in site reader is included and reliable. Public fallback relays are temporarily refusing requests.`,
  );
}

function looksLikeHtml(text: string): boolean {
  const probe = text.slice(0, 2000).toLowerCase();
  return probe.includes('<html') || probe.includes('<!doctype') || probe.includes('<body') || probe.includes('<title');
}

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
