import { createContext, ReactNode, useCallback, useContext, useRef, useState } from 'react';
import { Icons } from './icons';

type ShowToast = (message: string) => void;

const ToastCtx = createContext<ShowToast>(() => {});

export const useToast = (): ShowToast => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const show = useCallback<ShowToast>((msg) => {
    setMessage(msg);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(null), 3600);
  }, []);

  return (
    <ToastCtx.Provider value={show}>
      {children}
      {message ? (
        <div
          style={{
            position: 'fixed',
            bottom: 22,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 80,
            display: 'flex',
            alignItems: 'center',
            gap: 11,
            padding: '11px 16px',
            background: 'var(--ink)',
            color: 'var(--canvas)',
            borderRadius: 12,
            boxShadow: '0 16px 40px -10px rgba(28,24,20,.45)',
            animation: 'slideup .22s cubic-bezier(.2,.9,.3,1.2)',
            fontSize: 13.5,
            fontWeight: 500,
          }}
        >
          <span
            style={{
              width: 18,
              height: 18,
              borderRadius: 99,
              background: 'var(--safe)',
              display: 'grid',
              placeItems: 'center',
              color: '#fff',
              flexShrink: 0,
            }}
          >
            <Icons.Check size={12} stroke={3} />
          </span>
          {message}
        </div>
      ) : null}
    </ToastCtx.Provider>
  );
}
