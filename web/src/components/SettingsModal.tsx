import { useState } from 'react';
import { createPortal } from 'react-dom';
import { PROVIDERS, providerById } from '../config/catalog';
import { testConnection } from '../services/llm/providers';
import { useApp } from '../state/store';
import { useDialogA11y } from '../hooks/useDialogA11y';
import type { ProviderId } from '../types';
import { InfoTip } from './InfoTip';
import { useToast } from './Toasts';

interface Props {
  open: boolean;
  onClose(): void;
}

type TestState = { status: 'idle' } | { status: 'testing' } | { status: 'ok'; message: string } | { status: 'error'; message: string };

/**
 * ⚙ Settings — connect AI providers once. API keys and base URLs are stored
 * ONLY in this browser's localStorage and sent only to that provider's API.
 * Keys are never included in exports.
 */
export function SettingsModal({ open, onClose }: Props) {
  const { state, updateSettings } = useApp();
  const toast = useToast();
  const [tests, setTests] = useState<Record<string, TestState>>({});
  useDialogA11y(open, onClose);

  if (!open) return null;

  const connection = (id: ProviderId) => state.settings[id] ?? {};

  const runTest = async (id: ProviderId) => {
    const info = providerById(id);
    setTests((t) => ({ ...t, [id]: { status: 'testing' } }));
    try {
      const reply = await testConnection(id, info.defaultModel, state.settings);
      setTests((t) => ({ ...t, [id]: { status: 'ok', message: `Connected — model replied “${reply.trim()}”` } }));
    } catch (err) {
      setTests((t) => ({ ...t, [id]: { status: 'error', message: err instanceof Error ? err.message : String(err) } }));
    }
  };

  const clearAll = () => {
    if (!window.confirm('Remove all saved API keys and endpoints from this browser?')) return;
    for (const p of PROVIDERS) {
      if (p.id !== 'demo') updateSettings(p.id, null);
    }
    setTests({});
    toast('All provider connections cleared from this browser.', 'info');
  };

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="modal-head">
          <h2 id="settings-title">⚙ AI Providers</h2>
          <button type="button" className="btn btn-icon btn-ghost" onClick={onClose} aria-label="Close settings">
            ✕
          </button>
        </div>

        <div className="modal-body">
          <p className="settings-intro">
            Connect a "brain" once, then pick it per site. Keys stay <strong>only in this browser</strong> — never
            uploaded, never included in exports. You can mix providers: discovery calls on a fast model, deep
            reports on a stronger one.
          </p>

          {PROVIDERS.filter((p) => p.id !== 'demo').map((p) => {
            const conn = connection(p.id);
            const test = tests[p.id] ?? { status: 'idle' };
            const configured = p.noKeyNeeded ? Boolean(conn.baseUrl || p.defaultBaseUrl) : Boolean(conn.apiKey?.trim());
            return (
              <section key={p.id} className="provider-card" aria-label={p.label}>
                <div className="provider-head">
                  <strong>{p.label}</strong>
                  <span className={`pill ${configured ? 'pill-ok' : ''}`}>
                    {configured ? (p.noKeyNeeded ? 'Endpoint set' : 'Key saved') : 'Not set up'}
                  </span>
                  {p.docsUrl && (
                    <a className="link-btn" href={p.docsUrl} target="_blank" rel="noreferrer">
                      Get a key ↗
                    </a>
                  )}
                </div>
                <p className="field-hint">{p.blurb}</p>
                {p.note && <p className="field-hint">{p.note}</p>}

                <div className="provider-fields">
                  {!p.noKeyNeeded && (
                    <label className="field">
                      <span className="sr-only">API key for {p.label}</span>
                      <input
                        type="password"
                        placeholder="API key (e.g. sk-…)"
                        autoComplete="off"
                        value={conn.apiKey ?? ''}
                        onChange={(e) =>
                          updateSettings(p.id, { ...conn, apiKey: e.target.value || undefined })
                        }
                      />
                    </label>
                  )}
                  {p.needsBaseUrl && (
                    <label className="field">
                      <span className="sr-only">Endpoint URL for {p.label}</span>
                      <input
                        type="text"
                        placeholder={p.defaultBaseUrl}
                        autoComplete="off"
                        value={conn.baseUrl ?? ''}
                        onChange={(e) =>
                          updateSettings(p.id, { ...conn, baseUrl: e.target.value || undefined })
                        }
                      />
                    </label>
                  )}
                </div>

                <div className="provider-foot">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => void runTest(p.id)}
                    disabled={
                      test.status === 'testing' || (!p.noKeyNeeded && !conn.apiKey?.trim())
                    }
                  >
                    {test.status === 'testing' ? 'Testing…' : '⚡ Test connection'}
                  </button>
                  {test.status === 'ok' && <span className="test-ok">✓ {test.message}</span>}
                  {test.status === 'error' && <span className="test-error">✕ {test.message}</span>}
                </div>
              </section>
            );
          })}

          <p className="field-hint">
            <InfoTip label="Browser & CORS">
              Calls go straight from your browser to the provider. Most support this officially; Anthropic needs
              the browser header we already send, and Ollama may need OLLAMA_ORIGINS="*". If your network blocks a
              provider, use Ollama or a local custom endpoint instead.
            </InfoTip>{' '}
            Tip: for heavy bulk imports, a local Ollama model is free and rate-limit friendly.
          </p>
        </div>

        <div className="modal-foot">
          <button type="button" className="btn btn-danger-soft" onClick={clearAll}>
            Clear all keys
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
