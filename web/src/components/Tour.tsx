import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { saveTourSeen } from '../services/storage';

/**
 * A short, self-built onboarding tour (no library). Each step can point at
 * an element marked with a [data-tour] attribute, or float centered when it
 * explains a concept rather than a control. Skips gracefully if a step's
 * target isn't on screen.
 */

interface TourStep {
  /** value of a data-tour="…" attribute; omit for a centered concept step */
  target?: string;
  title: string;
  body: string;
}

const STEPS: TourStep[] = [
  {
    title: 'Welcome to Sales Insights Hub 👋',
    body: 'This app reads your prospect websites and turns each one into a rich sales report — lead score, decision makers, BANT/MEDDIC, outreach plan, even a ready-to-send first email. Thirty seconds and you’ll know your way around.',
  },
  {
    target: 'settings',
    title: '1 · Connect a brain',
    body: 'In ⚙ AI Providers, plug in OpenAI, Claude, Gemini, Groq or Mistral with an API key — or run Ollama locally, or use a custom endpoint. Keys stay only in this browser. No key? Every site also works in free offline Demo mode.',
  },
  {
    target: 'add-site',
    title: '2 · Add a Site',
    body: 'A Site is any web property you want to track — usually a prospect’s homepage. Paste the address here; “acme.com” is all you need to type. Each site gets its own LLM Profile: which provider & model, your business context, and what to focus on.',
  },
  {
    target: 'bulk',
    title: '3 · Or import a whole list',
    body: 'Have a spreadsheet of prospect websites? Paste the column straight in — sites are created automatically, then you pick which sales functions to run and everything processes in parallel.',
  },
  {
    title: '4 · Watch the Status',
    body: 'Live mode fetches the real website text first, then your chosen model writes the report — strictly grounded in what the site actually says. Anything not stated on the site is flagged as unverified instead of being invented. Every run shows Queued → In Progress → Completed with live progress and timestamps (or Failed, with clear fix-it tips).',
  },
  {
    target: 'export',
    title: '5 · Export',
    body: 'Download everything — Sites, LLM Profiles and completed reports — as a single JSON file. API keys are never included. Handy for backups or sharing with a colleague.',
  },
  {
    target: 'import',
    title: '6 · Import',
    body: 'Bring a previously exported JSON file back in. Sites with the same web address merge automatically, so nothing is ever duplicated.',
  },
  {
    target: 'help',
    title: 'That’s it! 🎉',
    body: 'Add your first site (or try the sample list) to see it all live. You can replay this tour anytime from the Help button. Happy selling!',
  },
];

interface Props {
  open: boolean;
  onDone(): void;
}

interface Spotlight {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function Tour({ open, onDone }: Props) {
  const [index, setIndex] = useState(0);
  const [spotlight, setSpotlight] = useState<Spotlight | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const step = STEPS[index];

  const finish = useCallback(() => {
    saveTourSeen();
    setIndex(0);
    onDone();
  }, [onDone]);

  // Locate (and scroll to) the step's target element.
  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      if (!step.target) {
        setSpotlight(null);
        return;
      }
      const el = document.querySelector(`[data-tour="${step.target}"]`);
      if (!el) {
        setSpotlight(null);
        return;
      }
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      // Measure after the scroll settles.
      window.setTimeout(() => {
        const rect = el.getBoundingClientRect();
        const pad = 8;
        setSpotlight({
          top: rect.top - pad,
          left: rect.left - pad,
          width: rect.width + pad * 2,
          height: rect.height + pad * 2,
        });
      }, 250);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [open, index, step.target]);

  // Keyboard: Esc closes, arrows navigate.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(STEPS.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
    };
    document.addEventListener('keydown', onKey);
    cardRef.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [open, finish]);

  if (!open) return null;

  // Position the card: under the highlight if it fits, else above, else centered.
  const cardStyle: React.CSSProperties = {};
  if (spotlight) {
    const belowTop = spotlight.top + spotlight.height + 14;
    const fitsBelow = belowTop + 220 < window.innerHeight;
    cardStyle.top = fitsBelow ? belowTop : Math.max(16, spotlight.top - 234);
    cardStyle.left = Math.max(16, Math.min(spotlight.left, window.innerWidth - 380));
  } else {
    cardStyle.top = '50%';
    cardStyle.left = '50%';
    cardStyle.transform = 'translate(-50%, -50%)';
  }

  const isLast = index === STEPS.length - 1;

  return createPortal(
    <div className="tour-root" role="dialog" aria-modal="true" aria-label="Guided tour">
      <div className="tour-backdrop" />
      {spotlight && (
        <div className="tour-spotlight" style={spotlight} aria-hidden="true" />
      )}
      <div className="tour-card" style={cardStyle} ref={cardRef} tabIndex={-1}>
        <p className="tour-count" aria-hidden="true">
          Step {index + 1} of {STEPS.length}
        </p>
        <h2 className="tour-title">{step.title}</h2>
        <p className="tour-body">{step.body}</p>
        <div className="tour-dots" aria-hidden="true">
          {STEPS.map((_, i) => (
            <span key={i} className={`tour-dot ${i === index ? 'is-active' : i < index ? 'is-done' : ''}`} />
          ))}
        </div>
        <div className="tour-actions">
          <button type="button" className="btn btn-ghost" onClick={finish}>
            Skip tour
          </button>
          <div className="tour-nav">
            <button type="button" className="btn btn-ghost" onClick={() => setIndex((i) => i - 1)} disabled={index === 0}>
              ← Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => (isLast ? finish() : setIndex((i) => i + 1))}
            >
              {isLast ? 'Done ✓' : 'Next →'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
