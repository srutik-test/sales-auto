/**
 * Minimal Excel (.xlsx) support with ZERO dependencies.
 *
 *  • buildSampleXlsx() — writes a tiny but 100% valid workbook (ZIP of XML
 *    parts, entries stored uncompressed with correct CRC-32s — Excel,
 *    LibreOffice, Google Sheets and Numbers all open it).
 *  • spreadsheetToText() — reads .xlsx files back (stored AND deflate entries
 *    via the platform DecompressionStream) plus plain CSV/TSV/TXT, and
 *    returns the rows as tab-separated text so the existing bulk parser can
 *    stay single-path. Old binary .xls is rejected with a friendly message.
 *
 * The sample sheet intentionally has exactly the three columns the UI asks
 * for: company name · industry · website (website is the only required one).
 */

// ── Shared sample content ───────────────────────────────────────────────────

export const SHEET_HEADERS = ['company name', 'industry', 'website'] as const;

const SAMPLE_ROWS: string[][] = [
  ['Aspire Softserv', 'Software Development', 'https://aspiresoftserv.com'],
  ['Acme Analytics', 'Data & AI', 'https://acme-analytics.com'],
  ['Globex Manufacturing', 'Manufacturing & Logistics', 'globex-industries.io'],
  ['Initech Health', 'HealthTech', 'initech-health.co'],
];

/** Rows for the sample sheet: header + a few realistic companies. */
export function sampleSheetRows(): string[][] {
  return [[...SHEET_HEADERS], ...SAMPLE_ROWS];
}

/** Excel-ready CSV variant (UTF-8 BOM so Excel opens it correctly). */
export function buildSampleCsv(): string {
  const lines = sampleSheetRows().map((r) => r.map(csvCell).join(','));
  return '﻿' + lines.join('\r\n');
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

// ── XLSX writer ─────────────────────────────────────────────────────────────

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function sheetXml(rows: string[][]): string {
  const body = rows
    .map((cells, r) => {
      const cs = cells
        .map(
          (text, c) =>
            `<c r="${colLetter(c)}${r + 1}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(text)}</t></is></c>`,
        )
        .join('');
      return `<row r="${r + 1}">${cs}</row>`;
    })
    .join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
}

// CRC-32 (park-Miller polynomial table) — required by every ZIP entry.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

/** Build a ZIP archive (stored, no compression) from the given entries. */
export function buildZip(entries: ZipEntry[]): ArrayBuffer {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const crc = crc32(entry.data);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); // local file header signature
    local.setUint16(4, 20, true); // version needed
    local.setUint16(6, 0, true); // flags
    local.setUint16(8, 0, true); // method 0 = stored
    local.setUint16(10, 0, true); // mod time
    local.setUint16(12, 0, true); // mod date
    local.setUint32(14, crc, true);
    local.setUint32(18, entry.data.length, true); // compressed size
    local.setUint32(22, entry.data.length, true); // uncompressed size
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true); // extra length
    parts.push(new Uint8Array(local.buffer), nameBytes, entry.data);

    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true); // central directory signature
    cd.setUint16(4, 20, true); // version made by
    cd.setUint16(6, 20, true); // version needed
    cd.setUint16(8, 0, true); // flags
    cd.setUint16(10, 0, true); // method
    cd.setUint16(12, 0, true); // time
    cd.setUint16(14, 0, true); // date
    cd.setUint32(16, crc, true);
    cd.setUint32(20, entry.data.length, true);
    cd.setUint32(24, entry.data.length, true);
    cd.setUint16(28, nameBytes.length, true);
    // extra/comment/disk/attrs stay 0
    cd.setUint32(42, offset, true); // local header offset
    central.push(new Uint8Array(cd.buffer), nameBytes);

    offset += 30 + nameBytes.length + entry.data.length;
  }

  const cdSize = central.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); // end of central directory
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  end.setUint16(20, 0, true);

  const total = offset + cdSize + 22;
  const out = new Uint8Array(total);
  let p = 0;
  for (const part of [...parts, ...central, new Uint8Array(end.buffer)]) {
    out.set(part, p);
    p += part.length;
  }
  return out.buffer;
}

/** A valid .xlsx workbook with one sheet named "sites" holding `rows`. */
export function buildSampleXlsx(rows: string[][] = sampleSheetRows()): ArrayBuffer {
  const enc = new TextEncoder();
  return buildZip([
    {
      name: '[Content_Types].xml',
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
      ),
    },
    {
      name: '_rels/.rels',
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      ),
    },
    {
      name: 'xl/workbook.xml',
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="sites" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      ),
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
      ),
    },
    { name: 'xl/worksheets/sheet1.xml', data: enc.encode(sheetXml(rows)) },
  ]);
}

