// SIFT confidence bar (docs/design/sift-handoff/components.jsx → Confidence "bar").
// Score → colour: lerp t=(score-50)/50 (clamped) across oklch hue 145→25 (green→red).
function scoreColor(s: number): string {
  const t = Math.max(0, Math.min(1, (s - 50) / 50));
  const hue = 145 - t * 120;
  return `oklch(0.62 0.16 ${hue})`;
}

/** A colour-coded `{score}%` label above a 5px track filled to `score%`. */
export function Confidence({ score }: { score: number }) {
  const col = scoreColor(score);
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 4, width: 96 }}>
      <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: col, fontWeight: 600 }}>
        {score}%
      </span>
      <span style={{ height: 5, borderRadius: 99, background: 'var(--track)', overflow: 'hidden' }}>
        <span
          style={{ display: 'block', height: '100%', width: `${score}%`, background: col, borderRadius: 99 }}
        />
      </span>
    </span>
  );
}
