import { CSSProperties, ReactNode } from 'react';

type Tone = 'neutral' | 'hot';

const tones: Record<Tone, CSSProperties> = {
  neutral: { background: 'var(--chip)', color: 'var(--ink-soft)', border: '1px solid var(--line)' },
  hot: {
    background: 'var(--danger-wash)',
    color: 'var(--danger-text)',
    border: '1px solid var(--danger-line)',
  },
};

export function Chip({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  return (
    <span
      style={{
        ...tones[tone],
        fontSize: 11.5,
        fontWeight: 600,
        padding: '3px 8px',
        borderRadius: 6,
        lineHeight: 1.3,
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </span>
  );
}
