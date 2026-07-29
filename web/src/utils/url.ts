/**
 * URL helpers that keep things forgiving for non-technical users:
 * typing "acme.com" is enough — we add "https://" ourselves.
 */

/** Normalize loose user input into a proper URL string, or null if invalid. */
export function normalizeUrl(raw: string): string | null {
  let value = raw.trim();
  if (!value || /\s/.test(value)) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    value = `https://${value}`;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname.includes('.') || url.hostname.length < 4) return null;
    // Keep origin + path (no query/hash noise), strip trailing slash.
    const clean = `${url.origin}${url.pathname}`.replace(/\/+$/, '');
    return clean;
  } catch {
    return null;
  }
}

export function hostnameFrom(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Turn "https://www.acme-corp.com/about" into "Acme Corp". */
export function prettyNameFromUrl(url: string): string {
  const host = hostnameFrom(url);
  const withoutTld = host.split('.').slice(0, -1).join(' ') || host;
  return withoutTld
    .split(/[-_\s.]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
