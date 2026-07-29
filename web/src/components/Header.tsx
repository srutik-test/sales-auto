import { useRef } from 'react';
import { InfoTip } from './InfoTip';

interface Props {
  canExport: boolean;
  onExport(): void;
  onImportFile(file: File): void;
  onRestartTour(): void;
  onOpenSettings(): void;
}

/** Top bar: brand + Settings / Export / Import / Help. Tour anchors live here. */
export function Header({ canExport, onExport, onImportFile, onRestartTour, onOpenSettings }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <header className="app-header">
      <div className="brand">
        <svg className="brand-mark" viewBox="0 0 64 64" width="34" height="34" aria-hidden="true">
          <rect width="64" height="64" rx="14" fill="var(--brand)" />
          <path d="M14 44 L24 32 L31 38 L46 20" stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="46" cy="20" r="5" fill="#a5b4fc" />
          <path d="M14 52 h36" stroke="#a5b4fc" strokeWidth="4" strokeLinecap="round" />
        </svg>
        <div>
          <h1 className="brand-name">Sales Insights Hub</h1>
          <p className="brand-tagline">Know which site to call next.</p>
        </div>
      </div>

      <div className="header-actions">
        <div className="header-action">
          <button type="button" className="btn btn-ghost" onClick={onOpenSettings} data-tour="settings" aria-label="AI provider settings">
            ⚙ AI Providers
          </button>
          <InfoTip label="AI providers" side="bottom" align="end">
            Connect your brains once: OpenAI, Claude, Gemini, Groq, Mistral, local Ollama or a custom endpoint.
            Keys stay in this browser only.
          </InfoTip>
        </div>

        <div className="header-action">
          <button type="button" className="btn btn-ghost" onClick={onExport} disabled={!canExport} data-tour="export">
            ⤓ Export
          </button>
          <InfoTip label="Export" side="bottom" align="end">
            Downloads all your Sites, LLM Profiles and Insights as one JSON file — perfect for backups or sharing.
          </InfoTip>
        </div>

        <div className="header-action">
          <button type="button" className="btn btn-ghost" onClick={() => fileInputRef.current?.click()} data-tour="import">
            ⤒ Import
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportFile(file);
              e.target.value = ''; // allow importing the same file twice
            }}
          />
          <InfoTip label="Import" side="bottom" align="end">
            Loads a previously exported JSON file. Sites with the same web address are merged automatically.
          </InfoTip>
        </div>

        <div className="header-action">
          <button type="button" className="btn btn-ghost" onClick={onRestartTour} data-tour="help" aria-label="Restart the guided tour">
            ✦ Help
          </button>
          <InfoTip label="Help" side="bottom" align="end">
            Replays the short guided tour. It also runs automatically the first time you open the app.
          </InfoTip>
        </div>
      </div>
    </header>
  );
}
