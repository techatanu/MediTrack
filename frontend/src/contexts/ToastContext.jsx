import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { CheckCircle2, CircleAlert, X } from 'lucide-react';

const ToastContext = createContext(null);
const SHOW_MS = 6000;
let nextId = 0;

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);

/** Short messages that replace alert(). Errors stay until dismissed. */
export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const dismiss = useCallback((id) => setToasts((all) => all.filter((t) => t.id !== id)), []);

  const show = useCallback(
    (kind, message) => {
      nextId += 1;
      const id = nextId;
      setToasts((all) => [...all.slice(-2), { id, kind, message }]);
      if (kind === 'success') setTimeout(() => dismiss(id), SHOW_MS);
    },
    [dismiss]
  );
  const toast = useMemo(
    () => ({ success: (m) => show('success', m), error: (m) => show('error', m) }),
    [show]
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map(({ id, kind, message }) => (
          <div key={id} className={`toast toast-${kind}`}>
            {kind === 'success' ? <CheckCircle2 size={20} aria-hidden /> : <CircleAlert size={20} aria-hidden />}
            <span>{message}</span>
            <button type="button" aria-label="Dismiss message" onClick={() => dismiss(id)}>
              <X size={18} aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
