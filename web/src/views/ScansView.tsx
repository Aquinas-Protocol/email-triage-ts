import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api/client';
import { ScanSummary } from '../api/types';
import { Button } from '../components/Button';
import { Icons } from '../components/icons';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { relTime, shortId } from '../lib/format';
import { navigate, routes } from '../lib/router';

export function ScansView() {
  const toast = useToast();
  const [scans, setScans] = useState<ScanSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.listScans(50);
      setScans(res.scans);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load scans');
    }
  }, []);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 2500);
    return () => window.clearInterval(t);
  }, [load]);

  const runScan = async () => {
    setRunning(true);
    try {
      const res = await api.triggerScan();
      toast(`Scan ${shortId(res.scanId)} started · ${res.stored} candidate(s)`);
      await load();
      navigate(routes.scanDetail(res.scanId));
    } catch (e) {
      toast(e instanceof ApiError ? `Scan failed: ${e.message}` : 'Scan failed');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div style={{ padding: '22px 28px 40px', maxWidth: 960 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 23, fontWeight: 700, letterSpacing: '-.02em' }}>Scans</h1>
          <p style={{ margin: '5px 0 0', fontSize: 13.5, color: 'var(--ink-soft)' }}>
            {scans
              ? `${scans.length} scan${scans.length === 1 ? '' : 's'} · most recent first`
              : 'Loading scans…'}
          </p>
        </div>
        <Button variant="primary" icon={Icons.Inbox} onClick={runScan} disabled={running}>
          {running ? 'Running…' : 'Run scan'}
        </Button>
      </div>

      <div style={{ marginTop: 18 }}>
        {error ? (
          <div
            style={{
              padding: '14px 16px',
              borderRadius: 12,
              border: '1px solid var(--danger-line)',
              background: 'var(--danger-wash)',
              color: 'var(--danger-text)',
              fontSize: 13,
            }}
          >
            {error}
          </div>
        ) : !scans ? (
          <div style={{ color: 'var(--ink-faint)', fontSize: 13.5, padding: '8px 2px' }}>Loading…</div>
        ) : scans.length === 0 ? (
          <div
            style={{
              padding: '64px 24px',
              textAlign: 'center',
              border: '1px dashed var(--line-strong)',
              borderRadius: 14,
              background: 'var(--surface)',
            }}
          >
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: 14,
                background: 'var(--accent-wash)',
                color: 'var(--accent)',
                display: 'grid',
                placeItems: 'center',
                margin: '0 auto 14px',
              }}
            >
              <Icons.Inbox size={26} />
            </div>
            <div style={{ fontSize: 16, fontWeight: 700 }}>No scans yet</div>
            <div style={{ fontSize: 13.5, color: 'var(--ink-soft)', marginTop: 5 }}>
              Run a scan to propose candidates from the fixture inbox.
            </div>
          </div>
        ) : (
          <div
            style={{
              border: '1px solid var(--line)',
              borderRadius: 14,
              overflow: 'hidden',
              background: 'var(--surface)',
              boxShadow: '0 1px 2px rgba(33,29,24,.03)',
            }}
          >
            {scans.map((s, i) => (
              <button
                key={s.scanId}
                className="list-row"
                onClick={() => navigate(routes.scanDetail(s.scanId))}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'auto minmax(0,1fr) auto auto 18px',
                  alignItems: 'center',
                  gap: 16,
                  width: '100%',
                  padding: '14px 16px',
                  cursor: 'pointer',
                  textAlign: 'left',
                  border: 'none',
                  background: 'transparent',
                  borderBottom: i < scans.length - 1 ? '1px solid var(--line-faint)' : 'none',
                  fontFamily: 'inherit',
                }}
              >
                <StatusBadge status={s.status} />
                <span
                  style={{
                    fontFamily: 'var(--mono)',
                    fontSize: 12.5,
                    color: 'var(--ink)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {shortId(s.scanId)}
                </span>
                <span style={{ fontSize: 12.5, color: 'var(--ink-soft)', whiteSpace: 'nowrap' }}>
                  {s.candidateCount} candidate{s.candidateCount === 1 ? '' : 's'}
                </span>
                <span
                  style={{
                    fontSize: 12,
                    color: 'var(--ink-faint)',
                    whiteSpace: 'nowrap',
                    fontFamily: 'var(--mono)',
                  }}
                >
                  {relTime(s.startedAt)}
                </span>
                <span style={{ color: 'var(--ink-faint)', display: 'grid', placeItems: 'center' }}>
                  <Icons.ChevronLeft size={15} style={{ transform: 'rotate(180deg)' }} />
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
