import { useEffect } from 'react';

/**
 * Shared dialog accessibility behavior for all modals:
 * Escape-to-close, body scroll lock, and focus restoration on close.
 */
export function useDialogA11y(open: boolean, onClose: () => void): void {
  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);
}
