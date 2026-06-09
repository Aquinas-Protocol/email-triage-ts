import { useState } from 'react';
import { api, ApiError } from '../api/client';
import { CriteriaDoc, SpamSignal } from '../api/types';
import { Button } from '../components/Button';
import { Checkbox } from '../components/Checkbox';
import { Field } from '../components/Field';
import { Icons } from '../components/icons';
import { Modal } from '../components/Modal';

// Mirrors docs/design/sift-handoff/setups.jsx → CullFlagModal. The five signals
// match src/scoring/spam-signals.ts; the backend feeds the enabled ones to the
// LLM scorer as hints (the slider drives the review-queue threshold).
const SIGNAL_CARDS: ReadonlyArray<readonly [SpamSignal, string, string]> = [
  ['tld', 'High-risk TLDs', '.biz · .ru · .shop · .dating'],
  ['phishing', 'Credential phishing patterns', 'login lures, spoofed brands'],
  ['foreign', 'Mismatched / foreign reply-to', 'sender ≠ reply path'],
  ['attach', 'Suspicious attachments', '.exe · .scr · macro docs'],
  ['bulk', 'Unsubscribed bulk mail', 'gray-mail, marketing blasts'],
];

export function CullFlagModal({
  doc,
  onClose,
  onSaved,
}: {
  doc: CriteriaDoc;
  onClose: () => void;
  onSaved: (updated: CriteriaDoc) => void;
}) {
  const [threshold, setThreshold] = useState(doc.cullThreshold ?? 85);
  const [signals, setSignals] = useState<Set<SpamSignal>>(new Set(doc.cullSignals));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (k: SpamSignal) =>
    setSignals((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const ordered = SIGNAL_CARDS.map(([k]) => k).filter((k) => signals.has(k));
      onSaved(await api.setCullFlag({ threshold, signals: ordered }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to save the cull flag');
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Setup Email Cull Flag"
      subtitle="Define what gets flagged for the deletion review queue."
      icon={Icons.Flag}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={busy}>
            {busy ? 'Saving…' : 'Save flag'}
          </Button>
        </>
      }
    >
      <Field
        label={`Confidence threshold · ${threshold}%`}
        hint="Messages scoring at or above this land in the review queue. Below it, they stay in the inbox."
      >
        <input
          type="range"
          min={50}
          max={99}
          value={threshold}
          onChange={(e) => setThreshold(Number(e.target.value))}
          style={{ width: '100%', accentColor: 'var(--accent)' }}
        />
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontFamily: 'var(--mono)',
            fontSize: 10.5,
            color: 'var(--ink-faint)',
            marginTop: 2,
          }}
        >
          <span>50 · lenient</span>
          <span>99 · strict</span>
        </div>
      </Field>

      <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)', margin: '6px 0 8px' }}>
        Signals that raise the flag
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        {SIGNAL_CARDS.map(([k, title, note]) => {
          const on = signals.has(k);
          return (
            <button
              key={k}
              type="button"
              onClick={() => toggle(k)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 11,
                textAlign: 'left',
                cursor: 'pointer',
                padding: '10px 12px',
                borderRadius: 10,
                fontFamily: 'inherit',
                border: `1px solid ${on ? 'var(--accent-line)' : 'var(--line)'}`,
                background: on ? 'var(--accent-wash)' : 'var(--surface)',
              }}
            >
              <Checkbox checked={on} onChange={() => toggle(k)} size={17} />
              <span style={{ flex: 1 }}>
                <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
                  {title}
                </span>
                <span
                  style={{
                    display: 'block',
                    fontFamily: 'var(--mono)',
                    fontSize: 10.5,
                    color: 'var(--ink-faint)',
                    marginTop: 1,
                  }}
                >
                  {note}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {error ? (
        <div style={{ marginTop: 12, fontSize: 12.5, color: 'var(--danger-text)' }}>{error}</div>
      ) : null}
    </Modal>
  );
}
