import { DEMO_TIERS, LLM_PRESETS, PROVIDERS, providerById } from '../config/catalog';
import { useApp } from '../state/store';
import type { LLMProfile, ProviderId } from '../types';
import { InfoTip } from './InfoTip';

interface Props {
  value: LLMProfile;
  onChange(next: LLMProfile): void;
  /** Opens the Settings dialog (so users can add missing API keys in place). */
  onOpenSettings(): void;
}

/**
 * The per-site brain editor: pick a provider & model (cloud, local or
 * custom), or stay in offline Demo mode — plus context, focus prompt and
 * creativity. API keys themselves live in the global ⚙ Settings.
 */
export function LlmProfileFields({ value, onChange, onOpenSettings }: Props) {
  const { state } = useApp();
  const provider = providerById(value.provider);
  const connection = state.settings[value.provider];
  const matchedPreset = LLM_PRESETS.find((p) => sameProfile(p.profile, value));

  const keyMissing =
    !provider.noKeyNeeded && !connection?.apiKey?.trim() && value.provider !== 'custom';
  const urlMissing = provider.needsBaseUrl && value.provider === 'custom' && !connection?.baseUrl?.trim();

  return (
    <fieldset className="profile-fields">
      <legend>
        LLM Profile (the brain){' '}
        <InfoTip label="LLM Profile">
          Which AI analyzes this site, and how. Choose a cloud provider (OpenAI, Claude, Gemini, Groq, Mistral),
          a local model via Ollama, a custom endpoint — or free offline Demo mode. Each site can use a different
          brain.
        </InfoTip>
      </legend>

      <div className="field">
        <label htmlFor="profile-preset">Start from a preset</label>
        <select
          id="profile-preset"
          value={matchedPreset?.label ?? 'custom'}
          onChange={(e) => {
            const preset = LLM_PRESETS.find((p) => p.label === e.target.value);
            if (preset) onChange({ ...preset.profile });
          }}
        >
          {LLM_PRESETS.map((p) => (
            <option key={p.label} value={p.label}>
              {p.label} — {p.description}
            </option>
          ))}
          <option value="custom">Custom (your own settings below)</option>
        </select>
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="profile-provider">
            AI provider{' '}
            <InfoTip label="AI provider">
              Demo = simulated sample data (no key, great for exploring). Anything else performs a real analysis of
              the live website.
            </InfoTip>
          </label>
          <select
            id="profile-provider"
            value={value.provider}
            onChange={(e) => {
              const next = providerById(e.target.value as ProviderId);
              onChange({ ...value, provider: next.id, model: next.defaultModel });
            }}
          >
            {PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <p className="field-hint">{provider.blurb}</p>
        </div>

        {value.provider === 'demo' ? (
          <div className="field">
            <label htmlFor="profile-tier">
              Demo speed{' '}
              <InfoTip label="Demo speed">Quick is snappy; Thorough takes longer and shows richer sample detail.</InfoTip>
            </label>
            <select
              id="profile-tier"
              value={value.demoTier}
              onChange={(e) => onChange({ ...value, demoTier: e.target.value as LLMProfile['demoTier'] })}
            >
              {DEMO_TIERS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
            <p className="field-hint">{DEMO_TIERS.find((t) => t.id === value.demoTier)?.blurb}</p>
          </div>
        ) : (
          <div className="field">
            <label htmlFor="profile-model">
              Model{' '}
              <InfoTip label="Model">
                The exact model id, e.g. gpt-4o-mini, claude-3-5-haiku-latest or llama3.1:8b. Suggestions appear as
                you type.
              </InfoTip>
            </label>
            <input
              id="profile-model"
              type="text"
              value={value.model}
              onChange={(e) => onChange({ ...value, model: e.target.value })}
              placeholder={provider.defaultModel}
              list="model-suggestions"
              autoComplete="off"
            />
            <datalist id="model-suggestions">
              {provider.modelSuggestions.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </div>
        )}
      </div>

      {value.provider === 'ollama' && (
        <p className="field-hint provider-note">
          🖥 Endpoint: <code>{connection?.baseUrl || provider.defaultBaseUrl}</code> (change in ⚙ Settings).{' '}
          {provider.note}
        </p>
      )}

      {(keyMissing || urlMissing) && (
        <p className="profile-warning" role="note">
          ⚠ {urlMissing ? 'This endpoint needs a base URL.' : `${provider.label} needs an API key.`}{' '}
          <button type="button" className="link-btn" onClick={onOpenSettings}>
            Open ⚙ Settings to add it
          </button>
        </p>
      )}

      <div className="field">
        <label htmlFor="profile-name">Profile name</label>
        <input
          id="profile-name"
          type="text"
          value={value.name}
          maxLength={40}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
          placeholder="e.g. My GPT analyst"
        />
      </div>

      <div className="field">
        <label htmlFor="profile-context">
          What do you sell?{' '}
          <InfoTip label="Context">
            One plain sentence is plenty. The analysis uses it as context to judge whether this site is a good fit
            for you.
          </InfoTip>
        </label>
        <textarea
          id="profile-context"
          rows={2}
          value={value.context}
          onChange={(e) => onChange({ ...value, context: e.target.value })}
          placeholder="e.g. We sell scheduling software for dental clinics."
        />
      </div>

      <div className="field">
        <label htmlFor="profile-prompt">
          What should it focus on?{' '}
          <InfoTip label="Focus prompt">
            Instructions like "watch for hiring sprees" or "note any pricing pages". Sent to the model with each
            analysis.
          </InfoTip>
        </label>
        <textarea
          id="profile-prompt"
          rows={2}
          value={value.prompt}
          onChange={(e) => onChange({ ...value, prompt: e.target.value })}
          placeholder="e.g. Focus on buying signals: funding, hiring, new offices."
        />
      </div>

      <div className="field">
        <label htmlFor="profile-creativity">
          Creativity: <strong>{creativityLabel(value.creativity)}</strong>{' '}
          <InfoTip label="Creativity">
            Lower = more literal and predictable (best for factual extraction). Higher = more exploratory wording.
          </InfoTip>
        </label>
        <input
          id="profile-creativity"
          type="range"
          min={0}
          max={1}
          step={0.1}
          value={value.creativity}
          onChange={(e) => onChange({ ...value, creativity: Number(e.target.value) })}
        />
        <div className="range-scale" aria-hidden="true">
          <span>Focused</span>
          <span>Balanced</span>
          <span>Creative</span>
        </div>
      </div>
    </fieldset>
  );
}

function sameProfile(a: LLMProfile, b: LLMProfile): boolean {
  return (
    a.provider === b.provider &&
    a.model === b.model &&
    a.demoTier === b.demoTier &&
    a.context === b.context &&
    a.prompt === b.prompt &&
    Math.abs(a.creativity - b.creativity) < 0.001
  );
}

function creativityLabel(v: number): string {
  if (v <= 0.3) return 'Focused';
  if (v <= 0.6) return 'Balanced';
  return 'Creative';
}
