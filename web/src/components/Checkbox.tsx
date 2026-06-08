import { KeyboardEvent, MouseEvent } from 'react';
import { Icons } from './icons';

interface CheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  onChange?: (next: boolean) => void;
  size?: number;
}

export function Checkbox({ checked, indeterminate, onChange, size = 18 }: CheckboxProps) {
  const on = checked || indeterminate;
  const toggle = (e: MouseEvent | KeyboardEvent) => {
    e.stopPropagation();
    onChange?.(!checked);
  };
  return (
    <span
      role="checkbox"
      aria-checked={indeterminate && !checked ? 'mixed' : checked}
      tabIndex={0}
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          toggle(e);
        }
      }}
      style={{
        width: size,
        height: size,
        borderRadius: 6,
        display: 'grid',
        placeItems: 'center',
        cursor: 'pointer',
        flexShrink: 0,
        border: `1.5px solid ${on ? 'var(--accent)' : 'var(--line-strong)'}`,
        background: on ? 'var(--accent)' : 'var(--surface)',
        color: 'var(--accent-ink)',
        transition: 'background .12s, border-color .12s',
      }}
    >
      {checked ? (
        <Icons.Check size={size - 5} stroke={2.6} />
      ) : indeterminate ? (
        <span style={{ width: 8, height: 2, background: 'var(--accent-ink)', borderRadius: 2 }} />
      ) : null}
    </span>
  );
}
