import { ButtonHTMLAttributes, CSSProperties, FC } from 'react';
import { IconProps } from './icons';

type Variant = 'primary' | 'danger' | 'safe' | 'default' | 'ghost' | 'quiet';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: FC<IconProps>;
}

const base: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontWeight: 600,
  borderRadius: 9,
  border: '1px solid transparent',
  whiteSpace: 'nowrap',
  transition: 'background .14s, border-color .14s, box-shadow .14s, transform .04s',
  lineHeight: 1,
};

const sizes: Record<Size, CSSProperties> = {
  sm: { fontSize: 12.5, padding: '7px 11px' },
  md: { fontSize: 13.5, padding: '9px 14px' },
  lg: { fontSize: 14.5, padding: '12px 18px' },
};

const variants: Record<Variant, CSSProperties> = {
  primary: {
    background: 'var(--accent)',
    color: 'var(--accent-ink)',
    boxShadow: '0 1px 2px rgba(0,0,0,.12), inset 0 1px 0 rgba(255,255,255,.18)',
  },
  danger: { background: 'var(--danger)', color: '#fff', boxShadow: '0 1px 2px rgba(0,0,0,.12)' },
  safe: { background: 'var(--safe)', color: '#fff', boxShadow: '0 1px 2px rgba(0,0,0,.1)' },
  default: {
    background: 'var(--surface)',
    color: 'var(--ink)',
    borderColor: 'var(--line)',
    boxShadow: '0 1px 1px rgba(20,18,16,.03)',
  },
  ghost: { background: 'transparent', color: 'var(--ink-soft)' },
  quiet: { background: 'var(--chip)', color: 'var(--ink)', borderColor: 'var(--line)' },
};

export function Button({
  variant = 'default',
  size = 'md',
  icon: IconC,
  children,
  style,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={`btn btn-${variant}`}
      style={{ ...base, ...sizes[size], ...variants[variant], ...style }}
      {...rest}
    >
      {IconC ? <IconC size={size === 'sm' ? 15 : 16} /> : null}
      {children}
    </button>
  );
}
