import { normalizeUrl, prettyNameFromUrl } from '../utils/url';

/**
 * Bulk sheet import — paste rows straight from Excel / Google Sheets / CSV.
 *
 * Accepted per line (tab- or comma-separated):
 *   • "https://acme.com"                      (name auto-derived)
 *   • "Acme, acme.com"  or  "Acme<TAB>acme.com"
 *   • any column order — the URL-looking cell becomes the site
 *   • a header row ("Name, Website…") is detected and skipped
 */

export interface BulkRow {
  raw: string;
  name: string | null;
  url: string | null; // normalized
  status: 'ok' | 'invalid' | 'duplicate-in-list';
  problem?: string; // shown in the preview table
}

export function parseBulkText(text: string): BulkRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^﻿/, '')) // tolerate a UTF-8 BOM from Excel
    .filter((l) => l.length > 0);

  // Header rule: if the first line contains NO valid web address anywhere,
  // it's a header row (e.g. "company name,industry,website") — skip it.
  if (lines.length > 0) {
    const firstCells = splitCells(lines[0]);
    if (!firstCells.some((c) => normalizeUrl(c.replace(/["']/g, '').trim()) !== null)) {
      lines.shift();
    }
  }

  const seen = new Set<string>();
  return lines.slice(0, 500).map((line): BulkRow => {
    const cells = splitCells(line).map((c) => c.replace(/^["']|["']$/g, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    const urlCell = cells.find((c) => normalizeUrl(c) !== null) ?? null;
    const url = urlCell ? normalizeUrl(urlCell) : null;
    const nameCell = cells.find((c) => c !== urlCell) || null;

    if (!url) {
      return { raw: line, name: null, url: null, status: 'invalid', problem: 'No valid web address found in this row' };
    }
    if (seen.has(url)) {
      return { raw: line, name: nameCell, url, status: 'duplicate-in-list', problem: 'Repeated in this list — will be skipped' };
    }
    seen.add(url);
    return { raw: line, name: nameCell || prettyNameFromUrl(url), url, status: 'ok' };
  });
}

function splitCells(line: string): string[] {
  // Sheets paste = tabs; CSV = commas (simple, quoted-comma-tolerant enough for names).
  if (line.includes('\t')) return line.split('\t');
  if (line.includes(',')) return line.split(',');
  // Single column, or "acme.com note text"? Only take the URL-shaped token.
  const token = line.split(/\s+/).find((t) => normalizeUrl(t) !== null);
  return token ? [token, line.replace(token, '').trim()] : [line];
}

// ── Sample file ─────────────────────────────────────────────────────────────

const SAMPLE_ROWS: [string, string, string][] = [
  ['Aspire Softserv', 'Software Development', 'https://aspiresoftserv.com'],
  ['Acme Analytics', 'Data & AI', 'https://acme-analytics.com'],
  ['Globex Manufacturing', 'Manufacturing & Logistics', 'globex-industries.io'],
  ['Initech Health', 'HealthTech', 'initech-health.co'],
];

/**
 * An Excel-ready CSV sample: UTF-8 BOM so Excel opens it correctly, with the
 * three columns UI users expect. Only `website` is mandatory for import.
 */
export function buildSampleCsv(): string {
  const lines = ['company name,industry,website', ...SAMPLE_ROWS.map((r) => r.join(','))];
  return '﻿' + lines.join('\r\n');
}
