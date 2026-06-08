interface SegmentedProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: ReadonlyArray<readonly [T, string]>;
}

export function Segmented<T extends string>({ value, onChange, options }: SegmentedProps<T>) {
  return (
    <div
      style={{
        display: 'inline-flex',
        padding: 3,
        gap: 2,
        background: 'var(--chip)',
        borderRadius: 9,
        border: '1px solid var(--line)',
      }}
    >
      {options.map(([v, label]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          style={{
            fontFamily: 'inherit',
            fontSize: 12.5,
            fontWeight: 600,
            padding: '5px 12px',
            borderRadius: 7,
            cursor: 'pointer',
            border: 'none',
            background: value === v ? 'var(--surface)' : 'transparent',
            color: value === v ? 'var(--ink)' : 'var(--ink-soft)',
            boxShadow: value === v ? '0 1px 2px rgba(33,29,24,.08)' : 'none',
            transition: 'all .12s',
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
