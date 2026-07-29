import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DEFAULT_PROFILE, MAX_SITES, SALES_FUNCTIONS } from '../config/catalog';
import { parseBulkText, type BulkRow } from '../services/bulkImport';
import { buildSampleCsv, buildSampleXlsx, spreadsheetToText } from '../services/spreadsheet';
import { useApp } from '../state/store';
import { useDialogA11y } from '../hooks/useDialogA11y';
import type { SalesFunctionKey, Site } from '../types';
import { uid } from '../utils/id';
import { InfoTip } from './InfoTip';
import { LlmProfileFields } from './LlmProfileFields';
import { useToast } from './Toasts';

interface Props {
  open: boolean;
  onClose(): void;
  onOpenSettings(): void;
}

type Step = 'paste' | 'choose';

/**
 * Bulk sheet import — paste a column (or CSV) of company websites straight
 * from Excel/Google Sheets. Step 1 parses + previews; step 2 asks which
 * sales functions and brain to apply to every new site, then queues them in
 * parallel (the engine runs MAX_CONCURRENT_RUNS at a time).
 */
export function BulkImportModal({ open, onClose, onOpenSettings }: Props) {
  const { sites, addSite, queueRun } = useApp();
  const toast = useToast();

  const [step, setStep] = useState<Step>('paste');
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [functions, setFunctions] = useState<SalesFunctionKey[]>(SALES_FUNCTIONS.map((f) => f.key));
  const [profile, setProfile] = useState({ ...DEFAULT_PROFILE });
  const [runNow, setRunNow] = useState(true);
  useDialogA11y(open, handleClose);

  const MAX_FILE_BYTES = 3 * 1024 * 1024;

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      toast('That file is larger than 3 MB — split it into smaller sheets, please.', 'error');
      return;
    }
    // .xlsx is unzipped + parsed in-browser; CSV/TSV/TXT read directly.
    spreadsheetToText(file)
      .then((content) => {
        setText(content);
        setFileName(file.name);
        setStep('paste');
      })
      .catch((err) => toast(err instanceof Error ? err.message : 'Could not read that file.', 'error'));
  };

  /** Download helper — object URL + synthetic click. */
  const downloadBlob = (blob: Blob, filename: string, hint: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    toast(hint, 'success');
  };

  const downloadSampleExcel = () =>
    downloadBlob(
      new Blob([buildSampleXlsx()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      'sales-insights-sites-sample.xlsx',
      'Sample Excel downloaded — fill the website column and upload it back. ⤓',
    );

  const downloadSampleCsv = () =>
    downloadBlob(
      new Blob([buildSampleCsv()], { type: 'text/csv;charset=utf-8' }),
      'sales-insights-sites-sample.csv',
      'Sample CSV downloaded. ⤓',
    );

  const rows = useMemo(() => parseBulkText(text), [text]);
  const valid = rows.filter((r) => r.status === 'ok');
  const existingUrls = useMemo(() => new Set(sites.map((s) => s.url)), [sites]);
  const slotsLeft = MAX_SITES - sites.length;
  const newRows = valid.filter((r) => r.url && !existingUrls.has(r.url));
  const addable = newRows.slice(0, Math.max(0, slotsLeft));
  const alreadyTracked = valid.length - newRows.length;
  const overLimit = Math.max(0, newRows.length - addable.length);

  function handleClose() {
    setStep('paste');
    setText('');
    setFileName(null);
    onClose();
  }

  if (!open) return null;

  const handleCreate = () => {
    let added = 0;
    for (const row of addable) {
      const site: Site = {
        id: uid(),
        name: row.name ?? row.url!,
        url: row.url!,
        functions,
        llmProfile: { ...profile },
        createdAt: new Date().toISOString(),
      };
      if (addSite(site)) {
        added++;
        if (runNow) queueRun(site);
      }
    }
    toast(
      runNow
        ? `${added} site${added === 1 ? '' : 's'} imported — analyses are queueing in parallel. 🚀`
        : `${added} site${added === 1 ? '' : 's'} imported. Run them whenever you're ready.`,
      'success',
    );
    handleClose();
  };

  const liveProvider = profile.provider !== 'demo';

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && handleClose()}>
      <div className="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="bulk-title">
        <div className="modal-head">
          <h2 id="bulk-title">⇪ Import a list of sites</h2>
          <button type="button" className="btn btn-icon btn-ghost" onClick={handleClose} aria-label="Close dialog">
            ✕
          </button>
        </div>

        <div className="modal-body">
          {step === 'paste' && (
            <>
              <div className="bulk-actions-row">
                <p className="field-hint">
                  <strong>Website is the only mandatory column</strong> — company name &amp; industry are just
                  along for the ride. Download the sample Excel, paste your websites into the{' '}
                  <code>website</code> column and upload it back — or paste / drop any .xlsx / .csv / .tsv list.
                </p>
                <div className="bulk-actions">
                  <button type="button" className="btn btn-primary" onClick={downloadSampleExcel}>
                    ⤓ Sample Excel (.xlsx)
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={downloadSampleCsv}>
                    ⤓ CSV instead
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => fileInputRef.current?.click()}>
                    📄 Upload file (.xlsx / .csv / .tsv / .txt)
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/tab-separated-values,text/plain"
                    hidden
                    onChange={handleFile}
                  />
                </div>
              </div>
              {fileName && (
                <p className="file-chip" role="note">
                  📄 {fileName} loaded — preview below.{' '}
                  <button type="button" className="link-btn" onClick={() => { setText(''); setFileName(null); }}>
                    clear
                  </button>
                </p>
              )}
              <textarea
                className="bulk-paste"
                rows={8}
                placeholder={'or paste here…\nAcme, acme.com\nGlobex<TAB>globex.io\nhttps://initech.co'}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setFileName(null);
                }}
                aria-label="Paste websites here"
              />
              {rows.length > 0 && (
                <div className="bulk-preview" role="status">
                  <p className="bulk-summary">
                    Found <strong>{rows.length}</strong> row{rows.length === 1 ? '' : 's'}:{' '}
                    <strong className="test-ok">{addable.length} new</strong>
                    {alreadyTracked > 0 && <> · {alreadyTracked} already tracked</>}
                    {rows.length - valid.length > 0 && <> · {rows.length - valid.length} invalid</>}
                    {overLimit > 0 && <> · {overLimit} over the {MAX_SITES}-site limit</>}
                  </p>
                  <table className="table bulk-table">
                    <thead>
                      <tr>
                        <th>Status</th>
                        <th>Name</th>
                        <th>Website</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(0, 100).map((r: BulkRow, i) => (
                        <tr key={i} className={r.status !== 'ok' ? 'row-muted' : ''}>
                          <td aria-label={r.status}>
                            {r.status === 'ok'
                              ? existingUrls.has(r.url ?? '')
                                ? '⏭ Already tracked'
                                : addable.includes(r)
                                  ? '✓ Ready'
                                  : '⚠ Over limit'
                              : '✕ ' + (r.problem ?? 'Invalid')}
                          </td>
                          <td>{r.name ?? '—'}</td>
                          <td>{r.url ?? r.raw}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {step === 'choose' && (
            <>
              <p className="bulk-summary">
                <strong>{addable.length} new site{addable.length === 1 ? '' : 's'}</strong> will be created. Now
                choose how to analyze them — you can edit each site individually later.
              </p>

              <fieldset className="field functions-field">
                <legend>
                  Sales functions for all imported sites{' '}
                  <InfoTip label="Sales functions">
                    These run for every imported site. Uncheck what you don't need — each function adds a pipeline
                    step.
                  </InfoTip>
                </legend>
                {SALES_FUNCTIONS.map((fn) => (
                  <label key={fn.key} className="check-row">
                    <input
                      type="checkbox"
                      checked={functions.includes(fn.key)}
                      onChange={() =>
                        setFunctions((list) =>
                          list.includes(fn.key) ? list.filter((k) => k !== fn.key) : [...list, fn.key],
                        )
                      }
                    />
                    <span className="check-text">
                      <strong>{fn.label}</strong>
                      <span>{fn.short}</span>
                    </span>
                  </label>
                ))}
              </fieldset>

              <LlmProfileFields value={profile} onChange={setProfile} onOpenSettings={onOpenSettings} />

              <label className="check-row run-now-row">
                <input type="checkbox" checked={runNow} onChange={(e) => setRunNow(e.target.checked)} />
                <span className="check-text">
                  <strong>Start analyzing right away (in parallel)</strong>
                  <span>
                    {liveProvider
                      ? `⚠ Live mode: ${addable.length} real analyses will use your ${profile.provider} API (cost applies). The queue runs a few at a time.`
                      : 'Demo mode is free — the queue runs a few sites at a time so you can watch statuses move.'}
                  </span>
                </span>
              </label>
            </>
          )}
        </div>

        <div className="modal-foot">
          {step === 'choose' && (
            <button type="button" className="btn btn-ghost" onClick={() => setStep('paste')}>
              ← Back
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={handleClose}>
            Cancel
          </button>
          {step === 'paste' ? (
            <button type="button" className="btn btn-primary" onClick={() => setStep('choose')} disabled={addable.length === 0}>
              Continue with {addable.length} site{addable.length === 1 ? '' : 's'} →
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleCreate}
              disabled={functions.length === 0}
              title={functions.length === 0 ? 'Pick at least one sales function' : ''}
            >
              {runNow ? `Import ${addable.length} & run` : `Import ${addable.length} sites`}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
