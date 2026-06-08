import { CSSProperties } from 'react';
import { ScanStatus } from '../api/types';

const META: Record<ScanStatus, { label: string; color: string }> = {
  pending: { label: 'pending', color: 'var(--ink-faint)' },
  reviewing: { label: 'reviewing', color: 'var(--accent)' },
  applying: { label: 'applying', color: 'var(--accent)' },
  applied: { label: 'applied', color: 'var(--safe)' },
  failed: { label: 'failed', color: 'var(--danger)' },
  expired: { label: 'expired', color: 'var(--ink-faint)' },
};

export function StatusBadge({ status }: { status: ScanStatus }) {
  const m = META[status];
  const wrap: CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '3px 9px 3px 8px',
    borderRadius: 99,
    fontFamily: 'var(--mono)',
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: '.03em',
    color: m.color,
    background: `color-mix(in oklab, ${m.color} 10%, var(--surface))`,
    border: `1px solid color-mix(in oklab, ${m.color} 24%, var(--surface))`,
  };
  return (
    <span style={wrap}>
      <span style={{ position: 'relative', width: 7, height: 7 }}>
        <span
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: 99,
            background: m.color,
          }}
        />
        {status === 'applying' ? (
          <span
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 99,
              background: m.color,
              animation: 'ping 1.6s ease-out infinite',
            }}
          />
        ) : null}
      </span>
      {m.label}
    </span>
  );
}
