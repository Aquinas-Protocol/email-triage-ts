import { CSSProperties, ReactNode } from 'react';
import { Button } from '../components/Button';
import { Chip } from '../components/Chip';
import { Icons } from '../components/icons';
import { Modal } from '../components/Modal';

/**
 * The setup surfaces from the SIFT design, rendered READ-ONLY. The backend has no
 * mutable integration/threshold/schedule in Phase 1 (Gmail is a DynamoDB fixture,
 * criteria is a read-only doc, scheduling is a Phase-2 EventBridge concern), so
 * these honestly describe how it works rather than pretending to configure it.
 */

const banner = (children: ReactNode): ReactNode => (
  <div
    style={{
      padding: '11px 13px',
      borderRadius: 11,
      background: 'var(--accent-wash)',
      border: '1px solid var(--accent-line)',
      color: 'var(--ink)',
      fontSize: 12.5,
      lineHeight: 1.5,
      marginBottom: 16,
    }}
  >
    {children}
  </div>
);

const rowCard: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  padding: '12px 13px',
  borderRadius: 11,
  border: '1px solid var(--line)',
  background: 'var(--surface)',
};

const medallion: CSSProperties = {
  width: 34,
  height: 34,
  borderRadius: 9,
  display: 'grid',
  placeItems: 'center',
  background: 'var(--chip)',
  color: 'var(--ink-soft)',
  flexShrink: 0,
};

const label: CSSProperties = { fontSize: 13.5, fontWeight: 600, color: 'var(--ink)' };
const note: CSSProperties = {
  display: 'block',
  fontFamily: 'var(--mono)',
  fontSize: 11,
  color: 'var(--ink-faint)',
  marginTop: 2,
};

export function IntegrationModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title="Email integration"
      subtitle="How this demo reads and acts on mail."
      icon={Icons.Plug}
      onClose={onClose}
      footer={
        <Button variant="default" onClick={onClose}>
          Close
        </Button>
      }
    >
      {banner(
        <>
          This public demo runs against a <strong>DynamoDB fixture inbox</strong> — zero credentials, zero
          personal data. The real Gmail OAuth adapter is a documented <strong>Phase-2 stub</strong>.
        </>,
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ ...rowCard, borderColor: 'var(--accent)', background: 'var(--accent-wash)' }}>
          <span style={medallion}>
            <Icons.Mail size={17} />
          </span>
          <span style={{ flex: 1 }}>
            <span style={label}>Gmail / fixture adapter</span>
            <span style={note}>FixtureGmailAdapter · search + trash</span>
          </span>
          <Chip>Active</Chip>
        </div>
        {[
          ['Outlook / Microsoft 365', 'OAuth · Mail.ReadWrite'],
          ['Generic IMAP', 'host · port · app password'],
        ].map(([name, sub]) => (
          <div key={name} style={{ ...rowCard, opacity: 0.6 }}>
            <span style={medallion}>
              <Icons.Mail size={17} />
            </span>
            <span style={{ flex: 1 }}>
              <span style={label}>{name}</span>
              <span style={note}>{sub}</span>
            </span>
            <Chip>Phase 2</Chip>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 16, display: 'flex', gap: 12, fontSize: 12.5, color: 'var(--ink-soft)' }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 600, color: 'var(--ink)', marginBottom: 3 }}>Action scope</div>
          Move to trash (reversible)
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 600, color: 'var(--ink)', marginBottom: 3 }}>Source</div>
          FixtureGmail table (DynamoDB Local)
        </div>
      </div>
    </Modal>
  );
}

export function ScheduleModal({ onClose }: { onClose: () => void }) {
  const presets: Array<[string, string]> = [
    ['*/15 * * * *', 'every 15 minutes'],
    ['0 * * * *', 'hourly'],
    ['0 7,19 * * *', 'twice daily · 07:00 & 19:00'],
    ['0 8 * * 1', 'weekly · Mon 08:00'],
  ];
  return (
    <Modal
      title="Scheduled scans"
      subtitle="How automated sweeps will run."
      icon={Icons.Clock}
      onClose={onClose}
      footer={
        <Button variant="default" onClick={onClose}>
          Close
        </Button>
      }
    >
      {banner(
        <>
          <strong>Phase 2 — EventBridge.</strong> A scheduled rule will trigger{' '}
          <span style={{ fontFamily: 'var(--mono)' }}>POST /api/email-cull/scan</span> on a cron (and sweep
          stale scans). Not wired in this demo — trigger scans manually from the Scans view.
        </>,
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {presets.map(([expr, desc]) => (
          <div key={expr} style={rowCard}>
            <span style={{ flex: 1 }}>
              <span style={label}>{desc}</span>
            </span>
            <span style={{ fontFamily: 'var(--mono)', fontSize: 11.5, color: 'var(--accent)' }}>{expr}</span>
          </div>
        ))}
      </div>
    </Modal>
  );
}