// ── XLSX reader ─────────────────────────────────────────────────────────────

interface ParsedZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  localOffset: number;
}

function findZipEntries(bytes: Uint8Array): ParsedZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // End-of-central-directory lives in the last 64KB + 22 bytes.
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('not-a-zip');
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);

  const entries: ParsedZipEntry[] = [];
  for (let i = 0; i < count; i++) {
    if (view.getUint32(p, true) !== 0x02014b50) throw new Error('not-a-zip');
    const method = view.getUint16(p + 10, true);
    const compressedSize = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const localOffset = view.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
    entries.push({ name, method, compressedSize, localOffset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const DS = (globalThis as { DecompressionStream?: unknown }).DecompressionStream;
  if (!DS) throw new Error('This browser cannot decompress .xlsx files — please export the sheet as CSV instead.');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const stream = new Blob([data as any]).stream().pipeThrough(new (DS as any)('deflate-raw') as unknown as TransformStream);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function decodeEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function colIndex(ref: string): number {
  const letters = ref.match(/^([A-Z]+)/i)?.[1]?.toUpperCase() ?? 'A';
  return letters.split('').reduce((n, c) => n * 26 + (c.charCodeAt(0) - 64), 0) - 1;
}

/** Parse the first worksheet of an .xlsx file into trim-able string rows. */
export async function parseXlsxRows(buffer: ArrayBuffer): Promise<string[][]> {
  try {
    const bytes = new Uint8Array(buffer);
    const entries = findZipEntries(bytes);
    const view = new DataView(buffer);

    const files = new Map<string, string>();
    const dec = new TextDecoder();
    for (const e of entries) {
      if (view.getUint32(e.localOffset, true) !== 0x04034b50) continue;
      const nameLen = view.getUint16(e.localOffset + 26, true);
      const extraLen = view.getUint16(e.localOffset + 28, true);
      const start = e.localOffset + 30 + nameLen + extraLen;
      const raw = bytes.subarray(start, start + e.compressedSize);
      const data = e.method === 0 ? raw : e.method === 8 ? await inflateRaw(raw) : null;
      if (data) files.set(e.name, dec.decode(data));
    }

    // Shared string table (Excel dedupes strings here).
    const shared: string[] = [];
    const sharedXml = files.get('xl/sharedStrings.xml');
    if (sharedXml) {
      for (const si of sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
        const pieces = Array.from(si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)).map((m) => m[1]);
        shared.push(decodeEntities(pieces.join('')));
      }
    }

    const sheetName =
      [...files.keys()].find((n) => n === 'xl/worksheets/sheet1.xml') ??
      [...files.keys()].find((n) => n.startsWith('xl/worksheets/') && n.endsWith('.xml'));
    const sheet = sheetName ? files.get(sheetName) : undefined;
    if (!sheet) return [];

    const rows: string[][] = [];
    for (const rowMatch of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells: string[] = [];
      for (const cell of rowMatch[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = cell[1];
        const inner = cell[2] ?? '';
        const ref = attrs.match(/\br="([A-Z]+\d+)"/i)?.[1] ?? 'A1';
        const type = attrs.match(/\bt="(\w+)"/)?.[1];
        let value = '';
        if (type === 'inlineStr') {
          const pieces = Array.from(inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)).map((m) => m[1]);
          value = decodeEntities(pieces.join(''));
        } else {
          const raw = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? '';
          value = type === 's' ? (shared[Number(raw)] ?? '') : decodeEntities(raw);
        }
        cells[colIndex(ref)] = value;
      }
      // Normalize sparse cells to a dense, trimmed row.
      const dense = Array.from({ length: cells.length }, (_, i) => (cells[i] ?? '').trim());
      if (dense.some((c) => c.length > 0)) rows.push(dense);
    }
    return rows;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('This browser')) throw err;
    throw new Error('Could not read that Excel file — make sure it is a real .xlsx (or export CSV instead).');
  }
}

/**
 * Read any supported bulk-import file into text that parseBulkText accepts:
 *   .xlsx → first sheet → tab-separated lines   ·   .csv/.tsv/.txt → as-is.
 */
export async function spreadsheetToText(file: File): Promise<string> {
  if (/\.xlsx$/i.test(file.name)) {
    const rows = await parseXlsxRows(await file.arrayBuffer());
    if (rows.length === 0) throw new Error('The Excel file looks empty — no rows found in the first sheet.');
    return rows.map((cells) => cells.join('\t')).join('\r\n');
  }
  if (/\.xls$/i.test(file.name)) {
    throw new Error('Old .xls files are binary — in Excel use File → Save As → “Excel Workbook (.xlsx)” or CSV.');
  }
  return file.text();
}
