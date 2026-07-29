import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DEFAULT_PROFILE, MAX_SITES, SALES_FUNCTIONS } from '../config/catalog';
import { useApp } from '../state/store';
import type { LLMProfile, SalesFunctionKey, Site } from '../types';
import { uid } from '../utils/id';
import { hostnameFrom, normalizeUrl, prettyNameFromUrl } from '../utils/url';
import { InfoTip } from './InfoTip';
import { LlmProfileFields } from './LlmProfileFields';
import { useToast } from './Toasts';

interface Props {
  open: boolean;
  onClose(): void;
  /** When provided, the modal edits this site instead of adding a new one. */
  editing?: Site;
}

/** Add/Edit Site dialog — the only form in the app, kept deliberately short. */
export function SiteModal({ open, onClose, editing }: Props) {
  const { sites, addSite, updateSite, queueRun } = useApp();
  const toast = useToast();

  const [urlInput, setUrlInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [functions, setFunctions] = useState<SalesFunctionKey[]>(SALES_FUNCTIONS.map((f) => f.key));
  const [profile, setProfile] = useState<LLMProfile>({ ...DEFAULT_PROFILE });
  const [runNow, setRunNow] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const urlFieldRef = useRef<HTMLInputElement>(null);

  // Fill (or reset) the form whenever the modal opens.
  useEffect(() => {
    if (!open) return;
    setUrlInput(editing?.url ?? '');
    setNameInput(editing?.name ?? '');
    setFunctions(editing?.functions ?? SALES_FUNCTIONS.map((f) => f.key));
    setProfile(editing?.llmProfile ?? { ...DEFAULT_PROFILE });
    setRunNow(!editing);
    setError(null);
  }, [open, editing]);

  // Close on Escape, autofocus the URL field, restore focus on unmount.
  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => urlFieldRef.current?.focus(), 30);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      window.clearTimeout(focusTimer);
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  const normalized = normalizeUrl(urlInput);
  const derivedName = normalized ? prettyNameFromUrl(normalized) : '';
  const labelId = 'site-modal-title';

  const toggleFunction = (key: SalesFunctionKey) => {
    setFunctions((list) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!normalized) {
      setError("That doesn't look like a website address — try something like acme.com");
      urlFieldRef.current?.focus();
      return;
    }
    if (functions.length === 0) {
      setError('Pick at least one sales function so the analysis has something to do.');
      return;
    }
    const duplicate = sites.some((s) => s.url === normalized && s.id !== editing?.id);
    if (duplicate) {
      setError(`You're already tracking ${hostnameFrom(normalized)}. Open it from the dashboard instead.`);
      return;
    }
    if (!editing && sites.length >= MAX_SITES) {
      setError(`You've reached the ${MAX_SITES}-site limit. Remove a site to make room.`);
      return;
    }

    const site: Site = {
      id: editing?.id ?? uid(),
      name: nameInput.trim() || derivedName,
      url: normalized,
      functions,
      llmProfile: { ...profile, name: profile.name.trim() || 'Custom Profile' },
      createdAt: editing?.createdAt ?? new Date().toISOString(),
    };

    if (editing) {
      updateSite(site);
      toast(`Saved changes to ${site.name}.`, 'success');
    } else {
      if (!addSite(site)) {
        setError('Could not add this site — the list may be full.');
        return;
      }
      if (runNow) queueRun(site);
      toast(runNow ? `${site.name} added — analysis queued! 🚀` : `${site.name} added.`, 'success');
    }
    onClose();
  };

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={labelId}>
        <div className="modal-head">
          <h2 id={labelId}>{editing ? `Edit ${editing.name}` : 'Add a Site'}</h2>
          <button type="button" className="btn btn-icon btn-ghost" onClick={onClose} aria-label="Close dialog">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="modal-body">
            <div className="field">
              <label htmlFor="site-url">
                Website address{' '}
                <InfoTip label="Site address">
                  The prospect's homepage works best. Typing "acme.com" is enough — we'll add the https:// part.
                </InfoTip>
              </label>
              <input
                ref={urlFieldRef}
                id="site-url"
                type="text"
                inputMode="url"
                autoComplete="url"
                placeholder="e.g. acme.com"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setError(null);
                }}
                aria-invalid={error !== null}
              />
              {normalized && !nameInput && (
                <p className="field-hint">We'll call it “{derivedName}” — you can change the name below.</p>
              )}
            </div>

            <div className="field">
              <label htmlFor="site-name">
                Display name <span className="label-optional">(optional)</span>
              </label>
              <input
                id="site-name"
                type="text"
                maxLength={40}
                placeholder={derivedName || 'Auto-filled from the address'}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
              />
            </div>

            <fieldset className="field functions-field">
              <legend>
                Sales functions{' '}
                <InfoTip label="Sales functions">
                  What the analysis should produce for this site. Each function becomes one step in the pipeline,
                  with its own live status.
                </InfoTip>
              </legend>
              {SALES_FUNCTIONS.map((fn) => (
                <label key={fn.key} className="check-row">
                  <input
                    type="checkbox"
                    checked={functions.includes(fn.key)}
                    onChange={() => toggleFunction(fn.key)}
                  />
                  <span className="check-text">
                    <strong>{fn.label}</strong>
                    <span>{fn.short}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            <LlmProfileFields value={profile} onChange={setProfile} />

            {!editing && (
              <label className="check-row run-now-row">
                <input type="checkbox" checked={runNow} onChange={(e) => setRunNow(e.target.checked)} />
                <span className="check-text">
                  <strong>Run insights right away</strong>
                  <span>The analysis starts as soon as the site is added.</span>
                </span>
              </label>
            )}

            {error && (
              <p className="form-error" role="alert">
                ⚠ {error}
              </p>
            )}
          </div>

          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {editing ? 'Save changes' : 'Add Site'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
