/**
 * The cull-flag signal taxonomy — shared by the scorer prompt and the dashboard
 * modal so the two never drift. Mirrors the SIFT design handoff
 * (docs/design/sift-handoff/README.md § Four setup modals → Setup Email Cull Flag).
 */
export type SpamSignal = 'tld' | 'phishing' | 'foreign' | 'attach' | 'bulk';

export const SPAM_SIGNALS: Record<SpamSignal, { title: string; note: string }> = {
  tld: { title: 'High-risk TLDs', note: '.biz · .ru · .shop · .dating' },
  phishing: { title: 'Credential phishing patterns', note: 'login lures, spoofed brands' },
  foreign: { title: 'Mismatched / foreign reply-to', note: 'sender ≠ reply path' },
  attach: { title: 'Suspicious attachments', note: '.exe · .scr · macro docs' },
  bulk: { title: 'Unsubscribed bulk mail', note: 'gray-mail, marketing blasts' },
};

/** All valid signal keys — reused by criteria parsing + the save-DTO validator. */
export const SIGNAL_VALUES = Object.keys(SPAM_SIGNALS) as SpamSignal[];

/** Defaults shipped in the sample criteria (matches the SIFT modal defaults). */
export const DEFAULT_SIGNALS: SpamSignal[] = ['tld', 'phishing', 'foreign'];
