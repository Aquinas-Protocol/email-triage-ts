import { FC, ReactNode, useEffect } from 'react';
import { Icons, IconProps } from './icons';

export function Overlay({
  onClose,
  children,
  align = 'center',
}: {
  onClose: () => void;
  children: ReactNode;
  align?: 'center' | 'right';
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'rgba(28,24,20,.38)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: align === 'center' ? 'center' : 'stretch',
        justifyContent: align === 'right' ? 'flex-end' : 'center',
        padding: align === 'center' ? 24 : 0,
        animation: 'fade .16s ease',
      }}
    >
      {children}
    </div>
  );
}

export function Modal({
  title,
  subtitle,
  icon: IconC,
  onClose,
  children,
  footer,
  width = 540,
}: {
  title: string;
  subtitle?: string;
  icon?: FC<IconProps>;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  return (
    <Overlay onClose={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width,
          maxWidth: '100%',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--surface)',
          borderRadius: 16,
          border: '1px solid var(--line)',
          boxShadow: '0 24px 60px -16px rgba(28,24,20,.34)',
          animation: 'pop .18s cubic-bezier(.2,.9,.3,1.2)',
          overflow: 'hidden',
        }}
      >
        <div style={{ display: 'flex', gap: 13, alignItems: 'flex-start', padding: '20px 22px 16px' }}>
          {IconC ? (
            <span
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                display: 'grid',
                placeItems: 'center',
                background: 'var(--accent-wash)',
                color: 'var(--accent)',
                flexShrink: 0,
              }}
            >
              <IconC size={19} />
            </span>
          ) : null}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)', letterSpacing: '-.01em' }}>
              {title}
            </div>
            {subtitle ? (
              <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginTop: 3, lineHeight: 1.4 }}>
                {subtitle}
              </div>
            ) : null}
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--ink-faint)',
              padding: 4,
              borderRadius: 6,
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <Icons.Close size={18} />
          </button>
        </div>
        <div style={{ padding: '4px 22px 20px', overflowY: 'auto' }}>{children}</div>
        {footer ? (
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 10,
              padding: '14px 22px',
              borderTop: '1px solid var(--line)',
              background: 'var(--canvas)',
            }}
          >
            {footer}
          </div>
        ) : null}
      </div>
    </Overlay>
  );
}
