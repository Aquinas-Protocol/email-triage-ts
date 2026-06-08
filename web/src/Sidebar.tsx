import { CSSProperties, FC } from 'react';
import { useLedger } from './api/ledger';
import { Avatar } from './components/Avatar';
import { Icons, IconProps } from './components/icons';
import { navigate, Route, routes } from './lib/router';

function navBtn(active: boolean): CSSProperties {
  return {
    display: 'flex',
    alignItems: 'center',
    gap: 11,
    width: '100%',
    padding: '8px 11px',
    borderRadius: 9,
    border: 'none',
    cursor: 'pointer',
    fontFamily: 'inherit',
    fontSize: 13,
    fontWeight: active ? 600 : 500,
    color: active ? 'var(--ink)' : 'var(--ink-soft)',
    background: active ? 'var(--accent-wash)' : 'transparent',
    transition: 'background .12s, color .12s',
    textAlign: 'left',
  };
}

interface SidebarProps {
  route: Route;
  ledgerOpen: boolean;
  onToggleLedger: () => void;
  onOpenIntegration: () => void;
  onOpenSchedule: () => void;
}

export function Sidebar({
  route,
  ledgerOpen,
  onToggleLedger,
  onOpenIntegration,
  onOpenSchedule,
}: SidebarProps) {
  const { connected, paused } = useLedger();
  const live = connected && !paused;

  const primary: Array<{ label: string; icon: FC<IconProps>; to: string; active: boolean }> = [
    {
      label: 'Scans',
      icon: Icons.Inbox,
      to: routes.scans(),
      active: route.name === 'scans' || route.name === 'scanDetail',
    },
    { label: 'Criteria', icon: Icons.Flag, to: routes.criteria(), active: route.name === 'criteria' },
  ];

  const setup: Array<{ label: string; icon: FC<IconProps>; onClick: () => void }> = [
    { label: 'Email integration', icon: Icons.Plug, onClick: onOpenIntegration },
    { label: 'Scheduled scans', icon: Icons.Clock, onClick: onOpenSchedule },
  ];

  return (
    <aside
      style={{
        width: 256,
        flexShrink: 0,
        borderRight: '1px solid var(--line)',
        background: 'var(--surface)',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '18px 18px 16px' }}>
        <span
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            background: 'var(--accent)',
            color: 'var(--accent-ink)',
            display: 'grid',
            placeItems: 'center',
            boxShadow: '0 2px 6px -1px color-mix(in oklab,var(--accent) 50%,transparent)',
          }}
        >
          <Icons.Shield size={19} />
        </span>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: '-.02em', color: 'var(--ink)' }}>
            Triage
          </div>
          <div
            style={{
              fontFamily: 'var(--mono)',
              fontSize: 9.5,
              color: 'var(--ink-faint)',
              letterSpacing: '.01em',
              marginTop: 1,
            }}
          >
            email cull review
          </div>
        </div>
      </div>

      <nav style={{ padding: '4px 10px', display: 'flex', flexDirection: 'column', gap: 2 }}>
        {primary.map((item) => (
          <button key={item.label} onClick={() => navigate(item.to)} style={navBtn(item.active)}>
            <item.icon size={17} />
            <span style={{ flex: 1 }}>{item.label}</span>
          </button>
        ))}
      </nav>

      <div
        style={{
          padding: '16px 22px 7px',
          fontFamily: 'var(--mono)',
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: '.14em',
          color: 'var(--ink-faint)',
        }}
      >
        SETUP
      </div>
      <nav style={{ padding: '0 10px', display: 'flex', flexDirection: 'column', gap: 2 }}>
        {setup.map((item) => (
          <button key={item.label} onClick={item.onClick} style={navBtn(false)}>
            <item.icon size={17} />
            <span style={{ flex: 1 }}>{item.label}</span>
          </button>
        ))}
        <button onClick={onToggleLedger} style={{ ...navBtn(ledgerOpen), marginTop: 2 }}>
          <Icons.Activity size={17} />
          <span style={{ flex: 1 }}>SSE ledger</span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontFamily: 'var(--mono)',
              fontSize: 9,
              fontWeight: 700,
              letterSpacing: '.06em',
              color: live ? 'var(--safe)' : 'var(--ink-faint)',
            }}
          >
            <span style={{ position: 'relative', width: 6, height: 6 }}>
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
            {live ? 'LIVE' : 'OFF'}
          </span>
        </button>
      </nav>

      <div style={{ marginTop: 'auto', padding: 12 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 11px',
            borderRadius: 11,
            background: 'var(--canvas)',
            border: '1px solid var(--line)',
          }}
        >
          <Avatar name="fixture inbox" size={32} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: 12.5,
                fontWeight: 600,
                color: 'var(--ink)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              fixture inbox
            </div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 11,
                color: 'var(--safe)',
                fontWeight: 600,
              }}
            >
              <span style={{ width: 6, height: 6, borderRadius: 99, background: 'var(--safe)' }} />
              DynamoDB Local
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
