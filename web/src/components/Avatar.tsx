interface AvatarProps {
  /** Any stable string (sender address / display name). Drives initials + hue. */
  name: string;
  size?: number;
}

export function Avatar({ name, size = 34 }: AvatarProps) {
  const safe = name.trim() || '?';
  const initials =
    safe
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || '?';

  let h = 0;
  for (let i = 0; i < safe.length; i++) h = (h * 31 + safe.charCodeAt(i)) % 360;

  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: 9,
        flexShrink: 0,
        display: 'grid',
        placeItems: 'center',
        fontSize: size * 0.38,
        fontWeight: 700,
        letterSpacing: '.3px',
        color: `oklch(0.42 0.09 ${h})`,
        background: `oklch(0.93 0.035 ${h})`,
        border: `1px solid oklch(0.88 0.04 ${h})`,
      }}
    >
      {initials}
    </span>
  );
}
