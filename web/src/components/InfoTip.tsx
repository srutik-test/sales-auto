import { useId, type ReactNode } from 'react';

interface Props {
  /** What the tip explains, used for the accessible label ("About Lead Scoring"). */
  label: string;
  children: ReactNode;
}

/**
 * Plain-language "?" tooltip. CSS-driven, opens on hover *and* keyboard
 * focus so it stays accessible. Used throughout for non-technical guidance.
 */
export function InfoTip({ label, children }: Props) {
  const id = useId();
  return (
    <span className="infotip">
      <button type="button" className="infotip-trigger" aria-label={`About ${label}`} aria-describedby={id}>
        ?
      </button>
      <span role="tooltip" id={id} className="infotip-bubble">
        {children}
      </span>
    </span>
  );
}
