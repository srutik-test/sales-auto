import { useId, type ReactNode } from 'react';

interface Props {
  /** What the tip explains, used for the accessible label ("About Lead Scoring"). */
  label: string;
  /** Which side of the trigger the bubble opens on. Default: 'top'. */
  side?: 'top' | 'bottom';
  /** Horizontal alignment against the trigger (use 'end' near screen edges). */
  align?: 'center' | 'start' | 'end';
  children: ReactNode;
}

/**
 * Plain-language "?" tooltip. CSS-driven, opens on hover *and* keyboard
 * focus so it stays accessible. Used throughout for non-technical guidance.
 * Header tooltips use side="bottom" + align="end" so they never cover the
 * sticky header itself.
 */
export function InfoTip({ label, side = 'top', align = 'center', children }: Props) {
  const id = useId();
  return (
    <span className="infotip">
      <button type="button" className="infotip-trigger" aria-label={`About ${label}`} aria-describedby={id}>
        ?
      </button>
      <span role="tooltip" id={id} className={`infotip-bubble side-${side} align-${align}`}>
        {children}
      </span>
    </span>
  );
}
