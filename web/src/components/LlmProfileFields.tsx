import { LLM_PRESETS, MODELS } from '../config/catalog';
import type { LLMProfile } from '../types';
import { InfoTip } from './InfoTip';

interface Props {
  value: LLMProfile;
  onChange(next: LLMProfile): void;
}

/**
 * The per-site "LLM Profile" editor: a preset picker plus the four knobs
 * (model, context, prompt, creativity), each explained in plain language.
 */
export function LlmProfileFields({ value, onChange }: Props) {
  const matchedPreset = LLM_PRESETS.find((p) => sameProfile(p.profile, value));

  const applyPreset = (label: string) => {
    const preset = LLM_PRESETS.find((p) => p.label === label);
    if (preset) onChange({ ...preset.profile });
  };

  return (
    <fieldset className="profile-fields">
      <legend>
        LLM Profile{' '}
        <InfoTip label="LLM Profile">
          The "brain settings" for this site: which model to use, what context it knows about your business, and
          what to focus on while reading the site. Each site can have a different profile.
        </InfoTip>
      </legend>

      <div className="field">
        <label htmlFor="profile-preset">Start from a preset</label>
        <select
          id="profile-preset"
          value={matchedPreset?.label ?? 'custom'}
          onChange={(e) => {
            if (e.target.value !== 'custom') applyPreset(e.target.value);
          }}
        >
          {LLM_PRESETS.map((p) => (
            <option key={p.label} value={p.label}>
              {p.label} — {p.description}
            </option>
          ))}
          <option value="custom" disabled={!matchedPreset}>
            Custom (your own settings below)
          </option>
        </select>
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="profile-model">
            Model{' '}
            <InfoTip label="Model">
              Quick is snappy but light; Thorough is slower with richer results. You can see the speed difference
              live in the progress bar.
            </InfoTip>
          </label>
          <select
            id="profile-model"
            value={value.model}
            onChange={(e) => onChange({ ...value, model: e.target.value as LLMProfile['model'] })}
          >
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <p className="field-hint">{MODELS.find((m) => m.id === value.model)?.blurb}</p>
        </div>

        <div className="field">
          <label htmlFor="profile-name">Profile name</label>
          <input
            id="profile-name"
            type="text"
            value={value.name}
            maxLength={40}
            onChange={(e) => onChange({ ...value, name: e.target.value })}
            placeholder="e.g. Balanced Analyst"
          />
        </div>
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
            Instructions like "watch for hiring sprees" or "ignore job boards". Shown verbatim with each insight
            so you always know how it was produced.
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
            Lower = more predictable, conservative reads. Higher = more exploratory angles in summaries and
            recommendations.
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
    a.name === b.name &&
    a.model === b.model &&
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
