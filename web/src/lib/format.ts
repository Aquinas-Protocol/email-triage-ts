/** First 8 chars of a uuid v7 — enough to identify a scan at a glance. */
export function shortId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id;
}

export function relTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '—';
  const s = Math.round((Date.now() - then) / 1000);
  if (s < 0) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/** A friendly display name derived from an email local-part ("promo@x.test" -> "Promo"). */
export function displayName(fromAddr: string | null): string {
  if (!fromAddr) return 'Unknown sender';
  const local = fromAddr.split('@')[0] || fromAddr;
  const words = local.split(/[._-]+/).filter(Boolean);
  if (!words.length) return fromAddr;
  return words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}

export function domainOf(fromAddr: string | null): string {
  if (!fromAddr) return '';
  const at = fromAddr.indexOf('@');
  return at >= 0 ? fromAddr.slice(at + 1) : fromAddr;
}
