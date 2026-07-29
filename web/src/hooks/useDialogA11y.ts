import { useEffect, useRef } from 'react';

/**
 * Shared dialog accessibility behavior for all modals:
 * Escape-to-close, body scroll lock, and focus restoration on close.
 *
 * IMPORTANT: `onClose` is kept in a ref and the effect depends ONLY on
 * `open`. Previous version depended on `onClose`'s identity — parents pass
 * inline arrows, so every keystroke in a modal input re-ran the effect,
 * the cleanup restored focus to whatever element opened the dialog, and the
 * user lost the input cursor after each single character.
 */
export function useDialogA11y(open: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose; // always the latest handler, no effect re-run

  useEffect(() => {
    if (!open) return;

    // Move focus into the dialog once, so Escape and screen readers behave.
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      // Restore focus only if it is nowhere useful (e.g. the dialog node was
      // unmounted). Never steal focus away from a field the user is typing in.
      const active = document.activeElement;
      if ((active === document.body || active === null) && previouslyFocused?.isConnected) {
        previouslyFocused.focus?.();
      }
    };
  }, [open]);
}
