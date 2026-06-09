import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { LedgerEvent } from './types';
import { shortId } from '../lib/format';

export interface LedgerRow {
  id: number;
  at: string; // HH:MM:SS, client clock
  event: LedgerEvent;
}

interface LedgerState {
  events: LedgerRow[];
  rxCount: number;
  connected: boolean;
  paused: boolean;
  setPaused: (paused: boolean) => void;
}

const LedgerCtx = createContext<LedgerState>({
  events: [],
  rxCount: 0,
  connected: false,
  paused: false,
  setPaused: () => {},
});

export const useLedger = (): LedgerState => useContext(LedgerCtx);

const MAX_ROWS = 80;

/**
 * Holds the single EventSource for the whole app. Mounted at the shell so the
 * connection is open from load and events accumulate even while the drawer is
 * closed — "Run scan, then open the drawer" still shows the earlier scan.created
 * (SSE has no replay). Pausing freezes the visible buffer, not the socket.
 */
export function LedgerProvider({ children }: { children: ReactNode }) {
  const [events, setEvents] = useState<LedgerRow[]>([]);
  const [rxCount, setRxCount] = useState(0);
  const [connected, setConnected] = useState(false);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const seq = useRef(0);

  useEffect(() => {
    const es = new EventSource('/api/email-cull/ledger');
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false); // EventSource auto-reconnects
    es.onmessage = (msg) => {
      setRxCount((c) => c + 1);
      if (pausedRef.current) return;
      let event: LedgerEvent;
      try {
        event = JSON.parse(msg.data) as LedgerEvent;
      } catch {
        return;
      }
      const row: LedgerRow = {
        id: seq.current++,
        at: new Date().toTimeString().slice(0, 8),
        event,
      };
      setEvents((prev) => [row, ...prev].slice(0, MAX_ROWS));
    };
    return () => es.close();
  }, []);

  return (
    <LedgerCtx.Provider value={{ events, rxCount, connected, paused, setPaused }}>
      {children}
    </LedgerCtx.Provider>
  );
}

/** Map a real ledger event to the drawer's coloured label + human message. */
export function describeLedgerEvent(e: LedgerEvent): { label: string; color: string; msg: string } {
  // `sid` is computed per-case: criteria.updated carries no scanId, so a single
  // top-level shortId(e.scanId) would not type-check across the whole union.
  switch (e.event) {
    case 'scan.created':
      return {
        label: 'SCAN',
        color: 'var(--ink-faint)',
        msg: `Scan ${shortId(e.scanId)} · ${e.candidateCount} candidate(s) flagged`,
      };
    case 'decision.recorded':
      return {
        label: 'DECISION',
        color: 'var(--accent)',
        msg: `${e.updated} decision(s) recorded · ${shortId(e.scanId)}`,
      };
    case 'apply.started':
      return { label: 'APPLY', color: 'var(--accent)', msg: `Apply started · ${shortId(e.scanId)}` };
    case 'apply.candidate':
      return e.ok
        ? {
            label: 'CULL',
            color: 'var(--danger)',
            msg: `Trashed ${shortId(e.candidateId)} · ${shortId(e.scanId)}`,
          }
        : {
            label: 'FAIL',
            color: 'var(--danger)',
            msg: `Apply failed ${shortId(e.candidateId)} · ${e.applyError ?? 'error'}`,
          };
    case 'apply.finished':
      return {
        label: 'DONE',
        color: e.status === 'applied' ? 'var(--safe)' : 'var(--danger)',
        msg: `Apply finished (${e.status}) · ${e.appliedCount} trashed · ${shortId(e.scanId)}`,
      };
    case 'criteria.updated':
      return {
        label: 'CRITERIA',
        color: 'var(--accent)',
        msg: `Cull flag updated · threshold ${e.threshold ?? '—'}% · v${e.criteriaVersion ?? '—'}`,
      };
  }
}
