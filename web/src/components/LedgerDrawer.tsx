import { CSSProperties } from 'react';
import { describeLedgerEvent, useLedger } from '../api/ledger';
import { Icons } from './icons';

const iconBtn: CSSProperties = {
  width: 32,
  height: 32,
  borderRadius: 8,
  border: '1px solid var(--line)',
  background: 'var(--surface)',
  color: 'var(--ink-soft)',
  cursor: 'pointer',
  display: 'grid',
  placeItems: 'center',
  flexShrink: 0,
};

function LiveDot({ live }: { live: boolean }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        fontFamily: 'var(--mono)',
        fontSize: 10,
        fontWeight: 700,
        letterSpacing: '.08em',
        color: live ? 'var(--safe)' : 'var(--ink-faint)',
      }}
    >
      <span style={{ position: 'relative', width: 7, height: 7 }}>
        <span
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: 99,
            background: live ? 'var(--safe)' : 'var(--ink-faint)',
          }}
        />
        {live ? (
          <span
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 99,
              background: 'var(--safe)',
              animation: 'ping 1.6s ease-out infinite',
            }}
          />
        ) : null}
      </span>
      {live ? 'LIVE' : 'PAUSED'}
    </span>
  );
}

export function LedgerDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { events, rxCount, connected, paused, setPaused } = useLedger();
  const live = connected && !paused;

  return (
    <div
      aria-hidden={!open}
      style={{
        position: 'fixed',
        top: 0,
        right: 0,
        bottom: 0,
        width: 392,
        maxWidth: '92vw',
        zIndex: 50,
        background: 'var(--surface)',
        borderLeft: '1px solid var(--line)',
        boxShadow: open ? '-20px 0 50px -24px rgba(28,24,20,.3)' : 'none',
        transform: open ? 'translateX(0)' : 'translateX(100%)',
        transition: 'transform .26s cubic-bezier(.3,.9,.3,1)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        style={{
          padding: '16px 18px 14px',
          borderBottom: '1px solid var(--line)',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <span
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            background: 'var(--ink)',
            color: 'var(--canvas)',
            display: 'grid',
            placeItems: 'center',
            flexShrink: 0,
          }}
        >
          <Icons.Activity size={18} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--ink)' }}>SSE Ledger</span>
            <LiveDot live={live} />
          </div>
          <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink-faint)', marginTop: 2 }}>
            GET /api/email-cull/ledger · {connected ? (paused ? 'paused' : 'streaming') : 'reconnecting'} ·{' '}
            {rxCount} rx
          </div>
        </div>
        <button title={paused ? 'Resume' : 'Pause'} onClick={() => setPaused(!paused)} style={iconBtn}>
          {paused ? <Icons.Play size={15} /> : <Icons.Pause size={15} />}
        </button>
        <button title="Close" onClick={onClose} style={iconBtn}>
          <Icons.Close size={17} />
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0', display: 'flex', flexDirection: 'column' }}>
        {events.length === 0 ? (
          <div
            style={{
              padding: '40px 22px',
              textAlign: 'center',
              color: 'var(--ink-faint)',
              fontSize: 12.5,
              lineHeight: 1.5,
            }}
          >
            No events yet. Run a scan, record decisions, or apply — lifecycle events stream here.
          </div>
        ) : (
          events.map((row, i) => {
            const meta = describeLedgerEvent(row.event);
            return (
              <div
                key={row.id}
                style={{
                  display: 'flex',
                  gap: 11,
                  padding: '9px 18px',
                  alignItems: 'flex-start',
                  animation: i === 0 ? 'ledgerIn .3s ease' : 'none',
                  borderBottom: '1px solid var(--line-faint)',
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--mono)',
                    fontSize: 10.5,
                    color: 'var(--ink-faint)',
                    paddingTop: 2,
                    flexShrink: 0,
                    width: 52,
                  }}
                >
                  {row.at}
                </span>
                <span
                  style={{
                    marginTop: 4,
                    width: 7,
                    height: 7,
                    borderRadius: 99,
                    background: meta.color,
                    flexShrink: 0,
                  }}
                />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span
                    style={{
                      fontFamily: 'var(--mono)',
                      fontSize: 10,
                      fontWeight: 700,
                      letterSpacing: '.06em',
                      color: meta.color,
                      display: 'block',
                      marginBottom: 2,
                    }}
                  >
                    {meta.label}
                  </span>
                  <span style={{ fontSize: 12.5, color: 'var(--ink)', lineHeight: 1.4, wordBreak: 'break-word' }}>
                    {meta.msg}
                  </span>
                </span>
              </div>
            );
          })
        )}
      </div>

      <div
        style={{
          padding: '10px 18px',
          borderTop: '1px solid var(--line)',
          fontFamily: 'var(--mono)',
          fontSize: 10.5,
          color: 'var(--ink-faint)',
          display: 'flex',
          justifyContent: 'space-between',
        }}
      >
        <span>event-stream · keep-alive</span>
        <span>retry: 3000ms</span>
      </div>
    </div>
  );
}
