import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { promises as dns } from 'node:dns';

/**
 * Vite config — React plugin + a friendly dev server + a tiny built-in
 * "fetch relay" at /api/fetch-site used by live-mode analyses.
 *
 * WHY: browsers block cross-site reads (CORS), and public CORS proxies are
 * flaky. This middleware fetches the target URL *from Node* (no CORS) and
 * returns the HTML to the app. It runs automatically inside `npm start` and
 * `npm run preview` — zero extra setup for the user.
 *
 * SECURITY: this is a URL-fetch endpoint on the user's machine, so it is
 * locked down:
 *   • http/https URLs only, no embedded credentials
 *   • hostname is resolved and private/loopback/link-local/reserved IPs are
 *     REFUSED (SSRF protection for your LAN / cloud metadata endpoints)
 *   • 15s timeout, ~2.5MB response cap, plain GET, no cookies forwarded
 *   • bound to localhost by Vite (not exposed to the network)
 *
 * TESTING: start with SIH_RELAY_ALLOW_LOCAL=1 to also allow private/loopback
 * targets (used by the repo's own tests against a local fixture server).
 * Never enable it anywhere shared — it disables the SSRF guard.
 */

const MAX_BYTES = 2_500_000;
const FETCH_TIMEOUT_MS = 15_000;
const USER_AGENT = 'SalesInsightsHub/1.0 (+local dev relay)';

function isPrivateIp(ip: string): boolean {
  if (ip.includes(':')) {
    // IPv6: loopback ::1, unique-local fc00::/7, link-local fe80::/10
    const clean = ip.toLowerCase();
    return clean === '::1' || clean.startsWith('fe80') || clean.startsWith('fc') || clean.startsWith('fd') || clean === '::';
  }
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true; // weird → refuse
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT
    (a === 169 && b === 254) || // link-local & cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224 // multicast/reserved
  );
}

function badHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(':')) return isPrivateIp(h);
  return false;
}

async function relayFetch(rawUrl: string): Promise<{ html?: string; error?: string; status: number }> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { status: 400, error: 'That is not a valid URL.' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { status: 400, error: 'Only http:// and https:// websites can be analyzed.' };
  }
  if (url.username || url.password) {
    return { status: 400, error: 'URLs with embedded credentials are not allowed.' };
  }
  const allowLocal = process.env.SIH_RELAY_ALLOW_LOCAL === '1'; // tests only — never in production
  if (!allowLocal && badHostname(url.hostname)) {
    return { status: 403, error: 'That address points to a private/internal network — only public websites can be analyzed.' };
  }
  if (!allowLocal) {
    try {
      const resolved = await dns.lookup(url.hostname);
      if (isPrivateIp(resolved.address)) {
        return { status: 403, error: 'That website resolves to a private IP address — only public websites can be analyzed.' };
      }
    } catch {
      return { status: 502, error: `Could not resolve "${url.hostname}" — check the address for typos.` };
    }
  }

  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        'user-agent': USER_AGENT,
        accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
        'accept-language': 'en',
      },
    });
    if (!res.ok) {
      return { status: 502, error: `The website responded with HTTP ${res.status} (${url.host}). It may be down or blocking automated readers.` };
    }

    // Read the body ourselves so we can enforce the size cap.
    const reader = res.body?.getReader();
    if (!reader) return { status: 502, error: 'The website returned an empty response.' };
    const chunks: Uint8Array[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      chunks.push(value);
      if (received > MAX_BYTES) {
        await reader.cancel();
        break; // keep the first chunk — plenty for analysis
      }
    }
    const html = new TextDecoder().decode(concat(chunks));
    if (!html.trim()) return { status: 502, error: 'The website returned an empty page.' };
    return { status: 200, html };
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === 'TimeoutError';
    return {
      status: 502,
      error: timedOut
        ? `The website didn't answer within ${Math.round(FETCH_TIMEOUT_MS / 1000)} seconds (${url.host}). Try again in a moment.`
        : `Could not fetch the website (${err instanceof Error ? err.message : String(err)}). Check the address and your internet connection.`,
    };
  }
}

function concat(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

/** The relay middleware — shared by `vite dev` and `vite preview`. */
function siteFetchRelay(): Plugin {
  const handler = async (
    req: { url?: string },
    res: { statusCode: number; setHeader(n: string, v: string): void; end(body: string): void },
    next: () => void,
  ) => {
    const parsed = new URL(req.url ?? '/', 'http://localhost');
    if (parsed.pathname !== '/api/fetch-site') return next();
    const target = parsed.searchParams.get('url') ?? '';
    const result = await relayFetch(target);
    res.statusCode = result.status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(result.error ? { error: result.error } : { html: result.html }));
  };
  return {
    name: 'site-fetch-relay',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}

export default defineConfig({
  plugins: [react(), siteFetchRelay()],
  server: {
    port: 3000,
    open: true, // auto-open the browser for non-technical users
  },
});
