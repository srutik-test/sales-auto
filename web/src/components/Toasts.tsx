import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { uid } from '../utils/id';

/**
 * Minimal toast system for friendly feedback ("Imported 3 sites", errors…).
 * Toasts auto-dismiss and are announced to screen readers via aria-live.
 */

type Tone = 'info' | 'success' | 'error';

interface Toast {
  id: string;
  message: string;
  tone: Tone;
}

type PushToast = (message: string, tone?: Tone) => void;

const ToastContext = createContext<PushToast | null>(null);

export function useToast(): PushToast {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const push = useCallback<PushToast>((message, tone = 'info') => {
    const id = uid();
    setToasts((list) => [...list.slice(-2), { id, message, tone }]); // keep max 3
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 4200);
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toast-viewport" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast toast-${toast.tone}`} role="status">
            <span aria-hidden="true">{toast.tone === 'success' ? '✓' : toast.tone === 'error' ? '⚠' : 'ℹ'}</span>
            <span>{toast.message}</span>
            <button
              type="button"
              className="toast-close"
              aria-label="Dismiss notification"
              onClick={() => setToasts((list) => list.filter((t) => t.id !== toast.id))}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
